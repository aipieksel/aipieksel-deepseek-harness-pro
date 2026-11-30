window.__ModuleLoader__.load({
	id: "aipieksel-dsh-pro",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		const jsx = require("react/jsx-runtime");
		const react = require("react");
		const reactDom = require("react-dom");
		const primitives = require("@deepseek-ai/dsh-client-ui-primitives");

		const css = [
			".dshFx_host{position:fixed;inset:0;pointer-events:none;z-index:80}",
			".dshFx_host [data-files-explorer-menu]{pointer-events:auto}"
		].join("");
		const tagId = "aipieksel-dsh-pro/menu.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "aipieksel-dsh-pro";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}

		function paneOfTab(layout, tabId) {
			if (layout == null || tabId == null) return;
			for (const [id, node] of Object.entries(layout.nodes ?? {})) {
				if (node?.kind === "pane" && Array.isArray(node.tabs) && node.tabs.includes(tabId)) {
					return { id, ...node };
				}
			}
		}

		function dockPaneIds(layout) {
			if (layout == null) return [];
			return Object.entries(layout.nodes ?? {}).filter(([, node]) => node?.kind === "pane" && node.host === "dock").map(([id]) => id);
		}

		function getPane(layout, paneId) {
			const node = layout?.nodes?.[paneId];
			if (node == null || node.kind !== "pane") return;
			return { id: paneId, ...node };
		}

		function relativeToRoot(root, path) {
			const r = String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
			const p = String(path ?? "").replace(/\\/g, "/");
			if (r === "") return p;
			if (p === r) return ".";
			if (p.startsWith(`${r}/`)) return p.slice(r.length + 1);
			return p;
		}

		function basename(path) {
			const trimmed = String(path ?? "").replace(/[/\\]+$/, "");
			const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
			return cut < 0 ? trimmed : trimmed.slice(cut + 1);
		}

		function isHtmlPath(path) {
			return /\.(html?|xhtml)$/i.test(path);
		}

		async function copyText(text) {
			try {
				await navigator.clipboard.writeText(text);
				return;
			} catch {}
			const field = document.createElement("textarea");
			field.value = text;
			field.setAttribute("readonly", "");
			field.style.position = "fixed";
			field.style.left = "-9999px";
			document.body.appendChild(field);
			field.select();
			document.execCommand("copy");
			field.remove();
		}

		function pointRect(x, y) {
			return {
				x,
				y,
				width: 0,
				height: 0,
				top: y,
				left: x,
				right: x,
				bottom: y,
				toJSON() {
					return this;
				}
			};
		}

		function decodeBase64Bytes(data) {
			const binary = atob(data);
			const bytes = new Uint8Array(binary.length);
			for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
			return bytes;
		}

		function parentSplitOf(layout, paneId) {
			return Object.values(layout?.nodes ?? {}).find((node) => node?.kind === "split" && Array.isArray(node.children) && node.children.includes(paneId));
		}

		// Two docked panes appear left-to-right in the split's child order.
		function isRightPane(layout, paneId) {
			const parent = parentSplitOf(layout, paneId);
			return parent === undefined || parent.axis !== "row" || parent.children[parent.children.length - 1] === paneId;
		}

		// Files stay on the right. When a file is opened from the tree, prepare
		// the preview pane on the left (or move the Files tab to the right half)
		// and return the pane id the preview tab should use.
		function previewPaneBeside(controller, sessionId, filesTabId) {
			const layout = typeof controller.layoutOf === "function" ? controller.layoutOf(sessionId) : undefined;
			if (layout === undefined) return;
			const fromPane = paneOfTab(layout, filesTabId);
			if (fromPane == null || fromPane.host !== "dock") return;
			const actions = controller.adopted?.get(sessionId)?.store?.actions;
			const panes = dockPaneIds(layout);
			if (panes.length === 1) {
				const created = typeof controller.split === "function" ? controller.split(fromPane.id) : undefined;
				if (created === undefined) return;
				// Open the preview beside Files first, then move Files to the
				// right pane; moving it first leaves an empty pane that the
				// dock can remove before the preview opens.
				return typeof actions?.placeTab === "function" ? { paneId: fromPane.id, moveFilesTo: created } : { paneId: created };
			}
			const other = panes.find((id) => id !== fromPane.id);
			if (other === undefined) return;
			if (isRightPane(layout, fromPane.id)) return { paneId: other };
			if (typeof actions?.placeTab !== "function") return { paneId: other };
			// The tree is on the left and the preview on the right: swap them.
			const latest = controller.layoutOf(sessionId);
			const otherPane = getPane(latest, other);
			let index = 0;
			for (const tabId of otherPane?.tabs ?? []) actions.placeTab(sessionId, tabId, fromPane.id, index++);
			actions.placeTab(sessionId, filesTabId, other, 0);
			return { paneId: fromPane.id };
		}

		function wrapFileTreeSplit(controller, ctx) {
			if (controller == null || typeof controller.openResourceIn !== "function" || controller.__dshFilesExplorerSplit) return;
			const original = controller.openResourceIn.bind(controller);
			controller.openResourceIn = function openResourceIn(sessionId, address, options = {}) {
                const isFile = typeof address === "string" && address.startsWith("dsh-resource://file/");
				const layout = typeof controller.layoutOf === "function" ? controller.layoutOf(sessionId) : undefined;
				const filesTab = layout == null ? undefined : Object.values(layout.tabs ?? {}).find((tab) => tab?.kind === "files");
				const filesPane = filesTab === undefined ? undefined : paneOfTab(layout, filesTab.id);
				const targetPane = options.paneId ?? layout?.activePaneId;
				const landsOnFiles = isFile && filesPane != null && targetPane === filesPane.id && options.replaceTab === undefined;
                if (landsOnFiles && dockPaneIds(layout).length===1 && !options.agentsProRoomReady) {
                    ctx.layout.panels.setRightbar(Math.max(800,window.innerWidth*.45));
                    requestAnimationFrame(()=>requestAnimationFrame(()=>{
                        const {agentsProRoomReady,...nextOptions}=options;
                        controller.openResourceIn(sessionId,address,{...nextOptions,agentsProRoomReady:true});
                    }));
                    return;
                }
				if (landsOnFiles) {
					const placement = previewPaneBeside(controller, sessionId, filesTab.id);
					if (placement !== undefined) {
						let replaceTab;
						if (placement.moveFilesTo === undefined) try {
							const latest = controller.layoutOf(sessionId);
							const pane = getPane(latest, placement.paneId);
							const only = pane?.tabs?.length === 1 ? pane.tabs[0] : undefined;
							const onlyTab = only === undefined ? undefined : latest?.tabs?.[only];
							if (onlyTab != null && (onlyTab.kind === "files" || onlyTab.kind === "guide")) replaceTab = only;
                            const existing = pane?.tabs?.find(id => latest.tabs[id]?.contentId === address);
                            if (existing) replaceTab = existing;
						} catch {}
						const result = original(sessionId, address, {
							...options,
							paneId: placement.paneId,
                            revealIfOpened: false,
							...replaceTab === undefined ? {} : { replaceTab }
						});
						if (placement.moveFilesTo !== undefined) {
							const actions = controller.adopted?.get(sessionId)?.store?.actions;
							try { actions?.placeTab?.(sessionId, filesTab.id, placement.moveFilesTo, 0); } catch {}
						}
						return result;
					}
				}
				return original(sessionId, address, options);
			};
			controller.__dshFilesExplorerSplit = true;
		}

		function sessionSnapshot(ctx) {
			return ctx.sessions?.list?.getSnapshot?.() ?? {};
		}

		function currentSession(ctx) {
			const list = sessionSnapshot(ctx);
			const id = list.current;
			return {
				id,
				cwd: id === undefined ? undefined : list.byId?.[id]?.cwd
			};
		}

		function workspaceRoot(cwd) {
			return document.querySelector("[data-files-root]")?.getAttribute("data-files-root") || cwd || "";
		}

		function menuItems(kind, path) {
			const html = kind === "file" && isHtmlPath(path);
			const items = [{id:"add-chat",label:"Add to Chat"},{id:"comment",label:"Add Comment"},{id:"voice-comment",label:"Add Comment with Voice"},{type:"separator",id:"sep-pro"}];
			if (kind === "file") {
				items.push({
					id: "open",
					label: "Open",
					icon: jsx.jsx(primitives.IconRightUpOutline16, { size: 16 })
				});
				if (html) items.push({
					id: "open-tab",
					label: "Open in New Tab",
					icon: jsx.jsx(primitives.IconRightUpOutline16, { size: 16 })
				});
				items.push({ type: "separator", id: "sep-open" });
			}
			items.push(
				{
					id: "copy-path",
					label: "Copy Path",
					icon: jsx.jsx(primitives.IconCopyOutline16, {})
				},
				{
					id: "copy-relative",
					label: "Copy Relative Path",
					icon: jsx.jsx(primitives.IconCopyOutline16, {})
				},
				{
					id: "copy-name",
					label: "Copy Name",
					icon: jsx.jsx(primitives.IconCopyOutline16, {})
				},
				{ type: "separator", id: "sep-copy" },
				{
					id: "reveal",
					label: "Reveal in Finder",
					icon: jsx.jsx(primitives.IconFolderOpenOutline16, {})
				},
				{
					id: "open-app",
					label: kind === "directory" ? "Open in Finder" : "Open with Default App",
					icon: jsx.jsx(primitives.IconFolderOpenOutline16, {})
				}
			);
			return items;
		}

		function FilesExplorerMenu({ open, x, y, items, onSelect, onClose }) {
			const getAnchorRect = react.useCallback(() => pointRect(x, y), [x, y]);
			return jsx.jsx("div", {
				"data-files-explorer-menu": true,
				children: jsx.jsx(primitives.Menu, {
					open,
					items,
					onSelect,
					onClose,
					portal: true,
					anchor: null,
					side: "right",
					align: "start",
					getAnchorRect
				})
			});
		}

		function mountMenu(onSelect) {
			let host = document.querySelector("[data-files-explorer-host]");
			if (host == null) {
				host = document.createElement("div");
				host.className = "dshFx_host";
				host.dataset.filesExplorerHost = "";
				document.body.appendChild(host);
			}
			const root = host.__dshFilesExplorerRoot ?? (reactDom.createRoot ? reactDom.createRoot(host) : undefined);
			if (root == null) throw new Error("aipieksel-dsh-pro: ReactDOM.createRoot is unavailable");
			host.__dshFilesExplorerRoot = root;
			let state = { open: false, x: 0, y: 0, items: [] };
			const render = () => {
				root.render(jsx.jsx(FilesExplorerMenu, {
					open: state.open,
					x: state.x,
					y: state.y,
					items: state.items,
					onSelect,
					onClose: () => {
						state = { ...state, open: false };
						render();
					}
				}));
			};
			render();
			return {
				show(next) {
					state = { open: true, ...next };
					render();
				},
				hide() {
					state = { ...state, open: false };
					render();
				}
			};
		}

		async function openHtmlInTab(ctx, sessionId, path) {
			const result = await ctx.remote.workspaceFiles.readAll(sessionId, path);
			if (result?.ok && typeof result.value?.data === "string") {
				const blob = new Blob([decodeBase64Bytes(result.value.data)], { type: "text/html;charset=utf-8" });
				const url = URL.createObjectURL(blob);
				const opened = window.open(url, "_blank", "noopener,noreferrer");
				setTimeout(() => URL.revokeObjectURL(url), 120000);
				if (opened != null) return;
			}
			await ctx.remote.session.openWorkspacePath({ path });
		}

		const inject = [
			"sidebarRight",
			"sessions",
			"remote",
			"remote.workspaceFiles",
			"remote.session", "layout", "locale", "slots", "conversation", "documentPreviews"
		];

        // Open the Files tab on the right, splitting a preview-only pane when
        // needed so the tree never replaces the preview.
        function openFilesPane(controller, sessionId) {
          const layout = typeof controller.layoutOf === "function" ? controller.layoutOf(sessionId) : undefined;
          const panes = dockPaneIds(layout);
          if (panes.length === 1) {
            const hasFiles = Object.values(layout?.tabs ?? {}).some((tab) => tab?.kind === "files");
            if (hasFiles) { controller.openTabIn(sessionId, "files"); return; }
            const created = typeof controller.split === "function" ? controller.split(panes[0]) : undefined;
            if (created !== undefined) { controller.openTabIn(sessionId, "files", { paneId: created }); return; }
            controller.openTabIn(sessionId, "files");
            return;
          }
          if (panes.length > 1) { controller.openTabIn(sessionId, "files", { paneId: panes[panes.length - 1] }); return; }
          controller.openTabIn(sessionId, "files");
        }

        // One in-app path for every local file gesture: folder -> Files tree,
        // file -> document preview. No local path is handed to the OS here.
        async function openLocalPath(ctx,sessionId,path){
          const clean=String(path||'').replace(/:\d+(?::\d+)?$/,'');
          if(!clean)throw Error('Missing file path');
          const directory=await ctx.remote.workspaceFiles.list(sessionId,clean);
          if(directory.ok){
            openFilesPane(ctx.sidebarRight,sessionId);
            const session=ctx.sessions.list.getSnapshot()?.byId?.[sessionId]||currentSession(ctx);
            const root=(session.cwd||'').replace(/\/$/,''),absolute=clean.startsWith('/')?clean:root+'/'+clean,relative=absolute.startsWith(root+'/')?absolute.slice(root.length+1):'';
            let part=root;
            for(const segment of relative.split('/').filter(Boolean)){
              part+='/'+segment;let row;
              for(let attempt=0;attempt<25;attempt++){row=document.querySelector('[data-files-path='+JSON.stringify(part)+'] > button');if(row)break;await new Promise(r=>setTimeout(r,80));}
              if(row){if(row.getAttribute('aria-expanded')==='false')row.click();row.scrollIntoView({block:'nearest'});}
            }
            return;
          }
          ctx.sidebarRight.openResourceIn(sessionId,'dsh-resource://file/session/'+encodeURIComponent(sessionId)+'/'+clean.split('/').map(encodeURIComponent).join('/'));
        }

        function installFileClickGuard(ctx){
          const open=async(sessionId,path)=>{try{await openLocalPath(ctx,sessionId,path);}catch(error){const status=ctx.__agentsPro?.state(sessionId);if(status){status.status=error.message;ctx.__agentsPro.notify();}else console.error(error);}};
          const onClick=event=>{
            const anchor=event.target instanceof Element?event.target.closest('a[href]'):null;
            if(anchor===null||anchor.hasAttribute('download'))return;
            const href=anchor.getAttribute('href')||'',session=currentSession(ctx);
            if(session.id===undefined)return;
            if(/^dsh-resource:\/\/file\//i.test(href)){
              event.preventDefault();event.stopPropagation();
              const owner=/^dsh-resource:\/\/file\/session\/([^/]+)\//i.exec(href)?.[1],target=owner===undefined?session.id:decodeURIComponent(owner);
              try{ctx.sidebarRight.openResourceIn(target,href);}catch(error){open(target,href);}
              return;
            }
            if(/^file:\/\//i.test(href)){
              let path;
              try{path=decodeURIComponent(new URL(href).pathname);}catch{return;}
              event.preventDefault();event.stopPropagation();
              void open(session.id,path);
            }
          };
          document.addEventListener('click',onClick,true);
          ctx.effect(()=>()=>document.removeEventListener('click',onClick,true),'harness-pro local file click guard');
        }

        // Project file extensions we are willing to treat as a clickable path.
        // A prose token must end in one of these (optionally with :line[:col]),
        // which keeps versions, domains and ordinary punctuation inert.
        const FILE_EXTENSIONS=new Set('md mdx markdown txt ts tsx js jsx mjs cjs json jsonc css scss sass less html htm xhtml xml svg png jpg jpeg gif webp avif pdf py rb go rs java kt swift sh bash zsh fish ps1 yml yaml toml ini conf env sql prisma graphql gql vue svelte astro lock log csv tsv zip tar gz mp3 wav mp4 mov webm map wasm ipynb'.split(' '));
        function localPathToken(value){
          const raw=String(value??'').trim();
          if(raw===''||raw.length>600)return undefined;
          if(/\s/.test(raw)&&!/^(?:\/|~\/|\.{0,2}\/|[A-Za-z]:[\\/])/.test(raw))return undefined;
          if(/^(?:https?:|mailto:|data:|dsh-resource:|#)/i.test(raw))return undefined;
          const clean=raw.replace(/:\d+(?::\d+)?$/,'');
          if(!/\.[A-Za-z0-9]{1,8}$/.test(clean))return undefined;
          if(!FILE_EXTENSIONS.has(clean.slice(clean.lastIndexOf('.')+1).toLowerCase()))return undefined;
          return raw;
        }

        // Turn bare prose paths (the "outputs/....md" case) into inline code so
        // the native MarkdownText file-mention resolver can make them clickable.
        // Code fences, inline code, links, images, URLs, emails and HTML tags are
        // stashed first so the rewrite never touches an existing construct.
        function linkifyBarePaths(text){
          const stash=[];
          const protect=value=>`\u0000${stash.push(value)-1}\u0000`;
          let output=String(text??'');
          output=output.replace(/```[\s\S]*?```/g,protect);
          output=output.replace(/~~~[\s\S]*?~~~/g,protect);
          output=output.replace(/`[^`\n]*`/g,protect);
          output=output.replace(/!\[[^\]]*\]\([^)]*\)/g,protect);
          output=output.replace(/\[[^\]]*\]\([^)]*\)/g,protect);
          output=output.replace(/\[[^\]]*\]\[[^\]]*\]/g,protect);
          output=output.replace(/https?:\/\/[^\s<>"'`]+/g,protect);
          output=output.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,protect);
          output=output.replace(/<[^>]+>/g,protect);
          output=output.replace(/(^|[\s([{"'*])((?:\.{0,2}\/|~\/|\/)?(?:[A-Za-z0-9_@.+-]+\/)*[A-Za-z0-9_@.+-]+\.[A-Za-z0-9]{1,8}(?::\d+(?::\d+)?)?)(?=$|[\s)\]}"'*,.;:!?])/g,(match,prefix,path,offset,whole)=>{
            const token=localPathToken(path);
            if(token===undefined)return match;
            // Do not linkify the tail of an unquoted path that contains spaces:
            // "/Volumes/Byron SSD/x.md" must stay intact and be quoted instead.
            const preceding=/([A-Za-z][A-Za-z0-9_.-]*)$/.exec(whole.slice(0,offset))?.[1];
            if(preceding!==undefined&&/^[A-Z]/.test(preceding)&&/^[A-Z]/.test(token)&&token.includes('/'))return match;
            return prefix+'`'+token+'`';
          });
          return output.replace(/\u0000(\d+)\u0000/g,(_,index)=>stash[Number(index)]);
        }

        // The shipped favicon switches from black to white through
        // prefers-color-scheme, so two tabs/origins can cache different
        // colors. Pin one high-contrast black tile with a white glyph instead.
        function installFavicon(){
          const apply=svg=>{
            let fixed=svg.replace(/<style[\s\S]*?<\/style>/i,'').replaceAll('fill="#000"','fill="#fff"');
            fixed=fixed.replace(/<svg([^>]*)>/i,'<svg$1><rect width="50" height="50" rx="10" fill="#000"/>');
            const link=document.createElement('link');
            link.rel='icon';link.type='image/svg+xml';link.sizes='any';
            link.href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fixed);
            link.dataset.agentsProFavicon='true';
            for(const node of document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]'))node.remove();
            document.head.append(link);
          };
          fetch('/favicon.svg',{cache:'no-store'}).then(response=>response.ok?response.text():Promise.reject()).then(apply).catch(()=>{});
        }

        function installFileLinks(ctx) {
          const markdown=primitives.MarkdownText,original=markdown?.type;
          if(typeof original!=='function')return;
          markdown.type=function AgentsProMarkdown(props){
            const local=new Set(),session=currentSession(ctx);
            const rewritten=props.text?.replace(/\[([^\]\n]+)\]\((<[^>]+>|[^)\n]+)\)/g,(whole,label,target)=>{
              let path=target.replace(/^<|>$/g,'');
              if(/^(?:https?:|mailto:|#|data:|dsh-resource:)/i.test(path)||(!path.includes('/')&&!/\.[a-z0-9]{1,8}(?::\d+)?$/i.test(path)))return whole;
              if(path.startsWith('file://')){try{path=decodeURIComponent(new URL(path).pathname);}catch{return whole;}}
              local.add(path);return label+' (`'+path.replace(/`/g,'')+'`)';
            });
            const text=linkifyBarePaths(rewritten);
            const openPath=path=>openLocalPath(ctx,session.id,path).catch(error=>{const status=ctx.__agentsPro?.state(session.id);if(status){status.status=error.message;ctx.__agentsPro.notify();}else console.error(error);});
            return react.createElement(original,{...props,text,fileMentions:{resolve:path=>{
              const native=props.fileMentions?.resolve(path);
              if(native!==undefined)return native;
              const token=localPathToken(path);
              if(!token&&!local.has(path))return undefined;
              const value=token||path;
              return {title:value,label:'Open '+value,open:()=>void openPath(value)};
            }}});
          };
          ctx.effect(()=>()=>{markdown.type=original;});
        }

        function installPro(ctx) {
          const h=react.createElement;
          const endpoint='/api/harness-pro';
          const api=async input=>{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});const value=await r.json();if(!r.ok)throw Error(value.error||'Harness Pro request failed');return value;};
          const states=new Map(), listeners=new Set();
          const notify=()=>listeners.forEach(f=>f());
          const state=id=>{if(!states.has(id))states.set(id,{status:'',busy:false});return states.get(id);};
          let preferences={send:false,cleanup:true,voiceSend:true,filesPinned:false,activity:false};
          try{const stored=localStorage.getItem('harness-pro.preferences')||localStorage.getItem('agents-pro.preferences')||'{}';preferences={...preferences,...JSON.parse(stored),activity:(localStorage.getItem('harness-pro.activity')??localStorage.getItem('agents-pro.activity'))==='true'};}catch{}
          const settings=()=>preferences;
          const persistLocal=()=>{localStorage.setItem('harness-pro.preferences',JSON.stringify(preferences));localStorage.setItem('harness-pro.activity',String(preferences.activity));notify();};
          let settingsWrites=Promise.resolve();
          const setSettings=next=>{preferences={...preferences,...next};persistLocal();settingsWrites=settingsWrites.then(()=>api({action:'settings',change:next})).catch(e=>{const id=currentSession(ctx).id;error(id,e);});};
          api({action:'settings'}).then(async value=>{if(!value.settingsVersion){const change=Object.fromEntries(['send','cleanup','voiceSend','prompt','filesPinned','activity'].filter(k=>preferences[k]!==undefined).map(k=>[k,preferences[k]]));value=await api({action:'settings',change});}preferences=value;persistLocal();}).catch(e=>error(currentSession(ctx).id,e));
          const input=id=>{const scope=ctx.sessions.scope(id);return scope?ctx.conversation.input.for(scope):undefined;};
          const attach=async(id,path,kind='file')=>{
            if(kind==='directory'){insert(id,'\n[directory: '+path+']\n');return;}
            const result=await ctx.remote.workspaceFiles.readAll(id,path);if(!result.ok)throw Error(result.error.message);
            const ext=path.split('.').pop().toLowerCase(),mime=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'})[ext]||'application/octet-stream';
            const files=ctx.conversation.createDrafts(id,[new File([decodeBase64Bytes(result.value.data)],basename(path),{type:mime})]);
            if(!input(id).addAttachments(files.map(f=>f.id))){ctx.conversation.releaseDraftAttachments(files);throw Error('Chat input is busy; try again.');}
          };
          const error=(id,e)=>{Object.assign(state(id),{busy:false,failed:true,status:e.message});notify();};
          const useTick=()=>{const [,update]=react.useState(0);react.useEffect(()=>{const f=()=>update(n=>n+1);listeners.add(f);return()=>listeners.delete(f);},[]);};
          const selectionSpan=id=>{
            const draft=input(id)?.state.getSnapshot().draft||'';
            const selection=window.getSelection();
            let start=draft.length,end=start;
            const editor=selection?.anchorNode?.parentElement?.closest('[contenteditable="true"]');
            if(editor?.isConnected&&selection.rangeCount){
              const range=selection.getRangeAt(0);
              if(editor.contains(range.startContainer)&&editor.contains(range.endContainer)){
                const before=range.cloneRange();before.selectNodeContents(editor);before.setEnd(range.startContainer,range.startOffset);
                start=Math.min(before.toString().length,draft.length);end=Math.min(start+range.toString().length,draft.length);
              }
            }
            return {draft,start,end};
          };
          const capture=id=>selectionSpan(id);
          // Merge dictated text into whatever the composer holds now. A draft typed while
          // transcription/cleanup runs is kept: the text lands at the live caret (or the
          // end) instead of being dropped. This is the fix for "chat has changed".
          const merge=(id,text,anchor=capture(id))=>{
            const target=input(id);if(!target)throw Error('Original chat is unavailable; recover the saved recording when you reopen it.');
            const now=target.state.getSnapshot().draft||'';
            // Only read the browser caret while this is the visible chat; when
            // delivery finishes after a navigation, append to that chat's draft.
            const current=id===currentSession(ctx).id?selectionSpan(id):{draft:now,start:now.length,end:now.length};
            let start,end;
            if(now===anchor.draft){start=Math.min(anchor.start,now.length);end=Math.min(anchor.end,now.length);}
            else if(current.draft===now){start=Math.min(current.start,now.length);end=Math.min(current.end,now.length);}
            else {start=now.length;end=now.length;}
            if(end<start)end=start;
            const separator=start===now.length&&now!==''&&!/\s$/.test(now)&&!/^\s/.test(text)?' ':'';
            const value=now.slice(0,start)+separator+text+now.slice(end);
            target.setDraft(value);
            return {value,changed:now!==anchor.draft,caret:start+separator.length+text.length};
          };
          const insert=(id,text,anchor=capture(id))=>merge(id,text,anchor);
          const sessionTitle=id=>{const meta=ctx.sessions.list.getSnapshot()?.byId?.[id];return meta?.displayTitle||meta?.title||'chat';};
          // Queue against the recording's owning session, not the chat that is
          // selected when transcription finishes. The native conversation
          // service creates the optimistic echo and owns queue admission.
          const queueSessionText=async(id,text,attachmentIds=[])=>{
            const session=ctx.sessions.binding(id)?.session;
            if(!session)throw Error('The chat that owns this recording is no longer open. The recording is saved.');
            if((typeof text!=='string'||text.trim()==='')&&attachmentIds.length===0)throw Error('The recording has no text to send. The recording is saved.');
            if(typeof ctx.conversation?.sendSession==='function'){
              const outcome=await ctx.conversation.sendSession(session,text,[...attachmentIds],'queue');
              if(outcome?.kind==='success')return session;
              const promptError=session.getSnapshot?.()?.promptError;
              throw Error(promptError?.message||'The chat could not queue the recording. The recording is saved.');
            }
            const submission=session.beginSubmission({mode:'queue',text,attachments:[]});
            try{
              const result=await session.prompt([{type:'text',text}],'queue',undefined,submission.requestId);
              if(!result.ok)throw Error(result.error?.message||'The chat could not queue the recording. The recording is saved.');
              return session;
            }catch(error){submission.abandon?.();throw error;}
          };
          // YYYYMMDD_HH-MM_<chat title>.md; the server repeats this sanitizer
          // for the Content-Disposition header, so the saved name matches.
          const exportFilename=(title,suffix='')=>{
            const now=new Date(),pad=value=>String(value).padStart(2,'0');
            const stamp=`${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
            const clean=String(title||'Chat').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^[-.]+|[-.]+$/g,'').slice(0,80)||'Chat';
            return `${stamp}_${clean}${suffix}.md`;
          };
          const exportArchiveName=title=>exportFilename(title).replace(/\.md$/,'.zip');
          const download=(action,id,title,filename)=>{const params={action,sessionId:id||'',title:title||'Chat'};if(filename)params.filename=filename;const a=document.createElement('a');a.href=endpoint+'?'+new URLSearchParams(params);a.download=filename||(action==='kit'?'harness-pro-checklist-kit.zip':'chat.md');a.click();};
          const saveExport=async(action,payload,filename)=>{
            const result=await api({action,...payload,filename});
            const status=`Saved to ${result.saved}`;
            for(const key of new Set([payload.sessionId,currentSession(ctx).id].filter(Boolean)))Object.assign(state(key),{status,failed:false,exportPath:key===payload.sessionId?exportPathInfo(payload.sessionId,result):undefined});
            notify();
            return result;
          };
          // Left-sidebar Save Session as Markdown: one Markdown file per chat
          // turn plus session.md, zipped and written to the export folder.
          const saveBundle=async(id,title)=>{
            const meta=ctx.sessions.list.getSnapshot()?.byId?.[id];
            const resolved=meta?.title||title||meta?.displayTitle||'Session';
            const result=await api({action:'export-bundle',sessionId:id,title:resolved,filename:exportArchiveName(resolved)});
            const status=`Saved session bundle to ${result.saved}`;
            for(const key of new Set([id,currentSession(ctx).id].filter(Boolean)))Object.assign(state(key),{status,failed:false,exportPath:key===id?exportPathInfo(id,result):undefined});
            notify();
          };
          const resourceAddress=(sessionId,path)=>'dsh-resource://file/session/'+encodeURIComponent(sessionId)+'/'+String(path).split('/').map(encodeURIComponent).join('/');
          const exportPathInfo=(sessionId,result)=>{
            const display=String(result?.saved||''), cwd=String(ctx.sessions.list.getSnapshot()?.byId?.[sessionId]?.cwd||'').replace(/\/+$/,'');
            const absolute=display.startsWith('/')?display:(cwd&&display?cwd+'/'+display:display);
            const relative=display.startsWith('/')&&cwd&&absolute.startsWith(cwd+'/')?absolute.slice(cwd.length+1):display;
            return {sessionId,display,absolute,relative};
          };
          const openExportPath=info=>{
            try{ctx.sidebarRight.openResourceIn(info.sessionId,resourceAddress(info.sessionId,info.absolute));}
            catch(e){state(info.sessionId).status=e.message;state(info.sessionId).failed=true;notify();}
          };
          const showExportPathMenu=(event,info)=>{
            event.preventDefault();event.stopPropagation();
            const rect=pointRect(event.clientX,event.clientY);
            modalHost(function ExportPathMenu({onClose}){
              const items=[{id:'copy-path',label:'Copy Path',icon:h(primitives.IconCopyOutline16)},{id:'copy-relative',label:'Copy Relative Path',icon:h(primitives.IconCopyOutline16)},{type:'separator',id:'sep-path'},{id:'open',label:'Open in Preview',icon:h(primitives.IconRightUpOutline16)}];
              const select=async id=>{onClose();try{if(id==='copy-path')await copyText(info.absolute);else if(id==='copy-relative')await copyText(info.relative);else if(id==='open')openExportPath(info);}catch(e){state(info.sessionId).status=e.message;state(info.sessionId).failed=true;notify();}};
              return h(primitives.Menu,{open:true,portal:true,anchor:null,getAnchorRect:()=>rect,side:'right',align:'start',items,onClose,onSelect:select});
            });
          };
          // Shell-style composer history: Up recalls the previous sent message,
          // Up again goes older, Down returns toward the saved draft.
          const installComposerHistory=()=>{
            const histories=new Map();
            const onKeyDown=async event=>{
              if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
              const id=currentSession(ctx).id;
              if(id===undefined)return;
              if(!(event.target instanceof Element)||event.target.closest('[contenteditable="true"]')===null)return;
              if(event.key!=='ArrowUp'&&event.key!=='ArrowDown'){histories.delete(id);return;}
              if(document.querySelector('[role=menu]:not([hidden]),[role=listbox]:not([hidden])'))return;
              const target=input(id);if(target===undefined)return;
              const entry=histories.get(id);
              if(event.key==='ArrowUp'){
                if(entry?.active===true){event.preventDefault();if(entry.index>0)entry.index-=1;target.setDraft(entry.items[entry.index]??'');return;}
                const draft=target.state.getSnapshot().draft||'',caret=selectionSpan(id);
                if(draft.trim()!==''&&caret.start!==0)return;
                event.preventDefault();
                let items=[];
                try{items=(await api({action:'user-history',sessionId:id})).items||[];}catch{return;}
                if(items.length===0)return;
                const next={items,index:items.length-1,draft,active:true};
                histories.set(id,next);target.setDraft(next.items[next.index]);
                return;
              }
              if(entry?.active!==true)return;
              event.preventDefault();
              if(entry.index<entry.items.length-1){entry.index+=1;target.setDraft(entry.items[entry.index]);}
              else {target.setDraft(entry.draft);histories.delete(id);}
            };
            document.addEventListener('keydown',onKeyDown,true);
            ctx.effect(()=>()=>document.removeEventListener('keydown',onKeyDown,true),'harness-pro composer history');
          };
          let recording;
          const recordingJobs=new Map();
          async function deliver(id,row,anchor,onText){
            if(onText){onText(row.cleaned);state(id).status='Comment ready';return;}
            if(row.send){
              // Keep a draft typed while transcription ran, but send through the
              // session binding so navigating away cannot lose or redirect it.
              let target,merged={value:row.cleaned,changed:false,detached:true};
              try{target=input(id);if(target)merged=merge(id,row.cleaned,anchor);}catch{}
              const attachmentIds=target?[...(target.attachmentIds||[])]:[];
              await queueSessionText(id,merged.value,attachmentIds);
              if(attachmentIds.length&&typeof target?.commitSend==='function')target.commitSend(attachmentIds);
              try{const current=input(id);if(target&&current?.state.getSnapshot().draft===merged.value)current.setDraft('');}catch{}
              const title=sessionTitle(id);
              state(id).status=merged.changed?'Sent / queued to '+title+' (kept your newer draft text)':'Sent / queued to '+title;
            }else{insert(id,row.cleaned,anchor);state(id).status='Draft ready';}
          }
          function processRecording(id,row,anchor,onText,sendOverride){
            const existing=recordingJobs.get(row.id);if(existing)return existing;
            const job=(async()=>{
              const s=state(id);s.busy=true;s.job=row.id;notify();
              await api({action:'process',id:row.id});
              let done;
              do {await new Promise(r=>setTimeout(r,750));done=await api({action:'recording',id:row.id});s.status=done.status==='cleaning'?'Cleaning up…':'Transcribing…';notify();}while(!['ready','failed'].includes(done.status));
              if(done.status==='failed')throw Error(done.error+(done.raw?' Raw transcript is ready — open Saved recordings to insert it.':' — recording saved.'));
              s.ready=done;await deliver(id,{...done,...sendOverride===undefined?{}:{send:sendOverride}},anchor,onText);s.busy=false;notify();
            })();
            recordingJobs.set(row.id,job);
            return job.finally(()=>{if(recordingJobs.get(row.id)===job)recordingJobs.delete(row.id);});
          }
          async function startVoice(id,onText,sendOverride){
            if(recording){if(recording.id!==id)throw Error('Recording in another chat. Stop it there first.');if(sendOverride!==undefined)recording.send=sendOverride;recording.media.stop();return;}
            const anchor=capture(id),prefs=settings();
            const stream=await navigator.mediaDevices.getUserMedia({audio:true});
            const media=new MediaRecorder(stream),chunks=[];recording={id,media,stream,send:prefs.send===true};
            let phraseBusy=false,lastChecked=0,lastSpeech=Date.now(),heard=false,waveRaf=0,lastWavePaint=0;
            const audioContext=new AudioContext(),analyser=audioContext.createAnalyser();audioContext.createMediaStreamSource(stream).connect(analyser);analyser.fftSize=512;const samples=new Float32Array(analyser.fftSize);
            const meter=setInterval(async()=>{analyser.getFloatTimeDomainData(samples);const level=Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);if(level>.018){lastSpeech=Date.now();heard=true;}if(prefs.voiceSend===false||onText||!heard||phraseBusy||Date.now()-lastSpeech<1200||lastSpeech<=lastChecked||chunks.length<2)return;phraseBusy=true;lastChecked=lastSpeech;try{const snapshot=new Blob(chunks,{type:media.mimeType});const audio=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(snapshot);});const result=await api({action:'phrase',audio});if(result.send&&recording?.media===media){recording.voiceSend=true;media.stop();}}catch(e){state(id).status='Recording… (send phrase unavailable: '+e.message+')';notify();}finally{phraseBusy=false;}},500);
            // Live level bars while recording. Cheap: one analyser read + notify ~16x/s.
            const paintWave=timestamp=>{
              if(!recording||recording.media!==media){return;}
              waveRaf=requestAnimationFrame(paintWave);
              if(timestamp-lastWavePaint<60)return;lastWavePaint=timestamp;
              analyser.getFloatTimeDomainData(samples);
              const bars=9,width=Math.max(1,Math.floor(samples.length/bars)),next=[];
              for(let bar=0;bar<bars;bar++){
                let sum=0;for(let i=0;i<width;i++){const value=samples[bar*width+i]||0;sum+=value*value;}
                const level=Math.sqrt(sum/width),previous=state(id).wave?.[bar]||0;
                next.push(Math.max(level,previous*.55));
              }
              state(id).wave=next;notify();
            };
            waveRaf=requestAnimationFrame(paintWave);

            state(id).failed=false;state(id).status='Recording…';notify();
            media.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
            media.onstop=async()=>{
              const phraseSend=recording?.voiceSend===true,requestedSend=recording?.send===true;cancelAnimationFrame(waveRaf);clearInterval(meter);audioContext.close();stream.getTracks().forEach(t=>t.stop());recording=undefined;state(id).wave=null;
              const blob=new Blob(chunks,{type:media.mimeType});state(id).audio=blob;state(id).status='Saving recording…';state(id).busy=true;notify();
              try{
                const audio=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(blob);});
                const row=await api({action:'record',sessionId:id,audio,send:!onText&&(phraseSend||requestedSend),voiceSend:phraseSend,prompt:prefs.cleanup===false?'off':prefs.prompt});
                state(id).saved=row;notify();await processRecording(id,row,anchor,onText);
              }catch(e){error(id,e);}
            };
            media.start(1000);
          }
          const paths={mic:'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11v1a6 6 0 0 0 12 0v-1M12 18v4M8 22h8',send:'M9 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM3 11v1a6 6 0 0 0 12 0M9 18v4M5 22h8M19 15V3M15 7l4-4 4 4',broom:'m14 3 7 7M18 6l-7 8M5 12l7 7M4 13l-2 8 8-2 3-4-5-5-4 3ZM4 21l4-5'};
          const icon=name=>paths[name]?h('svg',{viewBox:'0 0 24 24',width:16,height:16,fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[name]})):h(name==='folder'?primitives.IconFolderClose16:primitives.IconChevronDownOutline14);
          const btn=(label,onClick,child,extra={})=>h(primitives.Button,{size:'sm',title:label,'aria-label':label,onClick,...extra},child||label);
          // Native components own color, borders, typography, focus and hover. Only layout lives here.
          const css=document.createElement('style');css.dataset.agentsPro='layout';css.textContent=`
            @media(min-width:768px){[data-sidebar-right-panel] [data-dockkit-cell]:has(>[data-dockkit-pane] [data-files-root]){flex:0 0 320px!important;min-width:320px;max-width:320px}[data-sidebar-right-panel] [data-dockkit-split]:has(>[data-dockkit-cell]>[data-dockkit-pane] [data-files-root])>[data-dockkit-cell]:not(:has([data-files-root])){flex:1 1 0!important}}
            .ap-controls{display:flex;align-items:center;gap:4px;margin-inline-end:8px;flex-shrink:0;order:1}:has(>[data-slot="conversation.input.right"] .ap-controls)>button:last-child{order:2}.ap-group{display:flex;align-items:center;gap:2px}.ap-group>button{padding-inline:5px}.ap-recording{color:var(--dsw-alias-state-error-primary)}.ap-recording-owner{max-width:190px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-state-error-primary);font-size:12px}.ap-foreign-recording{gap:2px}.ap-wave{display:inline-flex;align-items:center;justify-content:center;gap:2px;width:40px;height:18px;margin-inline:2px 4px;flex:none;color:currentColor}.ap-wave>span{display:block;width:2px;min-height:3px;border-radius:1px;background:currentColor;transition:height .06s linear}@media(prefers-reduced-motion:reduce){.ap-wave>span{transition:none}}.ap-menu-navigation{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%}
            .ap-status{padding:4px 10px;font-size:12px;color:var(--dsw-alias-link)}.ap-path-link{color:var(--dsw-alias-link);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;cursor:pointer}.ap-path-link:hover{filter:brightness(1.12)}.ap-error{color:var(--dsw-alias-state-error-primary)}
            .ap-tasks{min-width:0;width:calc(100% - 32px);max-width:var(--dsh-composer-card-max-width);margin:0 auto 4px;box-sizing:border-box;flex:none}.ap-tasks [data-trigger-menu]{position:relative;inset:auto;max-height:min(260px,30vh);box-sizing:border-box;width:100%}.ap-tasks [role=option]{height:auto;flex-shrink:0;align-items:flex-start}.ap-tasks [role=option]>span[class*="itemName"]{max-width:none;flex:1;white-space:normal;overflow-wrap:anywhere}.ap-tasks [role=option]>span[class*="itemDescription"]{flex:0 0 auto}.ap-tasks [data-disclosure-row]{min-height:36px;padding-inline:10px}.ap-task-list-heading{flex:none}.ap-task-count{margin-inline-start:auto;font-size:12px;color:var(--dsw-alias-label-tertiary)}
            .ap-actions{display:flex;gap:8px;flex-wrap:wrap}.ap-skill-folders{display:flex;flex-direction:column;gap:10px;margin-bottom:14px}.ap-skill-folders-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.ap-skill-folders-head h3{font-size:14px;font-weight:600}.ap-skill-add{flex-shrink:0;white-space:nowrap}.ap-skill-list{display:flex;flex-direction:column;gap:6px;margin:6px 0 2px;max-height:220px;overflow:auto}.ap-skill-list-head{display:flex;align-items:center;gap:6px}.ap-skill-row{display:flex;flex-direction:column;gap:2px;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;min-width:0}.ap-skill-row>span{font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.ap-skill-row>code{font-size:11px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}.ap-skill-empty,.ap-skill-error{font-size:12px;margin:4px 0;color:var(--dsw-alias-label-tertiary)}.ap-skill-error{color:var(--dsw-alias-state-error-primary)}.ap-skill-actions{display:flex;gap:8px;flex-wrap:wrap}.ap-field{display:flex;flex-direction:column;gap:6px;min-width:0}.ap-field>span,.ap-field input{width:100%;box-sizing:border-box}.ap-field textarea{width:100%;min-height:100px;resize:vertical;box-sizing:border-box}.ap-recordings{display:flex;flex-direction:column;gap:16px;max-height:50vh;overflow:auto}.ap-preview-toolbar{display:flex;gap:4px;flex-wrap:wrap;padding:6px;border-bottom:1px solid var(--dsw-alias-border-l1)}.ap-preview-toolbar [aria-pressed=true]{background:var(--dsw-alias-interactive-bg-hover)}.ap-activity-row{width:100%;height:auto!important;justify-content:flex-start!important;text-align:left}.ap-activity-copy{display:flex;flex-direction:column;min-width:0}.ap-activity-copy>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ap-activity{font-size:12px;color:var(--dsw-alias-label-tertiary)}.ap-native-modal{pointer-events:auto}.ap-native-modal [role=dialog]{max-height:85vh;overflow:auto}.ap-header-button{flex-shrink:0}@media(max-width:600px){.ap-header-actions{display:none}.ap-controls{margin-inline-end:2px;gap:2px}}
          `;document.head.appendChild(css);
          function Dialog({children,onClose,title='Harness Pro',footer}){return h(primitives.Modal,{open:true,onClose,title,closeLabel:'Close',footer,className:'ap-native-modal'},children);}
          function Choice({label,value,items,onChange}){const [open,setOpen]=react.useState(false);return h(primitives.Menu,{open,portal:true,side:'bottom',align:'end',autoFocus:true,selectedId:value,items,onSelect:id=>{onChange(id);setOpen(false);},onClose:()=>setOpen(false),anchor:btn(label,()=>setOpen(!open),h(react.Fragment,null,items.find(i=>i.id===value)?.label||value,h(primitives.IconChevronDownOutline14)),{'aria-expanded':open,'aria-haspopup':'menu'})});}
          const textArea=props=>{const el=primitives.Input(props);return react.cloneElement(el,{style:{height:'auto',alignItems:'stretch'}},react.Children.map(el.props.children,c=>c?.type==='input'?h('textarea',{...c.props,rows:5}):c));};
          const field=(label,value,onChange,options={})=>h('label',{className:'ap-field'},label,h(options.multiline?textArea:primitives.Input,{'aria-label':label,value,onChange:e=>onChange(e.target.value),placeholder:options.placeholder,...options.multiline?{}:{type:'text'}}));
          function openSettings(){
            const nav=()=>[...document.querySelectorAll('[role=dialog] nav button')].find(b=>b.textContent.trim()==='Harness Pro');
            const open=nav();
            if(open){open.click();return;}
            const trigger=document.querySelector('button[aria-label="Settings"][aria-haspopup="dialog"]');trigger?.click();
            let attempts=0;const timer=setInterval(()=>{const item=nav();if(item){item.click();clearInterval(timer);}else if(++attempts>30)clearInterval(timer);},30);
          }
          // Adapt native slot components; never copy their CSS or substitute lookalikes.
          const nativeSection=id=>ctx.slots.entries('settings.section').find(e=>e.options.id===id)?.component;
          const baseModelsSection=ctx.slots.entries('settings.section').find(e=>e.options.id==='models')?.component;
          function mapNative(node,visit){
            if(!react.isValidElement(node))return node;
            const children=react.Children.map(node.props.children,child=>mapNative(child,visit));
            return visit(react.cloneElement(node,{},children));
          }
          function nativeFields(){
            const entry=ctx.slots.entries('settings.plugin.item').find(e=>e.options.key==='web-search-deepseek');
            if(!entry)throw Error('Harness native plugin settings components are unavailable.');
            const sample=entry.component({t:k=>k,useWebSearchCard:select=>select({available:true,writable:true,baseURL:{text:''},maxUses:{text:''},apiKey:{text:''}})});
            return {Card:sample.type,Field:react.Children.toArray(sample.props.children)[1].type};
          }
          function NativeField({label,children,value,onChange,hint=''}){
            const {Field}=nativeFields(),id=react.useId();
            const tree=Field({id,label,hint,text:value||'',onEdit:onChange});
            return children?mapNative(tree,node=>node.type==='input'?h('div',{id},children):node):tree;
          }
          const settingsCopy={save:'Save',saving:'Saving…',discard:'Discard',unsaved:'Unsaved',expand:'Show settings',collapse:'Hide settings',readOnly:'Settings are read-only',saveFailed:'Could not save. Check the values and try again.'};
          function openCards(root,opened){if(!root)return;for(const button of root.querySelectorAll('button[aria-expanded="false"]')){const key=button.getAttribute('aria-label')||button.textContent;if(opened.current.has(key))continue;opened.current.add(key);button.click();}}
          function useConfig(){
            const [config,setConfig]=react.useState(null),[saved,setSaved]=react.useState(null),[busy,setBusy]=react.useState(false),[notice,setNotice]=react.useState('');
            react.useEffect(()=>{api({action:'settings'}).then(v=>{setConfig(v);setSaved(v);}).catch(e=>setNotice(e.message));},[]);
            const save=async keys=>{if(!config)return;setBusy(true);try{const change=Object.fromEntries(keys.map(k=>[k,config[k]]));const v=await api({action:'settings',change});setConfig(v);setSaved(v);setNotice('Configuration saved');}catch(e){setNotice(e.message);}finally{setBusy(false);}};
            return {config,setConfig,saved,setSaved,busy,notice,setNotice,save};
          }
          function GeneralSettings(){
            useTick();const prefs=settings(),{Card}=nativeFields(),root=react.useRef(null),opened=react.useRef(new Set());
            react.useEffect(()=>{openCards(root.current,opened);},[]);
            const state={available:true,writable:true,dirty:false,saving:false,failed:false};
            return h('ul',{ref:root,style:{listStyle:'none',padding:0,margin:0,display:'grid',gap:12}},
              h(Card,{t:k=>({title:'General',description:'Dictation delivery and spoken send behavior',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state},
                h(NativeField,{label:'After recording',hint:'Applied to new recordings.'},h(Choice,{label:'After recording',value:prefs.send?'send':'draft',items:[{id:'draft',label:'Keep as draft'},{id:'send',label:'Send or queue'}],onChange:v=>setSettings({send:v==='send'})})),
                h(NativeField,{label:'Say “go” to send',hint:'Stops and sends when the trailing word is “go”.'},h(primitives.Switch,{label:'Say “go” to send',checked:prefs.voiceSend!==false,onChange:value=>setSettings({voiceSend:value})}))));
          }
          function RuntimeRow({label,row,path}){return h(NativeField,{label},h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,flexWrap:'wrap'}},h(primitives.Tag,{tone:row?.exists?'success':'danger'},row?.exists?'Available':'Missing'),h('code',{style:{overflowWrap:'anywhere'}},path||row?.path||row?.directory||'')));}
          function RecordingSettings(){
            useTick();const {Card}=nativeFields(),{config,setConfig,saved,busy,notice,setNotice,save}=useConfig();
            const [runtime,setRuntime]=react.useState(null),[runtimeNotice,setRuntimeNotice]=react.useState(''),[refresh,setRefresh]=react.useState(0),root=react.useRef(null),opened=react.useRef(new Set());
            react.useEffect(()=>{openCards(root.current,opened);},[config]);
            react.useEffect(()=>{let live=true;api({action:'runtime-status'}).then(v=>{if(live)setRuntime(v);}).catch(e=>{if(live)setRuntimeNotice(e.message);});return()=>{live=false;};},[refresh]);
            const install=async()=>{setRuntimeNotice('Starting runtime check…');try{await api({action:'runtime-install'});setRuntimeNotice('Runtime check started. Refresh when it finishes.');setTimeout(()=>setRefresh(v=>v+1),2500);}catch(e){setRuntimeNotice(e.message);}};
            const state={available:true,writable:true,dirty:config&&JSON.stringify(config)!==JSON.stringify(saved),saving:busy,failed:false};
            return h('ul',{ref:root,style:{listStyle:'none',padding:0,margin:0,display:'grid',gap:12}},
              h(Card,{t:k=>({title:'Speech runtime',description:'Installed integration, Python, FFmpeg and Whisper model',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state:{available:true,writable:true,dirty:false,saving:false,failed:false}},
                runtime&&h(RuntimeRow,{label:'Harness Pro plugin',row:{exists:true,path:runtime.package.version+' · '+runtime.package.path}}),
                runtime?.microphone&&h(RuntimeRow,{label:'Microphone integration',row:{exists:true,path:runtime.microphone.version+' · '+runtime.microphone.path}}),
                runtime&&h(RuntimeRow,{label:'Python executable',row:runtime.python}),
                runtime&&h(RuntimeRow,{label:'Whisper model',row:runtime.model}),
                runtime&&h(RuntimeRow,{label:'FFmpeg executable',row:runtime.ffmpeg}),
                !runtime&&h('p',{role:'status'},'Checking runtime…'),
                runtimeNotice&&h('p',{role:'status'},runtimeNotice),
                h('div',{className:'ap-actions'},btn('Refresh runtime',()=>setRefresh(v=>v+1),'Refresh runtime'),btn('Install / repair runtime',install,h(react.Fragment,null,h(primitives.IconDownloadOutline16),'Install / repair runtime')))),
              config&&h(Card,{t:k=>({title:'Recording and transcription',description:'Where dictation is saved and which runtime it uses',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state,onSave:()=>save(['python','modelPath','ffmpeg','recordingsDirectory']),onDiscard:()=>{setConfig(saved);}},
                h(NativeField,{label:'Recordings directory',hint:'Shared across projects. Default: <repo>/data/recordings.',value:config.recordingsDirectory,onChange:v=>setConfig({...config,recordingsDirectory:v})}),
                h(NativeField,{label:'Python executable',value:config.python,onChange:v=>setConfig({...config,python:v})}),
                h(NativeField,{label:'Whisper model directory',value:config.modelPath,onChange:v=>setConfig({...config,modelPath:v})}),
                h(NativeField,{label:'FFmpeg executable',value:config.ffmpeg,onChange:v=>setConfig({...config,ffmpeg:v})}),
                btn('Saved recordings',()=>showSaved(currentSession(ctx).id))),
              notice&&h('p',{role:'status'},notice));
          }
          function CleanupSettings(){
            useTick();const prefs=settings(),{Card}=nativeFields(),{config,setConfig,saved,busy,notice,setNotice,save}=useConfig(),root=react.useRef(null),opened=react.useRef(new Set());
            react.useEffect(()=>{openCards(root.current,opened);},[config]);
            const state={available:true,writable:true,dirty:config&&JSON.stringify(config)!==JSON.stringify(saved),saving:busy,failed:false};
            return h('ul',{ref:root,style:{listStyle:'none',padding:0,margin:0,display:'grid',gap:12}},
              h(Card,{t:k=>({title:'Cleanup',description:'Automatic dictation cleanup and CLI provider',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state:{available:true,writable:true,dirty:false,saving:false,failed:false}},
                h(NativeField,{label:'Automatic cleanup',hint:'Runs the selected prompt after transcription.'},h(primitives.Switch,{label:'Automatic cleanup',checked:prefs.cleanup!==false,onChange:value=>setSettings({cleanup:value})}))),
              config&&h(Card,{t:k=>({title:'Cleanup model',description:'The signed-in CLI used to clean transcripts',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state,onSave:()=>save(['cleanupProvider','cleanupModel']),onDiscard:()=>setConfig(saved)},
                h(NativeField,{label:'Cleanup provider'},h(Choice,{label:'Cleanup provider',value:config.cleanupProvider,items:[{id:'codex-cli',label:'Codex CLI'},{id:'grok-cli',label:'Grok CLI'}],onChange:v=>setConfig({...config,cleanupProvider:v,cleanupModel:v==='grok-cli'?'grok-4.7':'gpt-5.6-luna'})})),
                h(NativeField,{label:'Cleanup model',value:config.cleanupModel,onChange:v=>setConfig({...config,cleanupModel:v})})),
              h('div',{className:'ap-settings-section'},h(CleanupPrompts,{})),
              notice&&h('p',{role:'status'},notice));
          }
          function SessionsSettings(){
            useTick();const prefs=settings(),{Card}=nativeFields(),{config,setConfig,saved,busy,notice,setNotice,save}=useConfig(),root=react.useRef(null),opened=react.useRef(new Set());
            react.useEffect(()=>{openCards(root.current,opened);},[config]);
            const state={available:true,writable:true,dirty:config&&JSON.stringify(config)!==JSON.stringify(saved),saving:busy,failed:false};
            return h('ul',{ref:root,style:{listStyle:'none',padding:0,margin:0,display:'grid',gap:12}},
              h(Card,{t:k=>({title:'Sessions',description:'Exports and sidebar session grouping',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state:{available:true,writable:true,dirty:false,saving:false,failed:false}},
                h(NativeField,{label:'Auto-save sessions',hint:'Writes a session bundle after each sent message and finished turn. Off by default.'},h(primitives.Switch,{label:'Auto-save sessions',checked:prefs.autoSaveSessions===true,onChange:value=>setSettings({autoSaveSessions:value})})),
                h(NativeField,{label:'Group sessions by activity',hint:'Show Working and Recent groups in the session sidebar.'},h(primitives.Switch,{label:'Group sessions by activity',checked:prefs.activity===true,onChange:value=>setSettings({activity:value})}))),
              config&&h(Card,{t:k=>({title:'Session exports',description:'Auto-save bundles and manual chat/response exports',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state,onSave:()=>save(['exportDirectory']),onDiscard:()=>setConfig(saved)},
                h(NativeField,{label:'Session export base folder',hint:'Each project is written below this folder as data/sessions/<project-slug>. Default: <repo>/data/sessions.',value:config.exportDirectory,onChange:v=>setConfig({...config,exportDirectory:v})})),
              notice&&h('p',{role:'status'},notice));
          }
          const presetText={nav:'Cleanup prompts',sectionIntro:'Select a prompt for dictation and selected-text cleanup. View or edit its instructions.',builtInGroup:'Prompts',customGroup:'Custom',builtIn:'Prompt',userTrust:'Custom',inUse:'In use',setDefault:'Use prompt',view:'View',duplicate:'Edit',close:'Close',composition:'Prompt instructions',noDescription:'',duplicateUnavailable:'Unavailable',error:'Unable to load',retry:'Retry'};
          const noop=()=>{};
          // The actual AgentPresetSection renders cards, descriptions, View modal and editor frame.
          // Only the action/data bindings and editable content are adapted here.
          function EditablePresets({rows,title,intro,selected,onSelect,onSave,onCreate,readOnly=false,onLoad,onToggle,toggling}){
            const [view,setView]=react.useState(null),[editing,setEditing]=react.useState(false),[draft,setDraft]=react.useState(''),[saving,setSaving]=react.useState(false),[failure,setFailure]=react.useState(null);
            const Native=nativeSection('agent-presets');if(!Native)throw Error('Harness native preset component is unavailable.');
            const open=async(id,edit)=>{const row=rows.find(r=>r.id===id);setFailure(null);setView({id,title:row.name,content:onLoad?'Loading…':row.content});setDraft(row.content||'');setEditing(edit);if(onLoad){try{const loaded=await onLoad(id);setView(current=>current?.id===id?{...current,content:(loaded.path||loaded.resourceBase?.path||'')+'\n\n'+loaded.content}:current);}catch(e){setView(current=>current?.id===id?{...current,content:'Unable to load skill: '+e.message}:current);}}};
            const close=()=>{if(!saving)setView(null);};
            const state={status:'ready',rows:rows.map(r=>({...r,trust:'system',isDefault:r.id===selected})),authorable:true,hasDocument:false,copy:null,view,pendingDelete:null,error:failure,revealedPaths:{}};
            const tree=Native({useAgentPresetSection:select=>select(state),t:k=>({ ...presetText,nav:title,sectionIntro:intro||presetText.sectionIntro,builtIn:readOnly?'Skill':presetText.builtIn,builtInGroup:readOnly?'Available skills':presetText.builtInGroup,composition:readOnly?'Skill instructions':title==='Instructions'?'Markdown instructions':'Prompt instructions',setDefault:readOnly||title==='Instructions'?'View':'Use prompt'}[k]||k),load:noop,view:id=>open(id,false),closeView:close,makeDefault:onSelect||(id=>open(id,false)),beginCopy:id=>open(id,true),cancelCopy:noop,confirmDelete:noop});
            const save=async()=>{setSaving(true);setFailure(null);try{await onSave(view.id,draft);setView(null);}catch(e){setFailure(e.message);}finally{setSaving(false);}};
            const adapted=mapNative(tree,node=>{
              if(readOnly&&node.type==='button'&&node.props['aria-label']?.startsWith('Edit:')){
                const row=rows.find(r=>'Edit: '+r.name===node.props['aria-label']);
                return onToggle&&row?h(primitives.Switch,{label:'Enable '+row.name,checked:row.enabled===true,disabled:!!toggling,onChange:enabled=>onToggle(row.id,enabled)}):null;
              }
              if(node.type==='button'&&node.props['aria-label']?.startsWith('Edit:'))return react.cloneElement(node,{'data-tip':'Edit'},h(primitives.IconEditOutline16));
              if(node.type===primitives.Modal&&node.props.description&&(node.props.title||'').startsWith('View ·')){
                const viewer=react.Children.toArray(node.props.children)[0];const content=editing?h('textarea',{className:viewer?.props.className,value:draft,onChange:e=>setDraft(e.target.value),autoFocus:true,'aria-label':title==='Instructions'?'Markdown instructions':'Prompt instructions',spellCheck:false,style:{width:'100%',boxSizing:'border-box',resize:'vertical',minHeight:320,fontFamily:'inherit'}}):node.props.children;
                return react.cloneElement(node,{title:(editing?'Edit':'View')+' · '+(view?.title||''),onClose:close,footer:h(react.Fragment,null,btn('Close',close,null,{variant:'outline',disabled:saving}),editing?btn(saving?'Saving…':'Save',save,null,{disabled:saving||!draft.trim()}):!readOnly&&btn('Edit',()=>setEditing(true),h(react.Fragment,null,h(primitives.IconEditOutline16),'Edit')))},content,failure&&h('p',{role:'alert'},failure));
              }
              return node;
            });
            return h(react.Fragment,null,adapted,onCreate&&btn('New instructions',onCreate,h(react.Fragment,null,h(primitives.IconPlusOutline16),'New instructions')));
          }
          function CleanupPrompts(){
            useTick();const prefs=settings(),[rows,setRows]=react.useState([]),[failure,setFailure]=react.useState('');
            react.useEffect(()=>{api({action:'prompts'}).then(setRows).catch(e=>setFailure(e.message));},[]);
            const all=rows.some(r=>r.text===prefs.prompt)||!prefs.prompt?rows:[...rows,{name:'custom',text:prefs.prompt}];
            return h(react.Fragment,null,failure&&h('p',{role:'alert'},failure),h(EditablePresets,{title:'Cleanup prompts',rows:all.map(r=>({id:r.name,name:r.name,content:r.text,description:r.text.replace(/^#+\s*/gm,'').slice(0,400)})),selected:all.find(r=>r.text===prefs.prompt)?.name,onSelect:id=>setSettings({prompt:all.find(r=>r.name===id).text,cleanup:true}),onSave:async(name,text)=>{const updated=await api({action:'prompts',change:{name,text}});if(all.find(r=>r.name===name)?.text===prefs.prompt)setSettings({prompt:text});setRows(updated);notify();}}));
          }
          function Instructions(){
            const id=currentSession(ctx).id,[rows,setRows]=react.useState([]),[creating,setCreating]=react.useState(false),[name,setName]=react.useState(''),[scope,setScope]=react.useState('user'),[notice,setNotice]=react.useState('');
            react.useEffect(()=>{api({action:'customizations',sessionId:id}).then(setRows).catch(e=>setNotice(e.message));},[id]);
            const save=async(row,content)=>{const updated=await api({action:'customizations',sessionId:id,change:{action:'save',kind:'instructions',scope:row.scope,name:row.name,content}});setRows(updated);};
            return h(react.Fragment,null,h(EditablePresets,{title:'Instructions',intro:'Existing personal and workspace instructions remain active. Custom agents are managed by native Agent presets.',rows:rows.filter(r=>r.kind==='instructions').map(r=>({id:r.path,name:r.name,content:r.content,description:r.scope+' · '+r.content.slice(0,250)})),onSave:async(path,content)=>save(rows.find(r=>r.path===path),content),onCreate:()=>{setName('');setNotice('');setCreating(true);}}),notice&&h('p',{role:'alert'},notice),creating&&h(Dialog,{title:'New instructions',onClose:()=>setCreating(false),footer:btn('Create',async()=>{try{await save({name,scope},'# '+name+'\n\nAdd your instructions here.\n');setCreating(false);}catch(e){setNotice(e.message);}},null,{disabled:!name.trim()})},h(NativeField,{label:'Name',value:name,onChange:setName}),h(NativeField,{label:'Location'},h(Choice,{label:'Instruction location',value:scope,items:[{id:'user',label:'User · all projects'},{id:'workspace',label:'Workspace'}],onChange:setScope})),notice&&h('p',{role:'alert'},notice)));
          }
          function SkillRowDetails({folder}){
            if(!folder)return null;
            if(folder.error&&!folder.inherited)return h('p',{className:'ap-skill-error',role:'alert'},folder.error);
            if(!folder.skills?.length)return h('p',{className:'ap-skill-empty'},folder.inherited?'No skills found in this built-in folder.':'No skills found in this folder.');
            return h('div',{className:'ap-skill-list'},h('div',{className:'ap-skill-list-head'},h(primitives.Tag,{tone:'neutral'},String(folder.skills.length)+' skill'+(folder.skills.length===1?'':'s')),folder.inherited&&h(primitives.Tag,{tone:'neutral'},'Built-in')),folder.skills.map(skill=>h('div',{className:'ap-skill-row',key:skill.path},h('strong',null,skill.name),h('span',null,skill.description||''),h('code',null,skill.path))));
          }
          function SkillPathEditor({folder,onClose,onSaved}){
            const {Card}=nativeFields();const [path,setPath]=react.useState(folder?.path||''),[notice,setNotice]=react.useState(''),[busy,setBusy]=react.useState(false),root=react.useRef(null),opened=react.useRef(new Set());
            react.useEffect(()=>{openCards(root.current,opened);},[]);
            const state={available:true,writable:true,dirty:path!==(folder?.path||''),saving:busy,failed:false};
            const save=async()=>{setBusy(true);setNotice('');try{await onSaved(path);onClose(true);}catch(e){setNotice(e.message);}finally{setBusy(false);}};
            return h('div',{ref:root,style:{display:'contents'}},h(Card,{t:k=>({title:'Skill folder',description:'Absolute folder containing skills',...settingsCopy}[k]||k),titleKey:'title',descriptionKey:'description',state,onSave:save,onDiscard:()=>onClose(false)},
              h(NativeField,{label:'Folder path',hint:'The folder is scanned one level deep. A folder containing SKILL.md is treated as one skill.',value:path,onChange:setPath}),
              notice&&h('p',{role:'alert'},notice)));
          }
          function SkillFolderDialog({folder,onClose,onSaved}){
            const [path,setPath]=react.useState(folder?.path||''),[notice,setNotice]=react.useState(''),[busy,setBusy]=react.useState(false);
            const save=async()=>{setBusy(true);setNotice('');try{await onSaved(path);onClose();}catch(e){setNotice(e.message);}finally{setBusy(false);}};
            return h(Dialog,{title:'Edit skill folder',onClose,footer:h(react.Fragment,null,btn('Cancel',onClose,null,{variant:'outline',disabled:busy}),btn(busy?'Saving…':'Save',save,null,{disabled:busy||!path.trim()}))},
              h(NativeField,{label:'Folder path',hint:'Absolute path. The folder is scanned one level deep; a folder containing SKILL.md is one skill.',value:path,onChange:setPath}),
              notice&&h('p',{role:'alert'},notice));
          }
          function SkillFoldersNative({folders,refresh,savePaths,onNotice}){
            const [editor,setEditor]=react.useState(null);
            const Native=baseModelsSection;
            if(!Native)return h('p',{role:'alert'},'The native Models settings component is unavailable; skill folder editing needs it.');
            const snapshot={status:'ready',writable:true,rows:folders.map(folder=>({entry:{provider:folder.provider,displayName:folder.path,settingsNs:folder.ns,settingsPath:[],active:true},configured:true,removable:!folder.inherited,credential:{configured:false}})),namespaces:new Map(folders.map(folder=>[folder.ns,{ns:'harness-pro-skill-path',revision:1,schema:{},user:{},value:{}}])),error:null};
            const useSnapshot=select=>select(snapshot);
            const t=key=>({editProvider:'Edit {provider}',removeProvider:'Delete {provider}',remove:'Delete',edit:'Edit',title:'Skill folders',intro:'Folders that add skills to every project.',add:'Add path',readOnly:'Skill folders are read-only.',savedProvider:'Saved {provider}.',models:'Skill folders',modelsEmpty:'No skill folders',loadFailed:'Could not load skill folders',retry:'Retry',deleteTitle:'Delete {provider}',deleteDescription:'Remove this skill folder?',deleteConfirm:'Delete',cancel:'Cancel'}[key]||key);
            const renderSlot=(name,props,options)=>{
              if(name!=='settings.models.provider-card')return null;
              const folder=folders.find(item=>item.ns===options?.entryKey);
              return h(SkillRowDetails,{folder});
            };
            const tree=Native({controller:{load:async()=>{refresh();}},useSnapshot,operations:{},schema:{},t,renderSlot});
            const rendered=tree&&tree.type?tree.type(tree.props):null;
            const adapted=mapNative(rendered,node=>{
              if(node.type==='h2'||node.type==='p'&&String(node.props.className||'').includes('intro'))return null;
              if(node.type==='div'&&String(node.props.className||'').includes('addBlock'))return null;
              if(node.type==='button'&&String(node.props['aria-label']||'').startsWith('Edit ')){
                const label=String(node.props['aria-label']||'');const folder=folders.find(item=>label==='Edit '+item.path||label.startsWith('Edit '+item.path+' ('));
                if(folder?.inherited)return h(primitives.Tag,{tone:'neutral'},'Built-in');
                if(folder)return react.cloneElement(node,{onClick:event=>{event.preventDefault();event.stopPropagation();setEditor(folder);}});
              }
              if(node.type==='button'&&String(node.props['aria-label']||'').startsWith('Delete ')){
                const label=String(node.props['aria-label']||'');const folder=folders.find(item=>label==='Delete '+item.path||label.startsWith('Delete '+item.path+' (') );
                if(folder)return react.cloneElement(node,{onClick:event=>{event.preventDefault();event.stopPropagation();void savePaths(folders.filter(item=>item.provider!==folder.provider&&!item.inherited).map(item=>item.path)).catch(e=>onNotice(e.message));}});
              }
              if(node.props&&node.props.provider&&node.props.namespace&&node.props.onClose&&node.props.operations){
                const folder=folders.find(item=>item.provider===node.props.provider);
                if(folder&&!folder.inherited)return h(SkillPathEditor,{folder,onClose:node.props.onClose,onSaved:path=>savePaths(folders.filter(item=>!item.inherited).map(item=>item.provider===folder.provider?path:item.path))});
                return null;
              }
              return node;
            });
            return h(react.Fragment,null,adapted,editor&&h(SkillFolderDialog,{folder:editor,onClose:()=>setEditor(null),onSaved:path=>savePaths(folders.filter(item=>!item.inherited).map(item=>item.provider===editor.provider?path:item.path))}));
          }
          function SkillFolders({sessionId,onChanged}){
            const [report,setReport]=react.useState(null),[notice,setNotice]=react.useState(''),[adding,setAdding]=react.useState(false),[addPath,setAddPath]=react.useState(''),[version,setVersion]=react.useState(0);
            react.useEffect(()=>{let live=true;api({action:'skill-paths',sessionId}).then(value=>{if(live){setReport(value);setNotice('');}}).catch(e=>{if(live)setNotice(e.message);});return()=>{live=false;};},[sessionId,version]);
            const refresh=()=>setVersion(value=>value+1);
            const savePaths=async paths=>{await api({action:'settings',change:{skillDirectories:paths}});refresh();onChanged?.();};
            const inherited=(report?.inherited||[]).map((row,index)=>({...row,provider:'inherited-'+index,ns:'harness-pro-skill-inherited-'+index,inherited:true}));
            const custom=(report?.custom||[]).map((row,index)=>({...row,provider:'custom-'+index,ns:'harness-pro-skill-custom-'+index,inherited:false}));
            const folders=[...inherited,...custom];
            if(!report)return h('div',null,notice&&h('p',{role:'alert'},notice),h('p',{role:'status'},'Loading skill folders…'));
            const add=async()=>{const path=addPath.trim();if(!path)return;try{await savePaths([...custom.map(item=>item.path),path]);setAdding(false);setAddPath('');}catch(e){setNotice(e.message);}};
            return h('div',{className:'ap-skill-folders'},h('div',{className:'ap-skill-folders-head'},h('div',null,h('h3',{style:{margin:0}},'Skill folders'),h('p',{style:{margin:'4px 0 0',color:'var(--dsw-alias-label-tertiary)'}},'Built-in roots and additional folders are scanned for SKILL.md files. Custom paths are user-wide.')),btn('Add path',()=>{setAddPath('');setAdding(true);},h(react.Fragment,null,h(primitives.IconPlusOutline16),'Add path'),{className:'ap-skill-add'})),notice&&h('p',{role:'alert'},notice),h(SkillFoldersNative,{folders,refresh,savePaths,onNotice:setNotice}),h('div',{className:'ap-skill-actions'},btn('Refresh folders',refresh,'Refresh folders')),adding&&h(Dialog,{title:'Add skill folder',onClose:()=>setAdding(false),footer:h(react.Fragment,null,btn('Cancel',()=>setAdding(false),null,{variant:'outline'}),btn('Add path',add,null,{disabled:!addPath.trim()}))},h(NativeField,{label:'Folder path',hint:'Absolute path. It is scanned one level deep.',value:addPath,onChange:setAddPath})));
          }
          function Skills(){
            const sessionId=currentSession(ctx).id,[catalog,setCatalog]=react.useState(null),[query,setQuery]=react.useState(''),[notice,setNotice]=react.useState(''),[refresh,setRefresh]=react.useState(0),[toggling,setToggling]=react.useState(null);
            const toggle=async(name,enabled)=>{setToggling(name);setNotice('');try{setCatalog(await api({action:'skill-enabled',sessionId,name,enabled}));}catch(e){setNotice(e.message);}finally{setToggling(null);}};
            react.useEffect(()=>{let live=true;setCatalog(null);setNotice('');api({action:'skills',sessionId}).then(value=>{if(live)setCatalog(value);}).catch(e=>{if(live)setNotice(e.message);});return()=>{live=false;};},[sessionId,refresh]);
            const rows=(catalog?.skills||[]).filter(row=>(row.name+' '+row.description+' '+(row.resourceBase?.path||'')).toLowerCase().includes(query.toLowerCase()));
            return h(react.Fragment,null,
              h(SkillFolders,{sessionId,onChanged:()=>setRefresh(v=>v+1)}),
              h(NativeField,{label:'Search skills',value:query,onChange:setQuery,hint:'Search by name, description or location.'}),
              notice&&h('p',{role:'alert'},notice),
              !catalog&&!notice&&h('p',{role:'status'},'Loading skills…'),
              catalog&&!catalog.complete&&h('p',{role:'status'},'Skill discovery is incomplete. Refresh to try again.'),
              catalog&&h(EditablePresets,{title:'Skills',intro:catalog.skills.filter(r=>r.enabled).length+' enabled · '+rows.length+' of '+catalog.skills.length+' skills. All disabled by default. Changes apply to this project across sessions.',readOnly:true,onToggle:toggle,toggling,rows:rows.map(row=>({id:row.name,name:row.name,description:row.description,enabled:row.enabled})),onLoad:name=>api({action:'skills',sessionId,name})}),
              catalog&&rows.length===0&&h('p',{role:'status'},query?'No skills match your search.':'No skills found for this workspace or user.'),
              btn('Refresh skills',()=>setRefresh(v=>v+1),'Refresh skills'),
              btn('Download checklist integration kit',()=>download('kit'),h(react.Fragment,null,h(primitives.IconDownloadOutline16),'Download checklist integration kit')));
          }
          // Adapt the native Models row renderer and retain its real API controllers,
          // editors, child slots and styles. CLI rows have no API settings actions.
          const cliIds=new Set(['codex-cli','grok-cli','openai-codex','xai']);
          function CliModelsLoaded({native:Native,injected,renderSlot}){
            const [connections,setConnections]=react.useState([]),[notice,setNotice]=react.useState(''),[detail,setDetail]=react.useState(null),[refresh,setRefresh]=react.useState(0);
            react.useEffect(()=>{let live=true;api({action:'cli-connections'}).then(value=>{if(live){setConnections(value);setNotice('');}}).catch(e=>{if(live)setNotice(e.message);});return()=>{live=false;};},[refresh]);
            const useSnapshot=select=>injected.useSnapshot(state=>{
              const namespaces=new Map(state.namespaces);namespaces.set('harness-pro-cli',{});
              const rows=[...connections.map(row=>({entry:{provider:row.id,displayName:row.name+' · '+row.login,settingsNs:'harness-pro-cli',settingsPath:[],active:true},configured:true,removable:false})),...state.rows.filter(row=>!cliIds.has(row.entry.provider))];
              return select({...state,namespaces,rows});
            });
            const tree=Native({injected:{...injected,useSnapshot,t:key=>key==='intro'?'Codex and Grok use your existing CLI logins. Other providers use their own API settings.':injected.t(key)},renderSlot});
            const adapted=mapNative(tree,node=>{
              const connection=node.type==='li'&&connections.find(row=>String(node.key).endsWith(row.id));
              if(!connection)return node;
              return mapNative(node,child=>{
                if(child.type==='button')return react.cloneElement(child,{'aria-label':'Connection details: '+connection.name,onClick:()=>setDetail(connection.id)},'Details');
                if(child.type==='span'&&child.props.className?.includes('rowIdentity'))return react.cloneElement(child,{},child.props.children,h(primitives.Tag,null,connection.available?'CLI available':'CLI not found'));
                return child;
              });
            });
            const connection=connections.find(row=>row.id===detail);
            return h(react.Fragment,null,adapted,notice&&h('p',{role:'alert'},notice),connections.length===0&&!notice&&h('p',{role:'status'},'Checking CLI connections…'),notice&&btn('Retry CLI discovery',()=>setRefresh(v=>v+1),'Retry'),connection&&h(Dialog,{title:connection.name,onClose:()=>setDetail(null),footer:btn('Refresh connection',()=>setRefresh(v=>v+1),'Refresh')},
              h(NativeField,{label:'Connection'},h('span',null,connection.login+' through the installed CLI')),
              h(NativeField,{label:'Executable'},h('code',null,connection.executable||'Not found')),
              h(NativeField,{label:'Authentication'},h('span',null,'Uses the CLI’s existing login. No API key is required here. Login validity is checked by the CLI when you send a message.')),
              h(NativeField,{label:'Sign in from Terminal'},h('code',null,connection.command)),
              !connection.available&&h('p',{role:'alert'},'Install '+connection.name+' and sign in, then refresh this connection.')));
          }
          const modelsEntry=ctx.slots.entries('settings.section').find(entry=>entry.options.id==='models');
          if(!modelsEntry)throw Error('Harness native Models settings component is unavailable.');
          const originalModels=modelsEntry.component;
          modelsEntry.component=function AgentsProModels(props){const tree=originalModels(props);return tree?h(CliModelsLoaded,{...tree.props,native:tree.type}):tree;};
          ctx.effect(()=>()=>{modelsEntry.component=originalModels;},'harness-pro native Models adapter');
          const settingsTabs=[{id:'general',label:'General'},{id:'recording',label:'Recording'},{id:'cleanup',label:'Cleanup'},{id:'sessions',label:'Sessions'},{id:'agents',label:'Agents'},{id:'instructions',label:'Instructions'},{id:'skills',label:'Skills'}];
          function NativeAgents({close}){
            const entry=ctx.slots.entries('settings.section').find(e=>e.options.id==='agent-presets');
            if(!entry)throw Error('Harness native agent presets are unavailable.');
            const injected=react.useMemo(()=>entry.inject(),[entry]);
            const store=injected.hooks.agentPresetSection;
            const snapshot=react.useSyncExternalStore(store.subscribe,store.getSnapshot);
            return h(entry.component,{...injected,close,t:ctx.locale.bind('settings.agentPreset'),useAgentPresetSection:select=>select(snapshot)});
          }
          function Settings({close}){
            const Native=nativeSection('plugins');if(!Native)throw Error('Harness native Settings tabs are unavailable.');
            return h(Native,{t:k=>({title:'Harness Pro',intro:'Voice, cleanup and skill integration. Agents use Harness’s native presets.',tabs:'Harness Pro settings'}[k]||k),useTabs:select=>select(settingsTabs),renderSlot:(_name,_props,{only})=>only==='general'?h(GeneralSettings):only==='recording'?h(RecordingSettings):only==='cleanup'?h(CleanupSettings):only==='sessions'?h(SessionsSettings):only==='agents'?h(NativeAgents,{close}):only==='instructions'?h(Instructions):h(Skills)});
          }
          const modalHost=(Component,props={})=>{const host=document.createElement('div');host.className='ap-native-modal';document.body.append(host);const root=reactDom.createRoot(host);const close=()=>{root.unmount();host.remove();};root.render(h(Component,{...props,onClose:close}));return close;};
          function ExportPathLink({info}){
            const onContextMenu=event=>{event.preventDefault();event.stopPropagation();showExportPathMenu(event,info);};
            return h('a',{href:resourceAddress(info.sessionId,info.absolute),className:'ap-path-link',title:info.absolute,onContextMenu},info.display);
          }
          function SavedRecordings({id,onClose}){const [rows,setRows]=react.useState(null),[notice,setNotice]=react.useState('');react.useEffect(()=>{api({action:'recordings',sessionId:id}).then(setRows).catch(e=>setNotice(e.message));},[id]);return h(Dialog,{title:'Saved recordings',onClose},notice&&h('p',{role:'alert'},notice),rows===null?h('p',null,'Loading…'):rows.length===0?h('p',null,'No recordings in this session.'):h('div',{className:'ap-recordings'},rows.map(row=>h('div',{key:row.id},h('strong',null,new Date(row.createdAt).toLocaleString()+' · '+row.status),h('p',null,row.error||row.cleaned||row.raw),h('div',{className:'ap-actions'},btn('Insert recording',()=>{try{insert(id,row.cleaned||row.raw);onClose();}catch(e){setNotice(e.message);} },null,{disabled:!(row.cleaned||row.raw)}),btn('Retry saved dictation',()=>{onClose();processRecording(id,row,capture(id),undefined,false).catch(e=>error(id,e));}))))));}
          const showSaved=id=>modalHost(SavedRecordings,{id});
          function NativeTaskList({NativeList,menu,headers,snapshot,lists,setDetail,setHover,open,setOpen,sessionId,completed,items}){const list=NativeList({menu,headers,onPick:(source,index)=>{const group=snapshot.groups.findIndex(g=>g.source===source);setDetail({...lists[group]?.items[index],listId:lists[group]?.id});},onCrumb:()=>{},onHover:(source,index)=>setHover({source,index}),onDismiss:()=>{},t:key=>key==='suggestions.aria'?'Task progress':key});return react.cloneElement(list,{style:{position:'relative',inset:'auto',maxHeight:'min(260px,30vh)',width:'100%',boxSizing:'border-box'},'data-ap-task-native':true,onKeyDown:e=>{if(e.key!=='Enter'&&e.key!==' ')return;const row=e.target.closest('[role=option]');if(!row)return;const index=[...e.currentTarget.querySelectorAll('[role=option]')].indexOf(row);if(items[index]){e.preventDefault();setDetail(items[index]);}}},h('div',{className:'ap-task-list-heading'},h(primitives.DisclosureRow,{icon:h(primitives.IconChecklistOutline14),title:'Tasks',open,expandable:true,expandOnRowClick:true,keepContentWhenOpen:true,collapsedContent:h('span',{className:'ap-task-count'},completed+' / '+items.length),onToggle:()=>{setOpen(!open);localStorage.setItem('ap.tasks.'+sessionId,open?'closed':'open');}})),open&&list.props.children);}
          function Tasks({sessionId}){
            useTick();const [lists,setLists]=react.useState([]),[open,setOpen]=react.useState(()=>localStorage.getItem('ap.tasks.'+sessionId)!=='closed'),[detail,setDetail]=react.useState(null),[resuming,setResuming]=react.useState(false),[resumeNotice,setResumeNotice]=react.useState(''),[hover,setHover]=react.useState(null);
            react.useEffect(()=>{setLists([]);setDetail(null);setHover(null);setOpen(localStorage.getItem('ap.tasks.'+sessionId)!=='closed');let live=true;const update=()=>api({action:'checklists',sessionId}).then(v=>{if(live)setLists(v.lists);}).catch(e=>error(sessionId,e));update();const timer=setInterval(update,1200);return()=>{live=false;clearInterval(timer);};},[sessionId]);
            const NativeList=ctx.slots.entries('conversation.input.overlay').find(e=>e.options.id==='slash-menu')?.component;
            const items=lists.flatMap(l=>l.items.map(i=>({...i,listId:l.id}))),completed=items.filter(i=>i.status==='completed').length;
            const snapshot=react.useMemo(()=>({open:true,highlight:hover,groups:lists.map(l=>({source:'ap-'+sessionId+'-'+l.id,status:'ready',showGroupTitle:false,items:l.items.map(i=>({name:(i.status==='completed'?'✓ ':i.status==='in_progress'?'◌ ':i.status==='blocked'?'! ':'○ ')+i.text,description:i.status.replace('_',' ')}))}))}),[lists,hover,sessionId]);
            const menu=react.useMemo(()=>({subscribe:()=>()=>{},getSnapshot:()=>snapshot}),[snapshot]),headers=react.useMemo(()=>{const empty=new Map();return{subscribe:()=>()=>{},getSnapshot:()=>empty};},[]);

            const statusText=state(sessionId).status,exportPath=state(sessionId).exportPath;
            const statusAt=exportPath&&statusText?statusText.indexOf(exportPath.display):-1;
            const statusNode=statusText&&h('div',{className:'ap-status'+(state(sessionId).failed?' ap-error':''),role:'status'},statusAt<0?statusText:h(react.Fragment,null,statusText.slice(0,statusAt),h(ExportPathLink,{info:exportPath}),statusText.slice(statusAt+exportPath.display.length)));
            return h('div',{className:'ap-tasks'},items.length>0&&NativeList&&h(NativeTaskList,{NativeList,menu,headers,snapshot,lists,setDetail,setHover,open,setOpen,sessionId,completed,items}),statusNode,detail&&h(Dialog,{title:'Task details',onClose:()=>setDetail(null),footer:btn(resuming?'Queuing…':'Resume pending tasks',async()=>{setResuming(true);setResumeNotice('');try{const request=await api({action:'resume-checklist',sessionId,id:detail.listId});const session=ctx.sessions.binding(sessionId)?.session;if(!session)throw Error('Original session is unavailable');const submission=session.beginSubmission({mode:'queue',text:request.text,attachments:[]});const result=await session.prompt([{type:'text',text:request.text}],'queue',undefined,submission.requestId);if(!result.ok)throw Error(result.error.message);setResumeNotice('Pending tasks sent / queued.');}catch(e){setResumeNotice(e.message);}finally{setResuming(false);}},null,{disabled:resuming||!lists.find(l=>l.id===detail.listId)?.items.some(i=>['pending','blocked'].includes(i.status))})},h('p',null,detail.text),h('p',null,'Status: '+(lists.find(l=>l.id===detail.listId)?.items.find(i=>i.id===detail.id)?.status||detail.status).replace('_',' ')),h('p',null,'Resume pending and blocked tasks in this checklist; completed tasks stay checked.'),resumeNotice&&h('p',{role:'status'},resumeNotice)));
          }
          function Controls({sessionId}){
            useTick();const [menu,setMenu]=react.useState(''),[prompts,setPrompts]=react.useState([]),s=state(sessionId),prefs=settings(),active=recording?.id===sessionId,foreign=recording!==undefined&&recording.id!==sessionId;
            react.useEffect(()=>{api({action:'prompts'}).then(setPrompts).catch(e=>error(sessionId,e));},[menu,prefs.prompt]);
            if(foreign){
              const ownerTitle=sessionTitle(recording.id);
              const stopForeign=send=>{if(!recording)return;recording.send=send;state(sessionId).status=(send?'Stopping and sending to ':'Stopping and saving a draft in ')+ownerTitle+'…';notify();try{recording.media.stop();}catch(e){error(sessionId,e);}};
              return h('div',{className:'ap-controls ap-foreign-recording'},h('span',{className:'ap-recording-owner',role:'status',title:'Recording in '+ownerTitle},'Recording in '+ownerTitle),btn('Stop recording in '+ownerTitle+' and save as draft',()=>stopForeign(false),h(primitives.IconStopFill16),{onMouseDown:e=>e.preventDefault()}),btn('Stop recording in '+ownerTitle+' and send to that chat',()=>stopForeign(true),h(primitives.IconSendOutline16),{onMouseDown:e=>e.preventDefault()}));
            }
            async function clean(){const anchor=capture(sessionId),text=anchor.draft.slice(anchor.start,anchor.end);if(!text){error(sessionId,Error('Select text in the chat input to clean it.'));return;}s.status='Cleaning up…';s.failed=false;s.busy=true;notify();try{const result=await api({action:'cleanup',text,prompt:prefs.prompt});insert(sessionId,result.text,anchor);s.status='Cleaned';s.busy=false;notify();}catch(e){error(sessionId,e);}}
            const navLabel=(label,forward=true)=>h('span',{className:'ap-menu-navigation'},label,h(forward?primitives.IconChevronRightOutline14:primitives.IconChevronLeftOutline14));
            const rootItems=[
              {id:'extension',label:'Extension settings',icon:h(primitives.IconSettingsOutline16)},
              {id:'cleanup',label:navLabel('Cleanup settings')},
              {id:'transcription',label:navLabel('Transcription settings')}
            ];
            const cleanupItems=[{id:'back',label:navLabel('Cleanup settings',false)},{id:'cleanup-separator',type:'separator'},{id:'auto',label:'Automatic cleanup'},{id:'raw',label:'Transcribe only'},{id:'prompts-label',type:'label',text:'Cleanup prompt'},...prompts.map(p=>({id:'prompt:'+p.name,label:p.name}))];
            const transcriptionItems=[{id:'back',label:navLabel('Transcription settings',false)},{id:'transcription-separator',type:'separator'},{id:'draft',label:'Keep as draft'},{id:'send',label:'Clean and send / queue'},{id:'voice-separator',type:'separator'},{id:'go',label:'Say “go” to send'},{id:'saved',label:'Saved recordings',icon:h(primitives.IconClockOutline16)}];
            const items=menu==='cleanup'?cleanupItems:menu==='transcription'?transcriptionItems:rootItems;
            const selectedIds=menu==='cleanup'?[prefs.cleanup===false?'raw':'auto','prompt:'+(prompts.find(p=>p.text===prefs.prompt)?.name||'')]:menu==='transcription'?[prefs.send?'send':'draft',prefs.voiceSend!==false?'go':'']:[];
            const choose=value=>{
              if(menu==='root'&&(value==='cleanup'||value==='transcription')){setMenu(value);return;}
              if(value==='back'){setMenu('root');return;}
              setMenu('');
              if(value==='extension'){openSettings();return;}
              if(value==='auto'||value==='raw'){setSettings({cleanup:value==='auto'});return;}
              if(value.startsWith('prompt:')){const p=prompts.find(row=>row.name===value.slice(7));if(p)setSettings({prompt:p.text,cleanup:true});return;}
              if(value==='draft'||value==='send'){setSettings({send:value==='send'});return;}
              if(value==='go'){setSettings({voiceSend:prefs.voiceSend===false});return;}
              if(value==='saved')showSaved(sessionId);
            };
            const options=btn('Recording and cleanup options',()=>setMenu(menu?'':'root'),h(primitives.IconSettingsOutline16),{'aria-expanded':!!menu,'aria-haspopup':'menu',disabled:!!recording});
            const optionsMenu=h(primitives.Menu,{open:!!menu,anchor:options,items,selectedIds,portal:true,side:'top',align:'end',autoFocus:true,onClose:()=>setMenu(''),onSelect:choose});
            const stop=()=>startVoice(sessionId,undefined,undefined).catch(e=>error(sessionId,e));
            const sendRecording=()=>startVoice(sessionId,undefined,true).catch(e=>error(sessionId,e));
            const wave=active&&h('span',{className:'ap-wave','aria-hidden':'true',title:'Recording level'},Array.from({length:9},(_,i)=>h('span',{key:i,style:{height:(3+Math.min(1,Math.sqrt((s.wave?.[i]||0)*10))*13)+'px'}})));
            const remoteJob=!foreign&&[...states.entries()].find(([id,value])=>id!==sessionId&&value.busy&&value.job);
            const remoteStatus=remoteJob&&h('span',{className:'ap-recording-owner',role:'status',title:(remoteJob[1].status||'Processing')+' in '+sessionTitle(remoteJob[0])},(remoteJob[1].status||'Processing')+' in '+sessionTitle(remoteJob[0]));
            return h('div',{className:'ap-controls'},remoteStatus,optionsMenu,btn('Clean selected text',clean,icon('broom'),{disabled:s.busy,onMouseDown:e=>e.preventDefault()}),h('div',{className:'ap-group'+(active?' ap-recording':'')},wave,btn(active?'Stop recording':prefs.send?'Record, clean and send':'Record draft',stop,active?h(primitives.IconStopFill16):icon('mic'),{disabled:s.busy||!!recording&&!active,onMouseDown:e=>e.preventDefault()}),active&&btn('Stop recording, clean up, and send',sendRecording,h(primitives.IconSendOutline16),{disabled:s.busy,onMouseDown:e=>e.preventDefault()})));}
          // Three independent hide/collapse controls: Files, Preview (reader),
          // and the native Collapse right sidebar button this group sits beside.
          function SidebarControls({sessionId}){
            const controller=ctx.sidebarRight;
            const store=controller.adopted?.get(sessionId)?.store;
            react.useSyncExternalStore(store?.subscribe||(()=>()=>{}),store?.getSnapshot||(()=>null));
            const [seat,setSeat]=react.useState(null);
            react.useEffect(()=>{
              let host;
              const position=()=>{
                const collapse=document.querySelector('[data-sidebar-right-panel] button[data-sidebar-right-collapse]')||[...document.querySelectorAll('[data-sidebar-right-panel] button')].find(b=>b.getAttribute('aria-label')==='Collapse right sidebar');
                if(!collapse)return;
                if(host?.parentElement===collapse.parentElement)return;
                host?.remove();host=document.createElement('span');collapse.before(host);setSeat({host,className:collapse.className});
              };
              const observer=new MutationObserver(position);observer.observe(document.body,{childList:true,subtree:true});position();
              return()=>{observer.disconnect();host?.remove();};
            },[sessionId]);
            const layout=controller.layoutOf(sessionId),tabs=Object.values(layout?.tabs||{});
            const files=tabs.find(t=>t.kind==='files');
            const previews=tabs.filter(t=>t.kind!=='files'&&t.kind!=='guide'&&paneOfTab(layout,t.id)?.host==='dock');
            const dockFiles=files&&paneOfTab(layout,files.id)?.host==='dock';
            react.useLayoutEffect(()=>{if(dockFiles&&previews.length===0)ctx.layout.panels.setRightbar(320);},[sessionId,dockFiles,previews.length]);
            if(!seat||(!files&&!previews.length))return null;
            const hideFiles=()=>{if(files)controller.closeIn(sessionId,files.id);};
            const hidePreview=()=>{for(const tab of previews)controller.closeIn(sessionId,tab.id);if(files)controller.focus(files.id);};
            return reactDom.createPortal(h('span',{style:{display:'inline-flex',alignItems:'center',gap:2}},
              files&&h(primitives.Tooltip,{label:'Hide file manager',side:'bottom'},h('button',{type:'button',className:seat.className,'aria-label':'Hide file manager',onClick:hideFiles},h(primitives.IconFolderClose16))),
              previews.length>0&&h(primitives.Tooltip,{label:'Hide preview',side:'bottom'},h('button',{type:'button',className:seat.className,'aria-label':'Hide preview',onClick:hidePreview},h(primitives.IconCloseOutline16)))),seat.host);
          }
          // Native Plugins-section entry: a tab beside Plugin configuration and
          // Plugin list that names this plugin and opens its full settings.
          function PluginSettingsEntry(){
            const row={display:'grid',gap:12,maxWidth:560};
            const title={display:'flex',alignItems:'center',gap:8,fontSize:14,fontWeight:600,color:'var(--dsw-alias-label-primary)'};
            const note={margin:0,color:'var(--dsw-alias-label-secondary)',fontSize:13,lineHeight:1.5};
            const meta={margin:0,color:'var(--dsw-alias-label-tertiary)',fontSize:12};
            return h('div',{style:row},
              h('div',{style:title},'Harness Pro',h(primitives.Tag,{tone:'success'},'Enabled')),
              h('p',{style:note},'Authenticated Codex/Grok CLI routes, dictation and cleanup, Files previews and comments, questions, Tasks, instructions and skills.'),
              h('p',{style:meta},'Plugin aipieksel-dsh-pro · Loaded for every project launched by the launcher.'),
              h('div',{className:'ap-actions'},btn('Open Harness Pro settings',openSettings,h(react.Fragment,null,h(primitives.IconSettingsOutline16),'Open Harness Pro settings'),{variant:'primary'})));
          }

          // Per-response export: the session log already holds the exact Markdown
          // text for this assistant message, so download only that response.
          function MessageExport({messageId}){
            const session=currentSession(ctx);
            const meta=ctx.sessions.list.getSnapshot()?.byId?.[session.id];
            const title=meta?.title||meta?.displayTitle||'Chat',filename=exportFilename(title,'-response');
            const exportMessage=()=>{
              if(session.id===undefined){error(messageId,Error('Session is unavailable'));return;}
              saveExport('export-message',{sessionId:session.id,messageId,title},filename).catch(err=>error(session.id,err));
            };
            return h(primitives.Tooltip,{label:'Export response as Markdown',side:'bottom'},btn('Export response as Markdown',exportMessage,h(primitives.IconDownloadOutline16),{disabled:session.id===undefined}));
          }
          function HeaderActions({sessionId}){
            const openFiles=()=>{try{openFilesPane(ctx.sidebarRight,sessionId);}catch(error){error(sessionId,error);}};
            const meta=ctx.sessions.list.getSnapshot()?.byId?.[sessionId];
            const title=meta?.title||meta?.displayTitle||'Chat',filename=exportFilename(title);
            return h('div',{className:'ap-actions ap-header-actions'},
              btn('Open Files',openFiles,h(primitives.IconFolderOpenOutline16)),
              btn('Save chat as Markdown',()=>saveExport('export',{sessionId,title},filename).catch(err=>error(sessionId,err)),h(primitives.IconDownloadOutline16)),
              btn('Harness Pro settings',openSettings,h(primitives.IconSettingsOutline16)));
          }
          const register=(name,id,component)=>ctx.slots.inject(name,()=>ctx.slots.register({name,id,order:90},component));
          register('conversation.input.dock','harness-pro-tasks',Tasks);
          ctx.slots.inject('settings.section',()=>ctx.slots.register({name:'settings.section',id:'harness-pro',label:()=> 'Harness Pro',order:25},Settings));
          ctx.slots.inject('settings.plugins.tab',()=>ctx.slots.register({name:'settings.plugins.tab',id:'harness-pro',label:()=> 'Harness Pro',order:15},PluginSettingsEntry));
          register('conversation.input.right','harness-pro-controls',Controls);
          register('conversation.session.header.utilities','harness-pro-sidebar-controls',SidebarControls);
          register('conversation.session.header.actions','harness-pro-export',HeaderActions);
          ctx.slots.inject('conversation.chat.assistant-actions',()=>ctx.slots.register({name:'conversation.chat.assistant-actions',id:'harness-pro-export-message',order:20},MessageExport));
          installComposerHistory();
          const unsubscribe=ctx.sessions.list.subscribe(notify);
          ctx.__agentsPro={api,attach,insert,capture,startVoice,useTick,settings,setSettings,openSettings,modalHost,Dialog,textArea,showSaved,stopVoice:id=>{if(recording?.id===id)recording.media.stop();},download,saveBundle,btn,h,Settings,state,notify};
          ctx.effect(()=>()=>{unsubscribe();listeners.clear();css.remove();},'harness-pro controls');
        }
        function openComment(ctx,id,path,voice=false,element='') {
          const p=ctx.__agentsPro,h=p.h;
          function Comment({onClose}){
            p.useTick();const [text,setText]=react.useState(''),[recording,setRecording]=react.useState(false),[notice,setNotice]=react.useState(''),alive=react.useRef(true);const busy=p.state(id).busy;
            async function toggle(){try{await p.startVoice(id,value=>{if(alive.current){setText(value);setNotice('Review your comment, then Add to Chat.');}});setRecording(value=>!value);}catch(e){setNotice(e.message);}}
            react.useEffect(()=>{if(voice)toggle();return()=>{alive.current=false;};},[]);
            const close=()=>{if(recording)p.stopVoice(id);onClose();};
            return h(p.Dialog,{title:voice?'Add Comment with Voice':'Add Comment',onClose:close,footer:h('div',{className:'ap-actions'},p.btn(recording?'Stop recording':'Record comment',toggle,recording?h(primitives.IconStopFill16):undefined,{disabled:busy}),p.btn('Cancel',close),p.btn('Add to Chat',()=>{try{p.insert(id,'\n[Comment on '+path+(element?' — '+element:'')+']\n'+text+'\n');close();}catch(e){setNotice(e.message);}},null,{variant:'primary',disabled:busy||recording||!text.trim()}))},h('p',null,path+(element?' · '+element:'')),h('label',{className:'ap-field'},'Comment',h(p.textArea,{'aria-label':'Comment',value:text,onChange:e=>setText(e.target.value)})),h('p',{className:'ap-status',role:'status'},busy?p.state(id).status:notice||p.state(id).failed&&p.state(id).status||''));
          }
          p.modalHost(Comment);
        }

        function installPreviews(ctx) {
          const {h,btn}=ctx.__agentsPro;
          function fileOf(address){const u=new URL(address),parts=u.pathname.slice(1).split('/');if(parts.shift()!=='session')throw Error('Expected a session file');return {sessionId:decodeURIComponent(parts.shift()),path:decodeURIComponent(parts.join('/'))};}
          function Preview({sessionId,content,resourceAddress}) {
            const file=fileOf(resourceAddress),html=/\.html?$/i.test(file.path),ref=react.useRef(),[url,setUrl]=react.useState(''),[error,setError]=react.useState(''),[mode,setMode]=react.useState('');
            const channel=react.useMemo(()=>crypto.randomUUID(),[resourceAddress]);
            react.useEffect(()=>{
              if(content.kind!=='bytes')return;let live=true,urls=[];const abort=new AbortController();
              (async()=>{try{
                let blob;
                if(html){
                  const doc=new DOMParser().parseFromString(new TextDecoder().decode(content.data),'text/html');
                  for(const el of doc.querySelectorAll('img[src],script[src],link[rel="stylesheet"][href]')){
                    const attr=el.tagName==='LINK'?'href':'src',value=el.getAttribute(attr);
                    if(!value||/^(?:[a-z]+:|\/|#)/i.test(value))continue;
                    const result=await ctx.remote.workspaceFiles.readRelated(file.sessionId,file.path,decodeURIComponent(value.split(/[?#]/)[0]),abort.signal);
                    if(!result.ok)continue;
                    const mime=result.value.mimeType||(/\.css$/i.test(value)?'text/css':/\.js$/i.test(value)?'application/javascript':/\.svg$/i.test(value)?'image/svg+xml':/\.png$/i.test(value)?'image/png':'application/octet-stream');
                    el.dataset.apOriginal=value;el.setAttribute(attr,'data:'+mime+';base64,'+result.value.data);
                  }
                  const script=doc.createElement('script');script.textContent=`(()=>{let mode='';const channel=${JSON.stringify(channel)};addEventListener('message',e=>{if(e.source===parent&&e.data?.channel===channel)mode=e.data.mode||'';});const select=e=>{if(e.type==='click'&&!mode)return;e.preventDefault();e.stopPropagation();const el=e.target,selector=el.id?'#'+el.id:el.tagName.toLowerCase()+(el.classList.length?'.'+[...el.classList].slice(0,3).join('.'):''),text=(el.innerText||el.alt||'').slice(0,1200);parent.postMessage({channel,kind:'element',voice:mode==='voice',selector,text,image:el.tagName==='IMG'?(el.dataset.apOriginal||el.getAttribute('src')):null},'*');};addEventListener('contextmenu',select,true);addEventListener('click',select,true);})();`;
                  doc.documentElement.append(script);blob=new Blob(['<!doctype html>'+doc.documentElement.outerHTML],{type:'text/html'});
                }else{const ext=file.path.split('.').pop().toLowerCase(),mime=({svg:'image/svg+xml',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif'})[ext];blob=new Blob([content.data],{type:mime});}
                const src=URL.createObjectURL(blob);urls.push(src);if(live)setUrl(src);
              }catch(e){if(live)setError(e.message);}})();
              return()=>{live=false;abort.abort();urls.forEach(URL.revokeObjectURL);};
            },[content,resourceAddress]);
            react.useEffect(()=>{const receive=e=>{if(e.source!==ref.current?.contentWindow||e.data?.channel!==channel||e.data.kind!=='element')return;const data=e.data;showPreviewMenu(ctx,sessionId,file.path,typeof data.selector==='string'?data.selector.slice(0,300)+' '+String(data.text||'').slice(0,1200):'',data.voice,typeof data.image==='string'?data.image:null);};window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);},[sessionId,resourceAddress,channel]);
            const setCommentMode=value=>{setMode(value);ref.current?.contentWindow?.postMessage({channel,mode:value},'*');};
            return h('div',{className:'ap-preview',style:{height:'100%',display:'flex',flexDirection:'column',whiteSpace:'normal'},'data-ap-file':file.path},h('div',{className:'ap-preview-toolbar'},btn('Add to Chat',()=>ctx.__agentsPro.attach(sessionId,file.path).catch(e=>setError(e.message))),btn(html?'Comment on Elements':'Add Comment',()=>html?setCommentMode(mode==='text'?'':'text'):openComment(ctx,sessionId,file.path),null,{'aria-pressed':mode==='text'}),btn(html?'Comment on Elements with Voice':'Add Comment with Voice',()=>html?setCommentMode(mode==='voice'?'':'voice'):openComment(ctx,sessionId,file.path,true),null,{'aria-pressed':mode==='voice'})),error&&h('p',{role:'alert'},error),url&&(html?h('iframe',{ref,src:url,sandbox:'allow-scripts',title:'HTML preview with comments',onLoad:()=>setCommentMode(mode),style:{flex:1,width:'100%',border:0,minHeight:240,background:'white'}}):h('div',{style:{overflow:'auto',flex:1},onContextMenu:e=>{e.preventDefault();showPreviewMenu(ctx,sessionId,file.path);}},h('img',{src:url,alt:file.path,style:{maxWidth:'100%',height:'auto'}}))));
          }
          const key='harness-pro-document';ctx.effect(()=>ctx.documentPreviews.register({id:key,extensions:['html','htm','png','jpg','jpeg','webp','gif','svg'],priority:'extension',title:()=> 'Harness Pro preview',loading:'bytes-complete'}));
          ctx.slots.inject('sidebar.right.tab.document',()=>ctx.slots.register({name:'sidebar.right.tab.document',key},Preview));
        }
        function showPreviewMenu(ctx,id,path,element='',voice=false,image){
          if(voice){openComment(ctx,id,path,true,element);return;}
          const p=ctx.__agentsPro,h=p.h;
          function PreviewActions({onClose}){return h(p.Dialog,{title:element?'Element actions':'Image actions',onClose},h('p',null,element||path),h('div',{className:'ap-actions'},p.btn('Add to Chat',()=>{onClose();(async()=>{try{if(image&&!/^(?:data:|https?:|blob:)/i.test(image)){const parts=(image.startsWith('/')?image:path.slice(0,path.lastIndexOf('/')+1)+image).split('/'),resolved=[];for(const part of parts){if(part==='..')resolved.pop();else if(part!=='.')resolved.push(part);}await ctx.__agentsPro.attach(id,resolved.join('/'));}else if(!element)await ctx.__agentsPro.attach(id,path);if(element)ctx.__agentsPro.insert(id,'\n[file: '+path+']\n[Element: '+element+']\n');}catch(e){ctx.__agentsPro.state(id).status=e.message;ctx.__agentsPro.notify();}})();}),p.btn('Add Comment',()=>{onClose();openComment(ctx,id,path,false,element);}),p.btn('Add Comment with Voice',()=>{onClose();openComment(ctx,id,path,true,element);})));}
          p.modalHost(PreviewActions);
        }
        function installActivity(ctx){
          const p=ctx.__agentsPro,h=p.h;let host,root,buttonHost,buttonRoot;
          for(const label of document.querySelectorAll('.ap-row-project')){label.parentElement?.style.removeProperty('flex-wrap');label.remove();}
          const knownRow=row=>{const label=row.querySelector('[aria-label^="Session actions for "]')?.getAttribute('aria-label')?.slice(20);const matches=Object.values(ctx.sessions.list.getSnapshot().byId).filter(s=>s.displayTitle===label||s.title===label);return matches.length===1?matches[0]:undefined;};
          function exportMenu(row,event){event.preventDefault();event.stopPropagation();const rect=pointRect(event.clientX,event.clientY);p.modalHost(function ExportMenu({onClose}){return h(primitives.Menu,{open:true,portal:true,anchor:null,getAnchorRect:()=>rect,side:'right',items:[{id:'save',label:'Save Session as Markdown',icon:h(primitives.IconDownloadOutline16)}],onClose,onSelect:()=>{p.saveBundle(row.id,row.title||row.displayTitle).catch(error=>{const id=currentSession(ctx).id;const status=p.state(id);status.status=error.message;status.failed=true;p.notify();});onClose();}});});}
          const context=e=>{const row=e.target.closest?.('[role=treeitem]');if(!row)return;const item=knownRow(row);if(item)exportMenu(item,e);else if(row.querySelector('[aria-label^="Session actions for "]')){e.preventDefault();e.stopPropagation();row.click();setTimeout(()=>{const snap=ctx.sessions.list.getSnapshot(),selected=snap.byId[snap.current];if(selected)exportMenu(selected,e);},200);}};document.addEventListener('contextmenu',context,true);
          const toggle=()=>{p.setSettings({activity:!p.settings().activity});render();};
          function render(){
            const enabled=p.settings().activity===true,view=document.querySelector('[aria-label="View options"]');if(!view)return;
            if(!buttonHost?.isConnected){buttonHost=document.createElement('span');view.parentElement.append(buttonHost);buttonRoot=reactDom.createRoot(buttonHost);}
            buttonRoot.render(p.btn('Group by activity',toggle,h(primitives.IconClockOutline16),{'aria-pressed':enabled}));
            const menu=[...document.querySelectorAll('[role=menu]')].find(m=>/Group by/.test(m.textContent)&&!m.closest('.ap-controls'));
            if(menu&&!menu.querySelector('[data-ap-activity]')){const item=document.createElement('div');item.dataset.apActivity='true';menu.append(item);const r=reactDom.createRoot(item);r.render(p.btn('Group by activity',()=>{toggle();view.click();},'Group by activity',{role:'menuitem',style:{width:'100%',justifyContent:'flex-start'}}));}
            const tree=document.querySelector('[role=tree]');if(!tree)return;
            if(!host?.isConnected){host=document.createElement('div');host.className='ap-activity-list';tree.parentElement.insertBefore(host,tree);root=reactDom.createRoot(host);}
            tree.style.display=enabled?'none':'';host.hidden=!enabled;
            const snapshot=ctx.sessions.list.getSnapshot();
            if(enabled){const rows=snapshot.ids.map(id=>snapshot.byId[id]).filter(s=>s&&!s.blank);root.render(h(react.Fragment,null,[true,false].map(running=>{const subset=rows.filter(s=>s.running===running).sort((a,b)=>b.updatedAt-a.updatedAt);return subset.length>0&&h('div',{key:String(running)},h(primitives.DisclosureRow,{title:running?'Working':'Recent',open:true,expandable:false}),subset.map(row=>p.btn(row.displayTitle,()=>ctx.sessions.open(row.id),h('span',{className:'ap-activity-copy'},h('span',null,running&&h(primitives.StateDot,{state:'ongoing',size:12}),row.displayTitle),h('span',{className:'ap-activity'},running?'Working':new Date(row.updatedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))),{key:row.id,className:'ap-activity-row','data-session-id':row.id,'aria-current':snapshot.current===row.id,onContextMenu:e=>exportMenu(row,e)})));})));}

          }
          const timer=setInterval(render,700);const unsubscribe=ctx.sessions.list.subscribe(render);ctx.effect(()=>()=>{clearInterval(timer);unsubscribe();document.removeEventListener('contextmenu',context,true);root?.unmount();buttonRoot?.unmount();host?.remove();buttonHost?.remove();});render();
        }

		function apply(ctx) {
            installFavicon();
            installFileLinks(ctx);
            installFileClickGuard(ctx);
            installPro(ctx);
            installPreviews(ctx);
            installActivity(ctx);
			wrapFileTreeSplit(ctx.sidebarRight, ctx);
			const run = async (id, path, kind) => {
				const session = currentSession(ctx);
				const root = workspaceRoot(session.cwd);
                if (id === "add-chat") {await ctx.__agentsPro.attach(session.id,path,kind);return;}
                if(id === "comment" || id === "voice-comment"){ openComment(ctx,session.id,path,id === "voice-comment");return;}
				if (id === "open") {
					const row = document.querySelector(`[data-files-path=${JSON.stringify(path)}] [class*="_row"], [data-files-path=${JSON.stringify(path)}] button`);
					if (row instanceof HTMLElement) row.click();
					return;
				}
				if (id === "copy-path") {
					await copyText(path);
					return;
				}
				if (id === "copy-relative") {
					await copyText(relativeToRoot(root, path));
					return;
				}
				if (id === "copy-name") {
					await copyText(basename(path));
					return;
				}
				if (id === "reveal") {
					await ctx.remote.session.openWorkspacePath({ path, action: "reveal" });
					return;
				}
				if (id === "open-app") {
					await ctx.remote.session.openWorkspacePath({ path });
					return;
				}
				if (id === "open-tab" && session.id !== undefined) {
					await openHtmlInTab(ctx, session.id, path);
				}
			};
			let menu;
			const onSelect = (id) => {
				const pending = menu?.pending;
				menu?.hide();
				if (pending == null) return;
				void run(id, pending.path, pending.kind).catch(e => {const id=currentSession(ctx).id;ctx.__agentsPro.state(id).status=e.message;ctx.__agentsPro.notify();});
			};
			menu = mountMenu(onSelect);
			const onContextMenu = (event) => {
				const row = event.target instanceof Element ? event.target.closest("[data-files-entry][data-files-path]") : null;
				if (row == null) return;
				const kind = row.getAttribute("data-files-entry");
				const path = row.getAttribute("data-files-path");
				if ((kind !== "file" && kind !== "directory") || !path) return;
				event.preventDefault();
				event.stopPropagation();
				menu.pending = { kind, path };
				menu.show({
					x: event.clientX,
					y: event.clientY,
					items: menuItems(kind, path)
				});
			};
			document.addEventListener("contextmenu", onContextMenu, true);
			ctx.effect(() => () => {
				document.removeEventListener("contextmenu", onContextMenu, true);
			}, "aipieksel-dsh-pro: context menu");
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
