import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { projectInstructions } from '../lib/project-instructions.js';

test('reads instructions.md from the project root', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  try {
    await writeFile(join(cwd, 'instructions.md'), 'Use tabs for shell scripts.');
    const text = await projectInstructions(cwd);
    assert.match(text, /Instructions from: instructions\.md/);
    assert.match(text, /Use tabs for shell scripts\./);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test('reads .github/copilot-instructions.md', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  try {
    await mkdir(join(cwd, '.github'));
    await writeFile(join(cwd, '.github', 'copilot-instructions.md'), 'Prefer small pull requests.');
    const text = await projectInstructions(cwd);
    assert.match(text, /\.github\/copilot-instructions\.md/);
    assert.match(text, /Prefer small pull requests\./);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test('does not duplicate native AGENTS.md or CLAUDE.md candidates', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  try {
    await writeFile(join(cwd, 'AGENTS.md'), 'Native agent instructions.');
    await writeFile(join(cwd, 'CLAUDE.md'), 'Native Claude instructions.');
    assert.equal(await projectInstructions(cwd), '');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test('ignores missing files and combines supplemental candidates', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  try {
    await writeFile(join(cwd, 'instructions.md'), 'First.');
    await mkdir(join(cwd, '.github'));
    await writeFile(join(cwd, '.github', 'copilot-instructions.md'), 'Second.');
    const text = await projectInstructions(cwd);
    assert.ok(text.indexOf('First.') < text.indexOf('Second.'));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});


test('loads root instructions from a nested session directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  const cwd = join(root, 'packages', 'app');
  try {
    await mkdir(join(root, '.git'));
    await mkdir(cwd, { recursive: true });
    await writeFile(join(root, 'instructions.md'), 'Root rule.');
    await writeFile(join(cwd, 'instructions.md'), 'Nested rule.');
    const text = await projectInstructions(cwd);
    assert.match(text, /Instructions from: instructions\.md\n\nRoot rule\./);
    assert.match(text, /Instructions from: packages\/app\/instructions\.md\n\nNested rule\./);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test('bounds the total supplemental instruction budget', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'harness-pro-instructions-'));
  try {
    await writeFile(join(cwd, 'instructions.md'), 'x'.repeat(70 * 1024));
    const text = await projectInstructions(cwd);
    assert.ok(Buffer.byteLength(text) < 66 * 1024);
    assert.match(text, /truncated to 64 KB/);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
