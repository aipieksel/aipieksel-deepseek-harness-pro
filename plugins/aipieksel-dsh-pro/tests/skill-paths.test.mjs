import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeSkillPath, describeSkillPaths, skillPathReport } from '../lib/skill-paths.js';
import { configureSettings, getSettings, updateSettings } from '../lib/settings.js';

const skill = (name, description = 'Description') => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`;

test('a skill folder is listed as one skill and a collection lists immediate children', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-pro-skill-path-'));
  try {
    const one = join(root, 'one');
    await mkdir(one);
    await writeFile(join(one, 'SKILL.md'), skill('one-skill'));
    const single = await describeSkillPath(one);
    assert.deepEqual(single.skills.map(row => row.name), ['one-skill']);

    const collection = join(root, 'collection');
    await mkdir(join(collection, 'a'), { recursive: true });
    await mkdir(join(collection, 'nested', 'b'), { recursive: true });
    await writeFile(join(collection, 'a', 'SKILL.md'), skill('a-skill'));
    await writeFile(join(collection, 'nested', 'b', 'SKILL.md'), skill('b-skill'));
    await writeFile(join(collection, 'flat.md'), skill('flat-skill'));
    const listed = await describeSkillPath(collection);
    assert.deepEqual(listed.skills.map(row => row.name), ['a-skill', 'flat-skill']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('missing paths report errors without preventing other folders from loading', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-pro-skill-path-'));
  try {
    const valid = join(root, 'valid');
    await mkdir(join(valid, 'x'), { recursive: true });
    await writeFile(join(valid, 'x', 'SKILL.md'), skill('x-skill'));
    const rows = await describeSkillPaths([valid, join(root, 'missing')]);
    assert.equal(rows[0].skills[0].name, 'x-skill');
    assert.match(rows[1].error, /ENOENT|no such file/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('skill folder settings validate directories and duplicates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-pro-skill-settings-'));
  try {
    configureSettings(root, root);
    const one = join(root, 'skills-one');
    await mkdir(join(one, 'a'), { recursive: true });
    await writeFile(join(one, 'a', 'SKILL.md'), skill('a-skill'));
    await updateSettings({ skillDirectories: [one] });
    assert.deepEqual((await getSettings()).skillDirectories, [one]);
    await assert.rejects(updateSettings({ skillDirectories: [one, one] }), /Duplicate/);
    await assert.rejects(updateSettings({ skillDirectories: [join(root, 'missing')] }), /does not exist/);
    await assert.rejects(updateSettings({ skillDirectories: ['relative/path'] }), /absolute/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('skill path report includes inherited and custom rows with immediate skills', async () => {
  const root = await mkdtemp(join(tmpdir(), 'harness-pro-skill-report-'));
  try {
    await mkdir(join(root, '.git'));
    configureSettings(join(root, 'state'), root);
    const custom = join(root, 'custom');
    await mkdir(join(custom, 'c'), { recursive: true });
    await writeFile(join(custom, 'c', 'SKILL.md'), skill('c-skill'));
    await updateSettings({ skillDirectories: [custom] });
    const report = await skillPathReport({ inherited: [] }, [custom], root);
    assert.equal(report.custom[0].skills[0].name, 'c-skill');
    assert.ok(report.inherited.length >= 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
