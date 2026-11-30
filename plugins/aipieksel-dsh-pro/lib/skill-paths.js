import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return undefined;
  const body = {};
  for (const line of match[1].split(/\r?\n/)) {
    const hit = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (hit) body[hit[1]] = hit[2].replace(/^["']|["']$/g, '').trim();
  }
  return body;
}

async function skillAt(path, directory) {
  try {
    const info = await stat(path);
    if (!info.isFile()) return undefined;
    const parsed = frontmatter(await readFile(path, 'utf8'));
    if (!parsed?.name || !parsed?.description) return undefined;
    return { name: parsed.name, description: parsed.description, path, directory };
  } catch {
    return undefined;
  }
}

// Describe exactly one level of a configured root: a root that is itself a
// skill bundle yields one entry; a collection yields its immediate skills.
export async function describeSkillPath(path) {
  const directory = resolve(path);
  const info = await stat(directory);
  if (!info.isDirectory()) throw new Error(`Not a directory: ${directory}`);
  const self = await skillAt(join(directory, 'SKILL.md'), directory);
  if (self) return { path: directory, skills: [self] };
  const skills = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) {
      const skill = await skillAt(join(directory, entry.name, 'SKILL.md'), join(directory, entry.name));
      if (skill) skills.push(skill);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      const skill = await skillAt(join(directory, entry.name), directory);
      if (skill) skills.push(skill);
    }
  }
  return { path: directory, skills: skills.sort((a, b) => a.name.localeCompare(b.name)) };
}

export async function describeSkillPaths(paths) {
  return Promise.all(paths.map(async path => {
    try {
      return await describeSkillPath(path);
    } catch (error) {
      return { path, skills: [], error: error instanceof Error ? error.message : String(error) };
    }
  }));
}

async function projectRoot(cwd) {
  let current = resolve(cwd || process.cwd());
  for (;;) {
    if (await stat(join(current, '.git')).catch(() => null)) return current;
    const parent = dirname(current);
    if (parent === current) return resolve(cwd || process.cwd());
    current = parent;
  }
}

export async function skillPathReport(roots, directories, cwd) {
  const root = await projectRoot(cwd);
  const inherited = [
    { id: 'project-dsh', label: 'Project · .dsh/skills', path: join(root, '.dsh/skills') },
    { id: 'project-agents', label: 'Project · .agents/skills', path: join(root, '.agents/skills') },
    { id: 'user-dsh', label: 'Harness state · skills', path: join(process.env.DSH_HOME || join(process.env.HOME || '', '.dsh'), 'skills') },
    ...roots.inherited.map(item => ({ ...item, label: item.label || basename(item.path) }))
  ];
  const seen = new Set();
  const inheritedRows = [];
  for (const item of inherited) {
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    const [described] = await describeSkillPaths([item.path]);
    inheritedRows.push({ ...item, ...described });
  }
  return { inherited: inheritedRows, custom: await describeSkillPaths(directories) };
}
