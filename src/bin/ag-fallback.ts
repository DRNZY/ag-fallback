#!/usr/bin/env node

import { Command } from 'commander';
import { runAgFallback } from '../index';
import { logger } from '../utils/logger';
import { DEFAULT_MODEL } from '../config';
import { DEFAULT_QUOTA_THRESHOLD_PERCENT } from '../quota';

const program = new Command();

program
  .name('ag-fallback')
  .description('⚡ Antigravity-to-Gemini Split Agent Bridge — Seamless failover and actuator for agentic coding')
  .version('1.0.0')
  .argument('[task...]', 'Task description to execute')
  .option('-s, --split', 'Direct Split Mode: Bypass Antigravity reasoning; use Gemini Brain + Local Actuator directly')
  .option('-d, --dry-run', 'Dry Run: Preview file changes and verification commands without writing to disk or running commands')
  .option('-m, --model <model>', `Gemini Brain model to use (default: ${DEFAULT_MODEL})`, DEFAULT_MODEL)
  .option('-k, --api-key <key>', 'Google Gemini API key (or set GEMINI_API_KEY / GOOGLE_API_KEY environment variable)')
  .option('-C, --cwd <path>', 'Target workspace directory (defaults to current working directory)', process.cwd())
  .option('-t, --threshold <percent>', `Proactive quota failover threshold % remaining (default: ${DEFAULT_QUOTA_THRESHOLD_PERCENT}%)`, String(DEFAULT_QUOTA_THRESHOLD_PERCENT))
  .option('--skip-commands', 'Apply file changes to disk but skip executing verification commands')
  .option('--agy-bin <path>', 'Custom path to Antigravity CLI executable')
  .option('--raw', 'Output the raw JSON execution manifest from Gemini Brain')
  .option('-v, --verbose', 'Enable verbose logging output')
  .addHelpText('after', `
${'\x1b[36m'}Examples:${'\x1b[0m'}
  ${'\x1b[32m'}$ ag-fallback "Add a robust retry helper with exponential backoff"${'\x1b[0m'}
      Runs Antigravity; auto-fails over to Gemini Brain when quota drops to <= 5% or exhausts.

  ${'\x1b[32m'}$ ag-fallback --threshold 10 "Refactor authentication flow"${'\x1b[0m'}
      Proactively fails over when quota reaches <= 10% remaining.

  ${'\x1b[32m'}$ ag-fallback --split "Refactor the database connection pool"${'\x1b[0m'}
      Direct Split Mode: offloads directly to Gemini Brain and writes files locally.

  ${'\x1b[32m'}$ ag-fallback --dry-run "Update the user auth schema to add 2FA"${'\x1b[0m'}
      Previews planned file modifications, line diffs, and verification commands.
`)
  .action(async (taskArgs: string[], options) => {
    const task = taskArgs && taskArgs.length > 0 ? taskArgs.join(' ') : options.task;

    if (!task) {
      logger.banner();
      logger.error('No task specified. Please provide a task description.');
      console.log('Usage: ag-fallback [options] "Task description"');
      console.log('Run ag-fallback --help for full options.\n');
      process.exit(1);
    }

    try {
      logger.banner();
      const parsedThreshold = options.threshold ? parseFloat(options.threshold) : DEFAULT_QUOTA_THRESHOLD_PERCENT;

      const result = await runAgFallback({
        task,
        split: options.split,
        dryRun: options.dryRun,
        model: options.model,
        apiKey: options.apiKey,
        cwd: options.cwd,
        threshold: !isNaN(parsedThreshold) ? parsedThreshold : DEFAULT_QUOTA_THRESHOLD_PERCENT,
        skipCommands: options.skipCommands,
        agyBin: options.agyBin,
        raw: options.raw,
        verbose: options.verbose
      });

      if (result && !result.success) {
        process.exit(1);
      }

      process.exit(0);
    } catch (err: any) {
      logger.error(`Execution failed: ${err?.message || String(err)}`, err);
      process.exit(1);
    }
  });

program.parse(process.argv);
