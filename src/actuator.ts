import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { ExecutionManifest, ExecutionResult, FileWriteResult, CommandExecutionResult } from './types';
import { logger } from './utils/logger';
import { computeLineStats, formatDiffPreview } from './utils/diff';

export interface ActuatorOptions {
  cwd?: string;
  dryRun?: boolean;
  skipCommands?: boolean;
  verbose?: boolean;
}

export class LocalActuator {
  private cwd: string;
  private dryRun: boolean;
  private skipCommands: boolean;

  constructor(options: ActuatorOptions = {}) {
    this.cwd = path.resolve(options.cwd || process.cwd());
    this.dryRun = Boolean(options.dryRun);
    this.skipCommands = Boolean(options.skipCommands);
  }

  private isPathSafe(targetPath: string): boolean {
    const resolved = path.resolve(this.cwd, targetPath);
    const resolvedCwd = path.resolve(this.cwd);
    return resolved === resolvedCwd || resolved.startsWith(resolvedCwd + path.sep);
  }

  private writeAtomic(filePath: string, content: string): void {
    const parentDir = path.dirname(filePath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    const tmpFile = path.join(
      parentDir,
      `.ag-tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.tmp`
    );

    try {
      fs.writeFileSync(tmpFile, content, 'utf8');
      fs.renameSync(tmpFile, filePath);
    } catch (err) {
      if (fs.existsSync(tmpFile)) {
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // ignore cleanup error
        }
      }
      throw err;
    }
  }

  public applyFileChanges(manifest: ExecutionManifest): FileWriteResult[] {
    const results: FileWriteResult[] = [];

    for (const file of manifest.files) {
      const relPath = file.path;
      const absPath = path.resolve(this.cwd, relPath);

      if (!this.isPathSafe(relPath)) {
        const errorMsg = `Security violation: Path '${relPath}' escapes workspace root '${this.cwd}'`;
        logger.error(errorMsg);
        results.push({
          path: relPath,
          absolutePath: absPath,
          isNew: false,
          bytesWritten: 0,
          linesAdded: 0,
          linesRemoved: 0,
          success: false,
          error: errorMsg
        });
        continue;
      }

      let oldContent: string | null = null;
      if (fs.existsSync(absPath)) {
        try {
          oldContent = fs.readFileSync(absPath, 'utf8');
        } catch (err) {
          logger.debug(`Could not read existing file for diff ${absPath}: ${err}`);
        }
      }

      const stats = computeLineStats(oldContent, file.content);
      const isNew = stats.isNew;
      const bytes = Buffer.byteLength(file.content, 'utf8');

      if (this.dryRun) {
        logger.fileAction('dry-run', relPath, `+${stats.added} / -${stats.removed} lines, ${bytes} bytes`);
        console.log(formatDiffPreview(relPath, oldContent, file.content) + '\n');
        results.push({
          path: relPath,
          absolutePath: absPath,
          isNew,
          bytesWritten: bytes,
          linesAdded: stats.added,
          linesRemoved: stats.removed,
          success: true
        });
      } else {
        try {
          this.writeAtomic(absPath, file.content);
          const action = isNew ? 'created' : 'updated';
          logger.fileAction(action, relPath, `${bytes} bytes, +${stats.added}/-${stats.removed} lines`);
          results.push({
            path: relPath,
            absolutePath: absPath,
            isNew,
            bytesWritten: bytes,
            linesAdded: stats.added,
            linesRemoved: stats.removed,
            success: true
          });
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          logger.fileAction('failed', relPath, errMsg);
          results.push({
            path: relPath,
            absolutePath: absPath,
            isNew,
            bytesWritten: 0,
            linesAdded: 0,
            linesRemoved: 0,
            success: false,
            error: errMsg
          });
        }
      }
    }

    return results;
  }

  public executeCommands(manifest: ExecutionManifest): CommandExecutionResult[] {
    const results: CommandExecutionResult[] = [];

    if (!manifest.commands || manifest.commands.length === 0) {
      return results;
    }

    for (const cmd of manifest.commands) {
      if (this.dryRun) {
        logger.info(`[DRY-RUN] Planned verification command: ${cmd}`);
        results.push({
          command: cmd,
          exitCode: 0,
          stdout: '',
          stderr: '',
          durationMs: 0,
          success: true
        });
        continue;
      }

      if (this.skipCommands) {
        logger.info(`[SKIPPED] Skipped verification command (--skip-commands): ${cmd}`);
        results.push({
          command: cmd,
          exitCode: 0,
          stdout: '',
          stderr: '',
          durationMs: 0,
          success: true
        });
        continue;
      }

      logger.commandStart(cmd);
      const startTime = Date.now();

      try {
        const proc = spawnSync(cmd, {
          cwd: this.cwd,
          shell: true,
          stdio: 'inherit',
          encoding: 'utf8'
        });

        const durationMs = Date.now() - startTime;
        const exitCode = proc.status;
        const success = exitCode === 0;

        if (success) {
          logger.commandSuccess(cmd, durationMs);
        } else {
          logger.commandFail(cmd, exitCode, durationMs);
        }

        results.push({
          command: cmd,
          exitCode,
          stdout: '',
          stderr: proc.error ? proc.error.message : '',
          durationMs,
          success,
          error: proc.error ? proc.error.message : (exitCode !== 0 ? `Process exited with code ${exitCode}` : undefined)
        });
      } catch (err: any) {
        const durationMs = Date.now() - startTime;
        const errMsg = err?.message || String(err);
        logger.commandFail(cmd, -1, durationMs);
        logger.error(`Execution error: ${errMsg}`);

        results.push({
          command: cmd,
          exitCode: -1,
          stdout: '',
          stderr: errMsg,
          durationMs,
          success: false,
          error: errMsg
        });
      }
    }

    return results;
  }

  public execute(manifest: ExecutionManifest): ExecutionResult {
    const startTime = Date.now();
    logger.actuatorHeader(this.dryRun);

    logger.info(`Summary: ${manifest.summary}`);
    logger.info(`Files to process: ${manifest.files.length}`);
    logger.info(`Commands to run: ${manifest.commands.length}\n`);

    const fileResults = this.applyFileChanges(manifest);
    const commandResults = this.executeCommands(manifest);

    const allFilesSuccess = fileResults.every(f => f.success);
    const allCommandsSuccess = commandResults.every(c => c.success);
    const totalDurationMs = Date.now() - startTime;

    const overallSuccess = allFilesSuccess && allCommandsSuccess;

    if (overallSuccess) {
      if (this.dryRun) {
        logger.success(`[DRY-RUN COMPLETE] Previews generated successfully (${totalDurationMs}ms)`);
      } else {
        logger.success(`[ACTUATOR COMPLETE] All file changes and verifications completed successfully (${totalDurationMs}ms)`);
      }
    } else {
      logger.warn(`[ACTUATOR FINISHED WITH WARNINGS] Some files or commands failed.`);
    }

    return {
      success: overallSuccess,
      manifest,
      files: fileResults,
      commands: commandResults,
      dryRun: this.dryRun,
      totalDurationMs
    };
  }
}
