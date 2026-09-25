import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { gatherWorkspaceContext, formatContextForPrompt, buildFileTree } from '../src/context';

test('Context Packager - gathers workspace info', () => {
  const ctx = gatherWorkspaceContext(process.cwd());

  assert.ok(ctx.cwd, 'cwd should be present');
  assert.ok(Array.isArray(ctx.fileTree), 'fileTree should be an array');
  assert.ok(ctx.projectInfo, 'projectInfo should be present');
  assert.strictEqual(ctx.projectInfo.hasPackageJson, true, 'package.json should be detected');
});

test('Context Packager - builds file tree', () => {
  const tree = buildFileTree(process.cwd(), process.cwd(), 0, 3);
  assert.ok(tree.length > 0, 'file tree should contain files');
  assert.ok(tree.some(f => f.includes('package.json')), 'tree should include package.json');
  assert.ok(!tree.some(f => f.includes('node_modules/')), 'tree should exclude node_modules');
});

test('Context Packager - formats prompt cleanly', () => {
  const ctx = gatherWorkspaceContext(process.cwd());
  const prompt = formatContextForPrompt(ctx);

  assert.ok(prompt.includes('### Working Directory & Git Context'), 'Prompt should contain header');
  assert.ok(prompt.includes(ctx.cwd), 'Prompt should include cwd path');
});
