import chalk from 'chalk';

let isVerbose = false;

export function setVerbose(verbose: boolean): void {
  isVerbose = verbose;
}

export function getVerbose(): boolean {
  return isVerbose;
}

export const logger = {
  banner(): void {
    console.log(chalk.bold.cyan('\n╔══════════════════════════════════════════════════════════════════════╗'));
    console.log(chalk.bold.cyan('║  ⚡ ag-fallback: Antigravity-to-Gemini Split Agent Bridge             ║'));
    console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════════════════╝\n'));
  },

  failoverAlert(model: string): void {
    console.log(chalk.bold.yellow('\n' + '─'.repeat(70)));
    console.log(chalk.bold.yellow(' ⚡ [FAILOVER TRIGGERED] Antigravity Quota Exhaustion Detected!'));
    console.log(chalk.bold.cyan(` 🚀 Offloading to Gemini Split Agent Bridge (Brain: ${model})`));
    console.log(chalk.bold.yellow('─'.repeat(70) + '\n'));
  },

  thresholdAlert(reason: string, model: string): void {
    console.log(chalk.bold.yellow('\n' + '─'.repeat(70)));
    console.log(chalk.bold.yellow(` ⚡ [PROACTIVE FAILOVER] Quota Threshold Reached (<= 5% Limit)!`));
    console.log(chalk.yellow(` ℹ  Detail: ${reason}`));
    console.log(chalk.bold.cyan(` 🚀 Seamlessly offloading to Gemini Split Agent Bridge (Brain: ${model})`));
    console.log(chalk.bold.yellow('─'.repeat(70) + '\n'));
  },

  brainHeader(model: string): void {
    console.log(chalk.bold.magenta(`\n🧠 [GEMINI BRAIN] Reasoning and generating execution manifest with ${model}...`));
  },

  actuatorHeader(dryRun: boolean): void {
    const mode = dryRun ? chalk.yellow('[DRY-RUN MODE]') : chalk.green('[LIVE EXECUTION]');
    console.log(chalk.bold.blue(`\n⚙️  [LOCAL ACTUATOR] ${mode} Applying changes to disk & running verifications...\n`));
  },

  info(msg: string): void {
    console.log(chalk.blue('ℹ') + ' ' + msg);
  },

  success(msg: string): void {
    console.log(chalk.green('✔') + ' ' + chalk.bold.green(msg));
  },

  warn(msg: string): void {
    console.log(chalk.yellow('⚠') + ' ' + chalk.yellow(msg));
  },

  error(msg: string, err?: unknown): void {
    console.error(chalk.red('✖') + ' ' + chalk.bold.red(msg));
    if (err && isVerbose) {
      console.error(chalk.dim(err instanceof Error ? err.stack || err.message : String(err)));
    }
  },

  debug(msg: string): void {
    if (isVerbose) {
      console.log(chalk.dim('🔍 [DEBUG] ' + msg));
    }
  },

  step(stepNum: number, total: number, msg: string): void {
    console.log(chalk.cyan(`[${stepNum}/${total}]`) + ' ' + chalk.bold(msg));
  },

  fileAction(action: 'created' | 'updated' | 'dry-run' | 'failed', path: string, details?: string): void {
    switch (action) {
      case 'created':
        console.log(chalk.green('  + [NEW FILE] ') + chalk.bold(path) + (details ? chalk.dim(` (${details})`) : ''));
        break;
      case 'updated':
        console.log(chalk.cyan('  ✎ [UPDATED]  ') + chalk.bold(path) + (details ? chalk.dim(` (${details})`) : ''));
        break;
      case 'dry-run':
        console.log(chalk.yellow('  ? [DRY-RUN]  ') + chalk.bold(path) + (details ? chalk.dim(` (${details})`) : ''));
        break;
      case 'failed':
        console.log(chalk.red('  ✖ [FAILED]   ') + chalk.bold(path) + (details ? chalk.red(` (${details})`) : ''));
        break;
    }
  },

  commandStart(cmd: string): void {
    console.log(chalk.bold.magenta(`\n▶ [EXEC] `) + chalk.cyan.bold(cmd));
  },

  commandSuccess(cmd: string, durationMs: number): void {
    console.log(chalk.green(`✔ [DONE] `) + chalk.dim(`${cmd} (${durationMs}ms)`));
  },

  commandFail(cmd: string, exitCode: number | null, durationMs: number): void {
    console.log(chalk.red(`✖ [FAIL] `) + chalk.red.bold(`${cmd} (exit code: ${exitCode})`) + chalk.dim(` [${durationMs}ms]`));
  }
};
