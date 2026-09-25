import test from 'node:test';
import assert from 'node:assert';
import { cleanJsonOutput, validateAndSanitizeManifest } from '../src/brain';

test('Brain - cleans markdown code blocks', () => {
  const rawWithFences = '```json\n{\n  "summary": "ok",\n  "files": [],\n  "commands": []\n}\n```';
  const cleaned = cleanJsonOutput(rawWithFences);
  const parsed = JSON.parse(cleaned);

  assert.strictEqual(parsed.summary, 'ok');
});

test('Brain - validates and sanitizes manifest contract', () => {
  const input = {
    summary: 'Add feature',
    files: [
      { path: './src/index.ts', content: 'console.log("hello");' },
      { path: '/bad/path/test.js', content: 'test' },
      { path: null, content: 'ignore' }
    ],
    commands: ['npm test', '  ', 'tsc']
  };

  const sanitized = validateAndSanitizeManifest(input);

  assert.strictEqual(sanitized.summary, 'Add feature');
  assert.strictEqual(sanitized.files.length, 2);
  assert.strictEqual(sanitized.files[0].path, 'src/index.ts');
  assert.strictEqual(sanitized.commands.length, 2);
  assert.deepStrictEqual(sanitized.commands, ['npm test', 'tsc']);
});
