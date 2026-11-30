import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The plugin can be loaded through a profile symlink. import.meta.url points at
// the real plugin file on Node, so three parents above lib/ is the repository.
const moduleDirectory = dirname(fileURLToPath(import.meta.url));
export const repositoryRoot = resolve(moduleDirectory, '..', '..', '..');

export function dataRoot() {
  return resolve(process.env.HARNESS_PRO_DATA || join(repositoryRoot, 'data'));
}

export function stateRoot() {
  return resolve(process.env.HARNESS_PRO_HOME || join(dataRoot(), 'state'));
}

export function recordingsRoot() {
  return join(dataRoot(), 'recordings');
}

export function sessionsRoot() {
  return join(dataRoot(), 'sessions');
}

export function runtimeRoot() {
  return join(dataRoot(), 'runtime');
}

export function modelsRoot() {
  return join(dataRoot(), 'models');
}

export function projectSlug(cwd) {
  const fromLauncher = String(process.env.HARNESS_PRO_PROJECT_SLUG || '').trim();
  if (fromLauncher !== '') return sanitize(fromLauncher);
  const path = resolve(cwd || process.cwd());
  const name = sanitize(basename(path)) || 'project';
  const digest = createHash('sha256').update(path).digest('hex').slice(0, 8);
  return `${name}-${digest}`;
}

export function projectSessionsRoot(cwd) {
  return join(sessionsRoot(), projectSlug(cwd));
}

function sanitize(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
