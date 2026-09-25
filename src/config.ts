import fs from 'fs';
import path from 'path';
import os from 'os';
import dotenv from 'dotenv';
import { logger } from './utils/logger';

export const DEFAULT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_TIMEOUT_MS = 180000; // 3 minutes

export function loadEnvironment(cwd: string = process.cwd()): void {
  const envCandidates = [
    path.join(cwd, '.env'),
    path.join(cwd, '.env.local'),
    path.join(os.homedir(), '.config', 'ag-fallback', '.env'),
    path.join(os.homedir(), '.ag-fallback', '.env'),
    path.join(os.homedir(), '.env'),
  ];

  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath)) {
      try {
        dotenv.config({ path: envPath, override: false });
        logger.debug(`Loaded environment variables from: ${envPath}`);
      } catch (err) {
        logger.debug(`Could not load ${envPath}: ${err}`);
      }
    }
  }
}

export function resolveApiKey(explicitKey?: string): string | undefined {
  if (explicitKey && explicitKey.trim().length > 0) {
    return explicitKey.trim();
  }

  const envKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENAI_API_KEY ||
    process.env.GOOGLE_API_KEY;

  if (envKey && envKey.trim().length > 0) {
    return envKey.trim();
  }

  return undefined;
}

export function resolveModel(explicitModel?: string): string {
  if (explicitModel && explicitModel.trim().length > 0) {
    return explicitModel.trim();
  }

  if (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.trim().length > 0) {
    return process.env.GEMINI_MODEL.trim();
  }

  return DEFAULT_MODEL;
}

export function resolveAgyBinary(explicitBin?: string): string {
  if (explicitBin && explicitBin.trim().length > 0) {
    return explicitBin.trim();
  }

  if (process.env.ANTIGRAVITY_AGENTAPI_EXE && process.env.ANTIGRAVITY_AGENTAPI_EXE.trim().length > 0) {
    return process.env.ANTIGRAVITY_AGENTAPI_EXE.trim();
  }

  return 'agy';
}
