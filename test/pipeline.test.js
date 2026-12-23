import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const scripts = path.resolve(import.meta.dirname, '../scripts');
const home = process.cwd();
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'marks-awareness-'));
const topicsDir = path.join(root, 'wiki', 'topics');
const rawDir = path.join(root, 'wiki', 'raw');
fs.mkdirSync(rawDir, { recursive: true });

// consolidate.js takes its folders from the working directory when it is loaded.
process.chdir(root);
const { consolidate } = await import('../scripts/consolidate.js');
test.after(() => {
  process.chdir(home);
  fs.rmSync(root, { recursive: true, force: true });
});

const fakeAi = (reply) => ({ models: { generateContent: async (request) => ({ text: reply(request) }) } });
const isExtract = (request) => request.config?.responseMimeType === 'application/json';

test('consolidate counts failures and never writes outside the topics directory', async () => {
  fs.writeFileSync(path.join(rawDir, '2026-01-01.md'), 'good day');
  fs.writeFileSync(path.join(rawDir, '2026-01-02.md'), 'bad day');
  const result = await consolidate(fakeAi((request) => {
    if (!isExtract(request)) return '# Page';
    return request.contents.includes('bad day') ? 'not json' : '["fair_use", "../../escaped"]';
  }));
  assert.deepEqual(result, { succeeded: 1, failed: 1 });
  assert.deepEqual(fs.readdirSync(topicsDir), ['fair_use.md']);
  assert.equal(fs.existsSync(path.join(root, 'escaped.md')), false);
});

test('an empty reply is a failure and leaves the existing page alone', async () => {
  fs.rmSync(path.join(rawDir, '2026-01-02.md'));
  const result = await consolidate(fakeAi((request) => (isExtract(request) ? '["fair_use"]' : '')));
  assert.deepEqual(result, { succeeded: 0, failed: 1 });
  assert.equal(fs.readFileSync(path.join(topicsDir, 'fair_use.md'), 'utf8'), '# Page');
});

const runExport = (ragDir) =>
  spawnSync(process.execPath, [path.join(scripts, 'export.js')], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, TWAIN_RAG_DIR: ragDir }
  });

test('export says that it skips the copy, copies when configured, and fails on a missing target', () => {
  const skipped = runExport('');
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /TWAIN_RAG_DIR not set; skipping RAG export/);

  const target = path.join(root, 'rag');
  fs.mkdirSync(target);
  assert.equal(runExport(target).status, 0);
  assert.deepEqual(fs.readdirSync(target).sort(), ['fair_use.meta.json', 'fair_use.txt']);

  const missing = runExport(path.join(root, 'missing'));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /does not exist/);
});
