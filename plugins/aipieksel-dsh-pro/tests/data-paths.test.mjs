import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dataRoot, projectSessionsRoot, projectSlug, stateRoot } from '../lib/data-paths.js';

test('data roots honor the launcher environment and remain inside the checkout by default', () => {
  const previous = process.env.HARNESS_PRO_DATA;
  try {
    process.env.HARNESS_PRO_DATA = '/tmp/harness-pro-data-test';
    assert.equal(dataRoot(), '/tmp/harness-pro-data-test');
    assert.equal(stateRoot(), '/tmp/harness-pro-data-test/state');
    delete process.env.HARNESS_PRO_DATA;
    assert.match(dataRoot(), /\/data$/);
    assert.match(stateRoot(), /\/data\/state$/);
  } finally {
    if (previous === undefined) delete process.env.HARNESS_PRO_DATA;
    else process.env.HARNESS_PRO_DATA = previous;
  }
});

test('project slug prefers the launcher slug and falls back to a stable unique path slug', () => {
  const previous = process.env.HARNESS_PRO_PROJECT_SLUG;
  try {
    process.env.HARNESS_PRO_PROJECT_SLUG = 'My Project!';
    assert.equal(projectSlug('/tmp/a'), 'my-project');
    delete process.env.HARNESS_PRO_PROJECT_SLUG;
    const one = projectSlug('/tmp/a');
    const two = projectSlug('/tmp/b');
    assert.match(one, /^a-[0-9a-f]{8}$/);
    assert.notEqual(one, two);
    assert.equal(projectSessionsRoot('/tmp/a'), join(dataRoot(), 'sessions', one));
  } finally {
    if (previous === undefined) delete process.env.HARNESS_PRO_PROJECT_SLUG;
    else process.env.HARNESS_PRO_PROJECT_SLUG = previous;
  }
});

test('export roots are created below the project slug', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'harness-pro-data-export-'));
  const previous = process.env.HARNESS_PRO_DATA;
  try {
    process.env.HARNESS_PRO_DATA = join(directory, 'data');
    const { saveExportFile } = await import(`../lib/export-save.js?data=${Date.now()}`);
    const saved = await saveExportFile({ cwd: directory, filename: 'x.zip', content: Buffer.from('x') });
    assert.equal(saved.directory, join(directory, 'data', 'sessions', projectSlug(directory)));
  } finally {
    if (previous === undefined) delete process.env.HARNESS_PRO_DATA;
    else process.env.HARNESS_PRO_DATA = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
