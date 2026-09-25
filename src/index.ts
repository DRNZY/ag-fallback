import { CliOptions, ExecutionResult, ExecutionManifest, WorkspaceContext } from './types';
import { loadEnvironment, resolveModel, DEFAULT_MODEL } from './config';
import { gatherWorkspaceContext } from './context';
import { GeminiBrain } from './brain';
import { LocalActuator } from './actuator';
import { AntigravityInterceptor } from './interceptor';
import { logger, setVerbose } from './utils/logger';

export * from './types';
export * from './config';
export * from './context';
export * from './brain';
export * from './actuator';
export * from './interceptor';
export * from './quota';
export * from './utils/logger';
export * from './utils/diff';

export async function runAgFallback(options: CliOptions): Promise<ExecutionResult | null> {
  const cwd = options.cwd || process.cwd();
  loadEnvironment(cwd);

  if (options.verbose) {
    setVerbose(true);
  }

  const task = options.task?.trim();
  if (!task) {
    throw new Error('Task description is required.');
  }

  const model = resolveModel(options.model || DEFAULT_MODEL);

  // Direct Split Mode (--split) or Dry Run (--dry-run)
  if (options.split || options.dryRun) {
    if (options.dryRun) {
      logger.info('Dry run requested: Offloading directly to Gemini Brain & Actuator preview.');
    } else {
      logger.info('Direct Split Mode active: Offloading directly to Gemini Brain.');
    }

    return await executeGeminiBridge(task, cwd, options, model);
  }

  // Default Interceptor Mode: Run Antigravity and fail over on quota exhaustion or threshold
  logger.info('Executing in Default Interceptor Mode (Antigravity with Auto-Failover)...');
  const interceptor = new AntigravityInterceptor({
    agyBin: options.agyBin,
    cwd,
    threshold: options.threshold,
    verbose: options.verbose
  });

  const interceptResult = await interceptor.runWithAntigravity(task);

  if (interceptResult.shouldFailover) {
    if (interceptResult.reason === 'quota_threshold_reached') {
      logger.thresholdAlert(interceptResult.detail || 'Weekly / 5-hour quota reached <= 5% threshold', model);
    } else {
      logger.failoverAlert(model);
    }
    return await executeGeminiBridge(task, cwd, options, model);
  }

  if (interceptResult.success) {
    logger.success('Antigravity completed the task successfully.');
    return null;
  }

  // Non-quota failure
  logger.warn('Antigravity execution finished with an error. Attempting failover to Gemini Brain...');
  return await executeGeminiBridge(task, cwd, options, model);
}

async function executeGeminiBridge(
  task: string,
  cwd: string,
  options: CliOptions,
  model: string
): Promise<ExecutionResult> {
  // 1. Gather Workspace Context
  logger.info('Packaging workspace context (git status, diffs, file tree, configs)...');
  const context: WorkspaceContext = gatherWorkspaceContext(cwd);
  logger.debug(`Context gathered: ${context.fileTree.length} files found, ${context.recentModifiedFiles.length} modified files.`);

  // 2. Query Gemini Brain
  logger.brainHeader(model);
  const brain = new GeminiBrain({
    model,
    apiKey: options.apiKey,
    verbose: options.verbose
  });

  const manifest: ExecutionManifest = await brain.generateManifest(task, context);

  if (options.raw) {
    console.log('\n--- RAW EXECUTION MANIFEST ---');
    console.log(JSON.stringify(manifest, null, 2));
    console.log('-------------------------------\n');
  }

  // 3. Execute via Local Actuator
  const actuator = new LocalActuator({
    cwd,
    dryRun: options.dryRun,
    skipCommands: options.skipCommands,
    verbose: options.verbose
  });

  return actuator.execute(manifest);
}
