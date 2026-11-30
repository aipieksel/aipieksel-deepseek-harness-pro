import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chatBundleFiles } from '../lib/chat-bundle.js';
import { createZip } from '../lib/zip.js';
import { saveExportFile, saveMarkdownExport } from '../lib/export-save.js';
import { projectSlug } from '../lib/data-paths.js';

const events = [
  { type: 'turn/start', data: { turn: 1 } },
  { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Build the page' }] } },
  { type: 'assistant/message', data: { message: { id: 'a1', content: [{ type: 'reasoning', text: 'hidden' }, { type: 'text', text: 'Page built.' }] } } },
  { type: 'turn/start', data: { turn: 2 } },
  { type: 'user/message', data: { source: { kind: 'plugin' }, content: [{ type: 'text', text: 'internal' }] } },
  { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Now check the tests' }] } },
  { type: 'assistant/message', data: { message: { id: 'a2', content: [{ type: 'text', text: 'Tests pass.' }] } } }
];

test('session bundle has the full transcript plus one Markdown file per chat turn', () => {
  const files = chatBundleFiles(events, 'Demo Session');
  assert.deepEqual(files.map((file) => file.name), ['session.md', 'chats/001-Build-the-page.md', 'chats/002-Now-check-the-tests.md', 'README.md']);
  const first = files.find((file) => file.name === 'chats/001-Build-the-page.md').data;
  assert.match(first, /### You[\s\S]*Build the page/);
  assert.match(first, /### Agent[\s\S]*Page built\./);
  assert.doesNotMatch(first, /hidden|internal/);
  assert.match(files[0].data, /Build the page[\s\S]*Page built\.[\s\S]*Now check the tests[\s\S]*Tests pass\./);
});

test('bundle zip contains every Markdown file and is readable by unzip', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ap-bundle-'));
  try {
    const files = chatBundleFiles(events, 'Demo Session');
    const zip = createZip(files);
    assert.equal(zip.subarray(0, 2).toString('ascii'), 'PK');
    const file = join(directory, 'bundle.zip');
    const saved = await saveExportFile({ cwd: directory, directory: join(directory, 'sessions'), filename: 'bundle.zip', content: zip });
    const listing = execFileSync('unzip', ['-Z1', saved.path], { encoding: 'utf8' });
    for (const entry of files) assert.match(listing, new RegExp(entry.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('exports stay below the configured session folder, keep 0600, and avoid overwriting', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ap-export-'));
  try {
    const base = join(directory, 'sessions'), project = projectSlug(directory);
    const first = await saveMarkdownExport({ cwd: directory, directory: base, filename: '20260101_00-00_Title.md', content: 'one' });
    const second = await saveMarkdownExport({ cwd: directory, directory: base, filename: '20260101_00-00_Title.md', content: 'two' });
    assert.equal(first.path, join(base, project, '20260101_00-00_Title.md'));
    assert.equal(second.path, join(base, project, '20260101_00-00_Title-1.md'));
    assert.equal(await readFile(first.path, 'utf8'), 'one');
    assert.equal((await stat(first.path)).mode & 0o777, 0o600);
    const external = await saveExportFile({ cwd: directory, directory: join(directory, 'outside'), filename: 'bundle.zip', content: Buffer.from('zip') });
    assert.equal(external.directory, join(directory, 'outside', project));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
