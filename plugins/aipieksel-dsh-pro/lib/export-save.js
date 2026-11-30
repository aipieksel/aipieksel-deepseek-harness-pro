import { access, mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { exportFilename, safeExportName } from './export-name.js';
import { projectSlug, sessionsRoot } from './data-paths.js';

async function resolveExportFolder(cwd, directory) {
  const configured = String(directory ?? '').trim() || sessionsRoot();
  const expanded = configured === '~'
    ? homedir()
    : configured.startsWith('~/') ? join(homedir(), configured.slice(2)) : configured;
  return isAbsolute(expanded) ? expanded : resolve(cwd, expanded);
}

async function uniqueTarget(base, filename) {
  const safe = safeExportName(filename);
  const dot = safe.lastIndexOf('.');
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const extension = dot > 0 ? safe.slice(dot) : '';
  let target = join(base, safe);
  let counter = 1;
  while (await access(target).then(() => true, () => false)) {
    target = join(base, `${stem}-${counter}${extension}`);
    counter += 1;
  }
  return target;
}

// Resolve the configured export folder (project-relative by default) and write
// one file without overwriting an earlier export of the same name.
export async function saveExportFile({ cwd, directory = sessionsRoot(), filename = 'export.bin', content }) {
  const root = await resolveExportFolder(cwd, directory);
  const base = join(root, projectSlug(cwd));
  await mkdir(base, { recursive: true, mode: 0o700 });
  const target = await uniqueTarget(base, filename);
  await writeFile(target, content, { mode: 0o600 });
  return { path: target, directory: base, filename: target.slice(base.length + 1) };
}

export async function saveMarkdownExport({ cwd, directory = sessionsRoot(), filename = 'chat.md', content }) {
  return saveExportFile({ cwd, directory, filename: exportFilename(filename), content });
}

// Report a path from the project root when possible; an external folder keeps
// its absolute path.
export function exportDisplayPath(cwd, target) {
  const root = String(cwd ?? '').replace(/\/+$/, '');
  return root !== '' && target.startsWith(`${root}/`) ? target.slice(root.length + 1) : target;
}
