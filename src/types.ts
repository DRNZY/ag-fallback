/**
 * Types & Contracts for ag-fallback (Antigravity-to-Gemini Split Agent Bridge)
 */

export interface ExecutionFile {
  /** Relative path from workspace root */
  path: string;
  /** Full content of the file */
  content: string;
}

/**
 * Structured Execution Manifest contract returned by Gemini Brain
 */
export interface ExecutionManifest {
  /** Summary of changes made and architectural rationale */
  summary: string;
  /** List of files to create or overwrite with full contents */
  files: ExecutionFile[];
  /** Validation and verification commands to run sequentially */
  commands: string[];
}

export interface WorkspaceContext {
  /** Absolute path to current working directory */
  cwd: string;
  /** Absolute path to repository root if inside git repo */
  repoRoot: string;
  /** Current git branch name if available */
  branch?: string;
  /** Short git status output */
  gitStatus: string;
  /** Active git diff (staged and unstaged) */
  gitDiff: string;
  /** List of relative paths of recently modified files */
  recentModifiedFiles: string[];
  /** Recent git commit messages */
  recentCommits: string[];
  /** Workspace directory tree structure */
  fileTree: string[];
  /** Project metadata overview */
  projectInfo: {
    name?: string;
    version?: string;
    hasPackageJson: boolean;
    hasTsConfig: boolean;
    packageJsonSummary?: string;
  };
  /** Contents of key project files or recently touched files */
  keyFileContents: Record<string, string>;
}

export interface CliOptions {
  /** Task description */
  task?: string;
  /** Direct Split Mode: bypass Antigravity and use Gemini directly */
  split?: boolean;
  /** Dry Run: preview file writes and commands without modifying disk or running commands */
  dryRun?: boolean;
  /** Gemini Model name (default: gemini-2.5-pro) */
  model?: string;
  /** Google / Gemini API key */
  apiKey?: string;
  /** Working directory (defaults to process.cwd()) */
  cwd?: string;
  /** Custom Antigravity CLI binary path */
  agyBin?: string;
  /** Proactive quota threshold percentage (e.g. 5 for 5% remaining) */
  threshold?: number;
  /** Skip running verification commands after file writes */
  skipCommands?: boolean;
  /** Print raw execution manifest JSON */
  raw?: boolean;
  /** Verbose debug logging */
  verbose?: boolean;
}

export interface FileWriteResult {
  path: string;
  absolutePath: string;
  isNew: boolean;
  bytesWritten: number;
  linesAdded: number;
  linesRemoved: number;
  success: boolean;
  error?: string;
}

export interface CommandExecutionResult {
  command: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  success: boolean;
  error?: string;
}

export interface ExecutionResult {
  success: boolean;
  manifest: ExecutionManifest;
  files: FileWriteResult[];
  commands: CommandExecutionResult[];
  dryRun: boolean;
  totalDurationMs: number;
}
