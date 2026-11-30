import { registerGoalProgress } from './goal-progress.js';
import { SkillPolicy, installSkillPolicy } from './skill-policy.js';
import { prompts } from './prompts.js';
import { cliConnections, skillCatalog } from './settings-catalog.js';
import { registerGlobalSkills } from './global-skills.js';
import { configureSettings, getSettings, updateSettings } from './settings.js';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { readFile, readdir, mkdir } from 'node:fs/promises';
import { closeSync, openSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { CliAdapter } from './cli-adapter.js';
import { harness } from './runtime.js';
import { checklist, resumeChecklist } from './checklists.js';
import { VoiceJobs, cleanup } from './voice.js';
import { customizations, markdownFromEvents, selectedAgent, instructionText } from './customizations.js';
import { projectInstructions } from './project-instructions.js';
import { messageMarkdown } from './message-export.js';
import { exportFilename, safeExportName, sessionBundleFilename } from './export-name.js';
import { saveMarkdownExport, saveExportFile, exportDisplayPath } from './export-save.js';
import { createZip } from './zip.js';
import { chatBundleFiles } from './chat-bundle.js';
import { userHistory } from './user-history.js';
import { dataRoot, recordingsRoot, stateRoot } from './data-paths.js';
import { skillPathReport } from './skill-paths.js';
import { runtimeStatus } from './runtime-status.js';
const { defineTool } = await harness('dsh-tools');
const { readSessionLogText, flushLiveSessionLog, sessionLogExportDeps } = await harness('dsh-session-log-export');
const base=dirname(fileURLToPath(import.meta.url));
export const inject=['llm','tools','userQuestions','systemPrompt','connection','sessions','sessionPersistence','attachments','skills','goals'];
const text=(required=false)=>({type:'string',...(required?{required:true}:{})});
const resultOutput={schema:{type:'object',additionalProperties:true,properties:{}},render:(_args,value)=>[{type:'text',text:JSON.stringify(value)}]};
export async function apply(ctx) {
  registerGoalProgress(ctx);
  const data=dataRoot();
  const storage=process.env.HARNESS_PRO_HOME||process.env.AGENTS_PRO_HOME||stateRoot();
  configureSettings(storage,data);
  const skillPolicy = new SkillPolicy(storage), skillRegistry = installSkillPolicy(ctx, skillPolicy);
  const skillRoots=await registerGlobalSkills(ctx,async()=>(await getSettings()).skillDirectories);
  const lists=join(storage,'checklists'), voices=new VoiceJobs(recordingsRoot());
  const autoSaves=new Map();
  const autoSaveSession=(session,reason)=>{
    const id=session.id,previous=autoSaves.get(id)||Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      const settings=await getSettings();
      if(settings.autoSaveSessions!==true)return;
      // Let the just-appended event reach the live log before reading it.
      await new Promise(resolve=>setTimeout(resolve,500));
      const deps=sessionLogExportDeps(ctx);await flushLiveSessionLog(deps,id);
      const content=await readSessionLogText(ctx.sessionPersistence,id);
      if(content===undefined)return;
      const events=content.trim().split('\n').map(JSON.parse);
      const title=[...events].reverse().find(event=>event.type==='session/title'&&typeof event.data?.title==='string')?.data.title||'Session';
      const zip=createZip(chatBundleFiles(events,title));
      const cwd=session.header?.cwd||process.cwd();
      await saveExportFile({cwd,directory:settings.exportDirectory,filename:sessionBundleFilename(title,reason),content:zip});
    }).catch(error=>console.error('harness-pro: auto-save failed',error));
    autoSaves.set(id,task.finally(()=>{if(autoSaves.get(id)===task)autoSaves.delete(id)}));
  };
  ctx.on('session/event',(session,event)=>{
    if(session?.header?.parentSession!==undefined)return;
    if(event.type==='user/message'){
      if(event.data?.source?.kind==='user')autoSaveSession(session,'send');
    }else if(event.type==='turn/end')autoSaveSession(session,'finish');
  });
  ctx.llm.registerAdapter(['codex-cli','grok-cli'],new CliAdapter(ctx.attachments));
  ctx.on('agent/request',async (_request,next)=>{const request=await next();return {...request,provider:request.provider==='xai'?'grok-cli':request.provider==='openai-codex'?'codex-cli':request.provider};});
  ctx.systemPrompt.section({name:'harness-pro',order:950,text:'When you need the user to answer a question, choose, clarify or approve something, call harness_pro_ask_question and wait for the submitted answer. Never assume a reply or continue dependent work while waiting. Publish tasks with harness_pro_update_checklist using stable checklist and item IDs, merge to add/update, and completed only after verification. When the user resumes pending tasks, update that existing checklist and item IDs with merge, preserve completed items, and resolve blockers before dependent work. Use the Tasks panel instead of repeating published checklists in chat.'});
  ctx.tools.register(defineTool({name:'harness_pro_update_checklist',description:'Publish persistent Tasks above this chat. Merge preserves omitted items; replace replaces only this list. Statuses: pending, in_progress, completed, blocked.',parameters:{id:text(true),title:text(),mode:{type:'string',enum:['merge','replace']},items:{type:'array',required:true,items:{type:'object',additionalProperties:false,properties:{id:text(true),text:text(true),status:{type:'string',required:true,enum:['pending','in_progress','completed','blocked']}}}}},output:resultOutput,async execute(args,exec){if(!exec.agent)throw new Error('An owning session is required');const value=await checklist(exec.agent.session.id,args,lists);return{status:'published',id:args.id,revision:value.revision};}}));
  ctx.tools.register(defineTool({name:'harness_pro_ask_question',description:'Ask required questions and wait for submitted answers. No timeout or automatic answer. Supports choices and free text.',parameters:{questions:{type:'array',required:true,items:{type:'object',additionalProperties:false,properties:{id:text(true),question:text(true),header:text(),options:{type:'array',items:{type:'object',additionalProperties:false,properties:{label:text(true),description:text()}}}}}}},output:resultOutput,async execute(args,exec){if(!exec.agent)throw new Error('An owning session is required');if(!args.questions.length||args.questions.length>3)throw new Error('Ask one to three questions');const answer=await ctx.userQuestions.ask({questions:args.questions,agent:exec.agent,signal:exec.signal});if(answer.answers.some(a=>!a.selected?.length&&!a.custom?.trim()))throw new Error('Answer was not submitted');return answer;}}));
  ctx.on('system-prompt/assemble',async (_assembly,context,next)=>{
    const assembled=await next(), agent=context.agent, id=agent?.session?.id;
    if(!id)return assembled;
    const cwd=agent.session.header?.cwd||process.cwd(),rows=await customizations(cwd),selected=await selectedAgent(storage,id);
    const instructions=[instructionText(rows,selected),await projectInstructions(cwd)].filter(text=>text!=='').join('\n\n');
    return instructions?{...assembled,sections:[...assembled.sections,{name:'harness-pro-personal-instructions',order:951,text:instructions}]}:assembled;
  });
  ctx.connection.fetch.register({path:'/api/harness-pro',methods:['GET','POST'],requestBody:'buffered',async fetch(request){
    try{
      const url=new URL(request.url), input=request.method==='POST'?await request.json():Object.fromEntries(url.searchParams), action=input.action;
      let value;
      if(action==='cli-connections')value=await cliConnections();
      else if(action==='skills')value=await skillCatalog(ctx,input.sessionId,input.name,request.signal,skillRegistry,skillPolicy);
      else if(action==='skill-enabled'){
        const catalog=await skillCatalog(ctx,input.sessionId,undefined,request.signal,skillRegistry,skillPolicy);
        if(!catalog.skills.some(skill=>skill.name===input.name))throw Error('Skill is no longer available');
        await skillPolicy.set(catalog.cwd,input.name,input.enabled);
        ctx.skills.notifyChange();
        value=await skillCatalog(ctx,input.sessionId,undefined,request.signal,skillRegistry,skillPolicy);
      }
      else if(action==='settings'){
        value=input.change?await updateSettings(input.change):await getSettings();
        if(input.change?.skillDirectories!==undefined)await skillRoots.reload();
      }
      else if(action==='skill-paths'){
        const settings=await getSettings(), session=ctx.sessions.get(input.sessionId), cwd=session?.header?.cwd||process.cwd();
        value=await skillPathReport(skillRoots,settings.skillDirectories,cwd);
      }
      else if(action==='runtime-status')value=await runtimeStatus(getSettings);
      else if(action==='runtime-install'){
        const logs=join(dataRoot(),'logs');await mkdir(logs,{recursive:true,mode:0o700});
        const file=join(logs,'bootstrap.log'),fd=openSync(file,'a');
        const child=spawn(join(base,'../scripts/bootstrap.sh'),[],{detached:true,stdio:['ignore',fd,fd],env:{...process.env,HARNESS_PRO_DATA:dataRoot(),HARNESS_PRO_HOME:storage}});
        closeSync(fd);
        child.unref();
        value={started:true,log:file};
      }
      else if(action==='checklists')value=await checklist(input.sessionId,undefined,lists);
      else if(action==='prompts')value=await prompts(join(base,'../prompts'),storage,input.change);
      else if(action==='resume-checklist')value=resumeChecklist((await checklist(input.sessionId,undefined,lists)).lists,input.id);
      else if(action==='cleanup')value={text:await cleanup(String(input.text||''),String(input.prompt||''),input.route)};
      else if(action==='phrase')value=await voices.phrase(input.audio);
      else if(action==='record')value=await voices.save(input);
      else if(action==='process'){await voices.get(input.id);voices.start(input.id);value={status:'started'};}
      else if(action==='recording')value=await voices.get(input.id);
      else if(action==='recordings')value=await voices.list(input.sessionId);
      else if(action==='customizations')value=await customizations(ctx.sessions.get(input.sessionId)?.header?.cwd||process.cwd(),input.change||{});
      else if(action==='select-agent'){
        const cwd=ctx.sessions.get(input.sessionId)?.header?.cwd||process.cwd(),rows=await customizations(cwd);
        if(input.path&&!rows.some(r=>r.kind==='agents'&&r.path===input.path))throw Error('Agent not found in this project or user customizations');
        value=await selectedAgent(storage,input.sessionId,input.path||'');
      }
      else if(action==='export'){
        if(typeof input.sessionId!=='string')throw new Error('Session is required');
        const deps=sessionLogExportDeps(ctx);await flushLiveSessionLog(deps,input.sessionId,request.signal);
        const content=await readSessionLogText(ctx.sessionPersistence,input.sessionId,request.signal);
        if(content===undefined)throw new Error('Session not found');
        const events=content.trim().split('\n').map(JSON.parse);
        const markdown=markdownFromEvents(events,input.title||'Chat'),filename=exportFilename(input.filename||'chat.md');
        if(input.download===true||input.download==='1')return new Response(markdown,{headers:{'content-type':'text/markdown;charset=utf-8','content-disposition':`attachment; filename="${filename}"`,'cache-control':'no-store'}});
        const settings=await getSettings(),cwd=ctx.sessions.get(input.sessionId)?.header?.cwd||process.cwd();
        const saved=await saveMarkdownExport({cwd,directory:input.directory||settings.exportDirectory,filename,content:markdown});
        value={saved:exportDisplayPath(cwd,saved.path),directory:exportDisplayPath(cwd,saved.directory),filename:saved.filename};
      }
      else if(action==='export-message'){
        if(typeof input.sessionId!=='string'||typeof input.messageId!=='string')throw new Error('Session and message are required');
        const deps=sessionLogExportDeps(ctx);await flushLiveSessionLog(deps,input.sessionId,request.signal);
        const content=await readSessionLogText(ctx.sessionPersistence,input.sessionId,request.signal);
        if(content===undefined)throw new Error('Session not found');
        const events=content.trim().split('\n').map(JSON.parse);
        const markdown=messageMarkdown(events,input.messageId),filename=exportFilename(input.filename||`response-${input.messageId.slice(0,8)}.md`);
        if(input.download===true||input.download==='1')return new Response(markdown,{headers:{'content-type':'text/markdown;charset=utf-8','content-disposition':`attachment; filename="${filename}"`,'cache-control':'no-store'}});
        const settings=await getSettings(),cwd=ctx.sessions.get(input.sessionId)?.header?.cwd||process.cwd();
        const saved=await saveMarkdownExport({cwd,directory:input.directory||settings.exportDirectory,filename,content:markdown});
        value={saved:exportDisplayPath(cwd,saved.path),directory:exportDisplayPath(cwd,saved.directory),filename:saved.filename};
      }
      else if(action==='user-history'){
        if(typeof input.sessionId!=='string')throw new Error('Session is required');
        const deps=sessionLogExportDeps(ctx);await flushLiveSessionLog(deps,input.sessionId,request.signal);
        const content=await readSessionLogText(ctx.sessionPersistence,input.sessionId,request.signal);
        if(content===undefined)throw new Error('Session not found');
        value={items:userHistory(content.trim().split('\n').map(JSON.parse))};
      }
      else if(action==='export-bundle'){
        if(typeof input.sessionId!=='string')throw new Error('Session is required');
        const deps=sessionLogExportDeps(ctx);await flushLiveSessionLog(deps,input.sessionId,request.signal);
        const content=await readSessionLogText(ctx.sessionPersistence,input.sessionId,request.signal);
        if(content===undefined)throw new Error('Session not found');
        const events=content.trim().split('\n').map(JSON.parse),title=input.title||'Session';
        const files=chatBundleFiles(events,title),zip=createZip(files);
        const filename=safeExportName(input.filename||`${title}.zip`,'session.zip');
        if(input.download===true||input.download==='1')return new Response(zip,{headers:{'content-type':'application/zip','content-disposition':`attachment; filename="${filename}"`,'cache-control':'no-store'}});
        const settings=await getSettings(),cwd=ctx.sessions.get(input.sessionId)?.header?.cwd||process.cwd();
        const saved=await saveExportFile({cwd,directory:input.directory||settings.exportDirectory,filename,content:zip});
        value={saved:exportDisplayPath(cwd,saved.path),directory:exportDisplayPath(cwd,saved.directory),filename:saved.filename,files:files.map(file=>file.name)};
      }
      else if(action==='kit')return new Response(await readFile(join(base,'../skill-integration/checklists/harness-pro-checklist-kit.zip')),{headers:{'content-type':'application/zip','content-disposition':'attachment; filename="harness-pro-checklist-kit.zip"'}});
      else throw new Error('Unknown Harness Pro action');
      return Response.json(value,{headers:{'cache-control':'no-store'}});
    }catch(error){return Response.json({error:error.message},{status:400});}
  }});
  ctx.effect(()=>()=>voices.dispose(),'harness-pro voice worker');
}
