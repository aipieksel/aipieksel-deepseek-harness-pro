#!/usr/bin/env node
// Keep one managed credentials document for every project launched by the
// launcher. The document is the native Harness credentials file, so the
// Models page and every provider read/write the same DeepSeek key (and other
// credentials) instead of asking for it once per project.
//
// Usage:
//   node shared-credentials.mjs ensure <shared> [candidate...]
//   node shared-credentials.mjs merge  <target> <source>
//
// "ensure" creates the shared document (or fills in a missing
// DEEPSEEK_API_KEY) from the first candidate that has one. "merge" copies a
// missing key into an older per-project document without changing an existing
// key. Only owner-readable modes are used, and secrets are never printed.

import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const KEY = 'DEEPSEEK_API_KEY';

function keyOf(file) {
  try {
    const text = readFileSync(file, 'utf8');
    const match = /^\s*DEEPSEEK_API_KEY:\s*([^\s#]+)\s*$/m.exec(text);
    return match ? match[1] : undefined;
  } catch {
    return undefined;
  }
}

function writeDocument(file, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporary, text, { mode: 0o600 });
  renameSync(temporary, file);
  chmodSync(file, 0o600);
}

function insertKey(text, key) {
  const line = `  ${KEY}: ${key}`;
  const finish = (value) => `${value.trimEnd()}\n`;
  if (new RegExp(`^\\s*${KEY}:`, 'm').test(text)) return text;
  if (/^refs:\s*\{\s*\}\s*$/m.test(text)) return finish(text.replace(/^refs:\s*\{\s*\}\s*$/m, `refs:\n${line}`));
  if (/^refs:\s*$/m.test(text)) return finish(text.replace(/^refs:\s*$/m, `refs:\n${line}`));
  if (/^refs:\s*\n/m.test(text)) return finish(text.replace(/^(refs:\s*\n)/m, `$1${line}\n`));
  const body = text.trimEnd();
  return `${body === '' ? 'version: 1\n' : `${body}\n`}refs:\n${line}\n`;
}

function ensure(shared, candidates) {
  const existing = existsSync(shared) ? readFileSync(shared, 'utf8') : undefined;
  if (existing === undefined) {
    const seed = candidates.find((file) => keyOf(file) !== undefined);
    if (seed !== undefined) {
      mkdirSync(dirname(shared), { recursive: true, mode: 0o700 });
      copyFileSync(seed, shared);
      chmodSync(shared, 0o600);
      return;
    }
    writeDocument(shared, 'version: 1\nrefs: {}\n');
    return;
  }
  if (keyOf(shared) !== undefined) {
    if (existsSync(shared)) chmodSync(shared, 0o600);
    return;
  }
  const seed = candidates.find((file) => keyOf(file) !== undefined);
  if (seed === undefined) return;
  writeDocument(shared, insertKey(existing, keyOf(seed)));
}

function merge(target, source) {
  if (!existsSync(target)) return;
  if (keyOf(target) !== undefined) return;
  const key = keyOf(source);
  if (key === undefined) return;
  writeDocument(target, insertKey(readFileSync(target, 'utf8'), key));
}

function prepare(shared, patch, projectState, baseState, globalState) {
  const projectFile = join(projectState, '.credentials.yaml');
  const primary = [projectFile, globalState].filter((file) => file !== undefined && existsSync(file));
  const known = new Set(primary);
  const others = [];
  for (const name of readdirSync(baseState, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const file = join(baseState, name.name, 'state', '.credentials.yaml');
    if (known.has(file) || !existsSync(file)) continue;
    others.push({ file, modified: statSync(file).mtimeMs });
  }
  others.sort((left, right) => right.modified - left.modified);
  const candidates = [...primary, ...others.map((row) => row.file)];

  ensure(shared, candidates);
  if (existsSync(projectFile)) merge(projectFile, shared);

  const escaped = shared.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  writeDocument(patch, `# Managed by aipieksel-dsh-pro. Every launcher project reads one credentials document.\n- id: credentials\n  config:\n    path: "${escaped}"\n`);
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'ensure' && args.length >= 1) {
  ensure(args[0], args.slice(1));
} else if (mode === 'merge' && args.length === 2) {
  merge(args[0], args[1]);
} else if (mode === 'prepare' && args.length === 5) {
  prepare(...args);
} else {
  console.error('usage: shared-credentials.mjs ensure <shared> [candidate...] | merge <target> <source> | prepare <shared> <patch> <project-state> <projects-dir> <global-state>');
  process.exitCode = 2;
}
