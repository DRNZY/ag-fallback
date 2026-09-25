import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { WorkspaceContext } from './types';
import { logger } from './utils/logger';

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.turbo',
  '.next',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  '.expo',
  'coverage',
  '.gemini',
  '.claude'
]);

const MAX_FILE_SIZE_BYTES = 40 * 1024; // 40KB max per file to include in context
const MAX_TOTAL_CONTENT_BYTES = 150 * 1024; // 150KB max total file content

function runCommandSafe(command: string, cwd: string): string {
  try {
    return execSync(command, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 10 * 1024 * 1024
    }).trim();
  } catch (err) {
    logger.debug(`Command failed in ${cwd}: ${command}`);
    return '';
  }
}

function isInsideGitRepo(cwd: string): boolean {
  const result = runCommandSafe('git rev-parse --is-inside-work-tree', cwd);
  return result === 'true';
}

function getGitRoot(cwd: string): string {
  const root = runCommandSafe('git rev-parse --show-toplevel', cwd);
  return root || cwd;
}

function getGitBranch(cwd: string): string | undefined {
  const branch = runCommandSafe('git branch --show-current', cwd);
  return branch || undefined;
}

function getGitStatus(cwd: string): string {
  return runCommandSafe('git status --short', cwd);
}

function getGitDiff(cwd: string): string {
  // Get both staged and unstaged diffs
  const unstaged = runCommandSafe('git diff', cwd);
  const staged = runCommandSafe('git diff --cached', cwd);

  if (unstaged && staged) {
    return `=== UNSTAGED CHANGES ===\n${unstaged}\n\n=== STAGED CHANGES ===\n${staged}`;
  }
  return unstaged || staged || '';
}

function getRecentCommits(cwd: string): string[] {
  const logs = runCommandSafe('git log -n 5 --oneline', cwd);
  if (!logs) return [];
  return logs.split('\n').filter(Boolean);
}

function getModifiedFilePaths(statusOutput: string): string[] {
  if (!statusOutput) return [];
  const lines = statusOutput.split('\n');
  const files: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // status line format: 'M  path/to/file' or '?? path/to/file' or 'A  path/to/file'
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      // Handles rename 'R  old -> new'
      const filePath = parts[parts.length - 1];
      files.push(filePath);
    }
  }

  return Array.from(new Set(files));
}

export function buildFileTree(rootDir: string, currentDir: string = rootDir, depth: number = 0, maxDepth: number = 4): string[] {
  if (depth > maxDepth) return [];
  const results: string[] = [];

  try {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.env.example') {
        if (entry.name === '.github' || entry.name === '.vscode') {
          // allow inspection of select dot-folders
        } else {
          continue;
        }
      }

      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath);

      if (entry.isDirectory()) {
        results.push(relPath + '/');
        const subFiles = buildFileTree(rootDir, fullPath, depth + 1, maxDepth);
        results.push(...subFiles);
      } else if (entry.isFile()) {
        results.push(relPath);
      }
    }
  } catch (err) {
    logger.debug(`Error reading directory ${currentDir}: ${err}`);
  }

  return results;
}

export function gatherWorkspaceContext(cwd: string = process.cwd()): WorkspaceContext {
  const isGit = isInsideGitRepo(cwd);
  const repoRoot = isGit ? getGitRoot(cwd) : cwd;
  const branch = isGit ? getGitBranch(cwd) : undefined;
  const gitStatus = isGit ? getGitStatus(cwd) : '';
  const gitDiff = isGit ? getGitDiff(cwd) : '';
  const recentCommits = isGit ? getRecentCommits(cwd) : [];
  const recentModifiedFiles = getModifiedFilePaths(gitStatus);

  const fileTree = buildFileTree(cwd, cwd, 0, 4);

  // Project Info
  const packageJsonPath = path.join(cwd, 'package.json');
  const tsConfigPath = path.join(cwd, 'tsconfig.json');

  let projectInfo = {
    name: undefined as string | undefined,
    version: undefined as string | undefined,
    hasPackageJson: fs.existsSync(packageJsonPath),
    hasTsConfig: fs.existsSync(tsConfigPath),
    packageJsonSummary: undefined as string | undefined
  };

  if (projectInfo.hasPackageJson) {
    try {
      const rawPkg = fs.readFileSync(packageJsonPath, 'utf8');
      const pkg = JSON.parse(rawPkg);
      projectInfo.name = pkg.name;
      projectInfo.version = pkg.version;

      projectInfo.packageJsonSummary = JSON.stringify({
        name: pkg.name,
        version: pkg.version,
        scripts: pkg.scripts,
        dependencies: pkg.dependencies ? Object.keys(pkg.dependencies) : [],
        devDependencies: pkg.devDependencies ? Object.keys(pkg.devDependencies) : []
      }, null, 2);
    } catch (err) {
      logger.debug(`Could not parse package.json: ${err}`);
    }
  }

  // Collect key file contents
  const keyFileContents: Record<string, string> = {};
  let totalBytes = 0;

  // 1. First add modified files
  for (const relFile of recentModifiedFiles) {
    const fullPath = path.join(cwd, relFile);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const size = fs.statSync(fullPath).size;
      if (size <= MAX_FILE_SIZE_BYTES && (totalBytes + size) <= MAX_TOTAL_CONTENT_BYTES) {
        try {
          keyFileContents[relFile] = fs.readFileSync(fullPath, 'utf8');
          totalBytes += size;
        } catch (err) {
          logger.debug(`Could not read ${relFile}: ${err}`);
        }
      }
    }
  }

  // 2. Add package.json / tsconfig.json if not already added
  const criticalFiles = ['package.json', 'tsconfig.json'];
  for (const file of criticalFiles) {
    if (!keyFileContents[file] && fs.existsSync(path.join(cwd, file))) {
      try {
        const content = fs.readFileSync(path.join(cwd, file), 'utf8');
        keyFileContents[file] = content;
      } catch (err) {
        // ignore
      }
    }
  }

  return {
    cwd,
    repoRoot,
    branch,
    gitStatus,
    gitDiff,
    recentModifiedFiles,
    recentCommits,
    fileTree,
    projectInfo,
    keyFileContents
  };
}

export function formatContextForPrompt(ctx: WorkspaceContext): string {
  const sections: string[] = [];

  sections.push(`### Working Directory & Git Context`);
  sections.push(`- **CWD**: \`${ctx.cwd}\``);
  if (ctx.branch) {
    sections.push(`- **Git Branch**: \`${ctx.branch}\``);
  }

  if (ctx.projectInfo.packageJsonSummary) {
    sections.push(`\n### Project Configuration (package.json summary)\n\`\`\`json\n${ctx.projectInfo.packageJsonSummary}\n\`\`\``);
  }

  if (ctx.gitStatus) {
    sections.push(`\n### Git Status (\`git status --short\`)\n\`\`\`\n${ctx.gitStatus}\n\`\`\``);
  } else {
    sections.push(`\n### Git Status: Clean (no uncommitted changes)`);
  }

  if (ctx.gitDiff) {
    sections.push(`\n### Active Git Diff\n\`\`\`diff\n${ctx.gitDiff}\n\`\`\``);
  }

  if (ctx.recentCommits.length > 0) {
    sections.push(`\n### Recent Git Commits\n\`\`\`\n${ctx.recentCommits.join('\n')}\n\`\`\``);
  }

  if (ctx.fileTree.length > 0) {
    const previewTree = ctx.fileTree.slice(0, 100);
    sections.push(`\n### Workspace File Structure (up to 100 entries)\n\`\`\`\n${previewTree.join('\n')}${ctx.fileTree.length > 100 ? '\n... (more files)' : ''}\n\`\`\``);
  }

  if (Object.keys(ctx.keyFileContents).length > 0) {
    sections.push(`\n### Key File Contents`);
    for (const [relPath, content] of Object.entries(ctx.keyFileContents)) {
      sections.push(`\n#### File: \`${relPath}\`\n\`\`\`\n${content}\n\`\`\``);
    }
  }

  return sections.join('\n');
}
