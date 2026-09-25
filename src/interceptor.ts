import { spawn } from 'child_process';
import { resolveAgyBinary } from './config';
import { evaluateQuotaThreshold, DEFAULT_QUOTA_THRESHOLD_PERCENT } from './quota';
import { logger } from './utils/logger';

export interface InterceptorOptions {
  agyBin?: string;
  cwd?: string;
  effort?: string;
  threshold?: number;
  verbose?: boolean;
}

export interface InterceptorResult {
  shouldFailover: boolean;
  reason?: 'quota_exhausted' | 'quota_threshold_reached' | 'agy_not_found' | 'user_requested';
  detail?: string;
  success: boolean;
  exitCode: number | null;
  output: string;
}

const QUOTA_EXHAUSTION_PATTERNS = [
  /resource_exhausted/i,
  /\bquota\b/i,
  /rate\s*limit/i,
  /\b429\b/,
  /usage\s*limit/i,
  /capacity\s*exceeded/i,
  /credit\s*limit/i,
  /exhausted/i,
  /too\s*many\s*requests/i,
  /insufficient_quota/i,
  /exceeded\s*your\s*current\s*quota/i,
  /out\s*of\s*quota/i
];

export function isQuotaExhaustion(text: string): boolean {
  if (!text) return false;
  return QUOTA_EXHAUSTION_PATTERNS.some(pattern => pattern.test(text));
}

export class AntigravityInterceptor {
  private agyBin: string;
  private cwd: string;
  private effort?: string;
  private threshold: number;

  constructor(options: InterceptorOptions = {}) {
    this.agyBin = resolveAgyBinary(options.agyBin);
    this.cwd = options.cwd || process.cwd();
    this.effort = options.effort;
    this.threshold = options.threshold ?? DEFAULT_QUOTA_THRESHOLD_PERCENT;
  }

  async runWithAntigravity(task: string): Promise<InterceptorResult> {
    logger.info(`Starting Antigravity CLI (${this.agyBin}) [Proactive Threshold: <= ${this.threshold}% quota remaining]`);
    logger.info(`Task: "${task.length > 60 ? task.slice(0, 57) + '...' : task}"`);

    const args: string[] = ['--print', task];
    if (this.effort) {
      args.push('--effort', this.effort);
    }

    return new Promise<InterceptorResult>((resolve) => {
      let accumulatedOutput = '';
      let failoverTriggered = false;
      let failoverReason: 'quota_exhausted' | 'quota_threshold_reached' = 'quota_exhausted';
      let failoverDetail = '';

      let child: ReturnType<typeof spawn>;

      try {
        child = spawn(this.agyBin, args, {
          cwd: this.cwd,
          stdio: ['inherit', 'pipe', 'pipe'],
          env: process.env
        });
      } catch (err: any) {
        if (err.code === 'ENOENT') {
          logger.warn(`Antigravity binary '${this.agyBin}' not found. Seamlessly offloading to Gemini Brain...`);
          return resolve({
            shouldFailover: true,
            reason: 'agy_not_found',
            success: false,
            exitCode: 127,
            output: ''
          });
        }
        logger.error(`Failed to launch Antigravity: ${err.message}`);
        return resolve({
          shouldFailover: false,
          success: false,
          exitCode: 1,
          output: err.message
        });
      }

      const handleData = (chunk: Buffer) => {
        const text = chunk.toString();
        accumulatedOutput += text;
        process.stdout.write(text);

        if (!failoverTriggered) {
          // Check proactive 5% threshold first
          const thresholdEval = evaluateQuotaThreshold(text, this.threshold);
          if (thresholdEval.shouldTrigger) {
            failoverTriggered = true;
            failoverReason = 'quota_threshold_reached';
            failoverDetail = thresholdEval.reason || `Quota dropped to <= ${this.threshold}%`;
            logger.debug(`Proactive threshold detected: ${failoverDetail}`);
            try { child.kill('SIGTERM'); } catch {}
            return;
          }

          // Check hard exhaustion
          if (isQuotaExhaustion(text)) {
            failoverTriggered = true;
            failoverReason = 'quota_exhausted';
            failoverDetail = 'Hard quota exhaustion or 429 rate limit reached';
            logger.debug('Detected hard quota exhaustion pattern in streaming output.');
            try { child.kill('SIGTERM'); } catch {}
          }
        }
      };

      child.stdout?.on('data', handleData);
      child.stderr?.on('data', handleData);

      child.on('error', (err: any) => {
        if (err.code === 'ENOENT') {
          logger.warn(`Antigravity executable '${this.agyBin}' not found in PATH.`);
          return resolve({
            shouldFailover: true,
            reason: 'agy_not_found',
            success: false,
            exitCode: 127,
            output: accumulatedOutput
          });
        }
        logger.error(`Antigravity process error: ${err.message}`);
        return resolve({
          shouldFailover: false,
          success: false,
          exitCode: 1,
          output: accumulatedOutput
        });
      });

      child.on('close', (exitCode) => {
        if (failoverTriggered) {
          return resolve({
            shouldFailover: true,
            reason: failoverReason,
            detail: failoverDetail,
            success: false,
            exitCode,
            output: accumulatedOutput
          });
        }

        // Post-execution evaluation of accumulated output
        const postThresholdEval = evaluateQuotaThreshold(accumulatedOutput, this.threshold);
        if (postThresholdEval.shouldTrigger) {
          return resolve({
            shouldFailover: true,
            reason: 'quota_threshold_reached',
            detail: postThresholdEval.reason,
            success: false,
            exitCode,
            output: accumulatedOutput
          });
        }

        const hasQuotaError = isQuotaExhaustion(accumulatedOutput);
        if (exitCode !== 0 && hasQuotaError) {
          return resolve({
            shouldFailover: true,
            reason: 'quota_exhausted',
            detail: 'Exited with error and quota exhaustion patterns',
            success: false,
            exitCode,
            output: accumulatedOutput
          });
        }

        if (exitCode === 0) {
          return resolve({
            shouldFailover: false,
            success: true,
            exitCode: 0,
            output: accumulatedOutput
          });
        }

        // Non-zero exit without quota keywords
        logger.warn(`Antigravity exited with code ${exitCode}.`);
        return resolve({
          shouldFailover: false,
          success: false,
          exitCode,
          output: accumulatedOutput
        });
      });
    });
  }
}
