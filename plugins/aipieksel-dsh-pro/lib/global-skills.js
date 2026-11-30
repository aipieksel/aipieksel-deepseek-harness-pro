import { readdir, stat, realpath } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { harness } from './runtime.js';

// Harness scans one level; Codex permits nested, symlinked skill collections.
// Discover container roots only, leaving parsing, precedence, reads and watching to Harness.
export async function skillDirectories(roots) {
  const visited = new Set(), containers = new Set();
  async function walk(path, depth) {
    if (depth > 7) return;
    const resolved = await realpath(path).catch(() => null);
    if (!resolved || visited.has(resolved)) return;
    visited.add(resolved);
    if ((await stat(join(resolved, 'SKILL.md')).catch(() => null))?.isFile()) {
      containers.add(dirname(resolved));
      return;
    }
    for (const entry of await readdir(resolved, { withFileTypes: true }).catch(() => [])) {
      if (['node_modules', '.git', '.cache', 'dist', 'build', 'archives', 'backups'].includes(entry.name) || entry.name.startsWith('.') && entry.name !== '.system') continue;
      const next = join(resolved, entry.name);
      if (entry.isDirectory() || entry.isSymbolicLink() && (await stat(next).catch(() => null))?.isDirectory()) await walk(next, depth + 1);
    }
  }
  for (const root of roots) if (root) await walk(root, 0);
  return [...containers].sort();
}

export function inheritedSkillRoots() {
  const home = homedir();
  const roots = [
    { id: 'agents', label: 'Shared agent skills', path: join(home, '.agents/skills') },
    { id: 'codex', label: 'Codex skills', path: join(home, '.codex/skills') }
  ];
  if (process.env.CODEX_HOME) roots.push({ id: 'codex-home', label: 'Codex home skills', path: join(process.env.CODEX_HOME, 'skills') });
  const profile = join(home, 'Library/Application Support/VS Code Codex Pro 2/agent-host');
  return { roots, profile };
}

export async function registerGlobalSkills(ctx, getConfigured = async () => []) {
  const { roots: inherited, profile } = inheritedSkillRoots();
  for (const name of await readdir(profile).catch(() => [])) {
    if (name.startsWith('codex-home-')) inherited.push({ id: 'codex-profile-' + name, label: 'Codex profile skills', path: join(profile, name, 'skills') });
  }
  const discovered = await skillDirectories(inherited.map(root => root.path));
  const { FileSystemSkillProvider } = await harness('dsh-skill-filesystem');
  let dispose;
  let reloading = Promise.resolve();

  async function mount() {
    const configured = (await getConfigured()).map(path => resolve(path));
    const dirs = [...new Set([...discovered, ...configured])];
    const old = dispose;
    dispose = undefined;
    old?.();
    dispose = ctx.skills.registerProvider(control => new FileSystemSkillProvider(ctx, control, {
      providerName: 'harness-pro-global',
      includeDefaultRoots: false,
      customSkillDirs: dirs,
      watch: true
    }));
    ctx.skills.notifyChange();
    return dirs;
  }

  function reload() {
    reloading = reloading.catch(() => {}).then(mount);
    return reloading;
  }

  await reload();
  ctx.effect(() => () => { dispose?.(); dispose = undefined; }, 'harness-pro skill roots');
  return { reload, inherited };
}
