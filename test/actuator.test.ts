import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { LocalActuator } from '../src/actuator';
import { ExecutionManifest } from '../src/types';

test('Actuator - writes files atomically', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-test-'));
  const actuator = new LocalActuator({ cwd: tmpDir, dryRun: false });

  const manifest: ExecutionManifest = {
    summary: 'Test file write',
    files: [
      {
        path: 'src/nested/hello.txt',
        content: 'Hello, World!'
      }
    ],
    commands: []
  };

  const result = actuator.execute(manifest);

  assert.strictEqual(result.success, true);
  assert.strictEqual(result.files.length, 1);
  assert.strictEqual(result.files[0].success, true);

  const targetFile = path.join(tmpDir, 'src/nested/hello.txt');
  assert.ok(fs.existsSync(targetFile), 'Target file should exist on disk');
  assert.strictEqual(fs.readFileSync(targetFile, 'utf8'), 'Hello, World!');

  // Cleanup
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Actuator - dry run does not write files to disk', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-test-dry-'));
  const actuator = new LocalActuator({ cwd: tmpDir, dryRun: true });

  const manifest: ExecutionManifest = {
    summary: 'Test dry run',
    files: [
      {
        path: 'dry-run-file.txt',
        content: 'Should not exist'
      }
    ],
    commands: []
  };

  const result = actuator.execute(manifest);

  assert.strictEqual(result.success, true);
  assert.strictEqual(result.dryRun, true);

  const targetFile = path.join(tmpDir, 'dry-run-file.txt');
  assert.strictEqual(fs.existsSync(targetFile), false, 'Dry run file must not exist on disk');

  // Cleanup
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Actuator - rejects path traversal security exploit', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-test-sec-'));
  const actuator = new LocalActuator({ cwd: tmpDir, dryRun: false });

  const manifest: ExecutionManifest = {
    summary: 'Security test',
    files: [
      {
        path: '../../escaped-file.txt',
        content: 'Dangerous payload'
      }
    ],
    commands: []
  };

  const result = actuator.execute(manifest);
  assert.strictEqual(result.success, false);
  assert.strictEqual(result.files[0].success, false);
  assert.ok(result.files[0].error?.includes('Security violation'));

  // Cleanup
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Actuator - executes validation commands', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-test-cmd-'));
  const actuator = new LocalActuator({ cwd: tmpDir, dryRun: false });

  const manifest: ExecutionManifest = {
    summary: 'Command execution test',
    files: [],
    commands: ['node -e "console.log(\'Command execution OK\')"', 'echo "Step 2"']
  };

  const result = actuator.execute(manifest);
  assert.strictEqual(result.success, true);
  assert.strictEqual(result.commands.length, 2);
  assert.strictEqual(result.commands[0].success, true);

  // Cleanup
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
