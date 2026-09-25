import { GoogleGenAI, Type } from '@google/genai';
import { ExecutionManifest, WorkspaceContext } from './types';
import { resolveApiKey, resolveModel, DEFAULT_MODEL } from './config';
import { formatContextForPrompt } from './context';
import { logger } from './utils/logger';

const SYSTEM_INSTRUCTION = `You are the Gemini Brain of the Split Agent Bridge (ag-fallback).
You are an expert systems engineer, principal software architect, and coding specialist.
Your task is to take a developer request along with real-time workspace context (git status, diffs, file trees, file contents), reason deeply about the required modifications, and produce a strictly structured JSON Execution Manifest.

Execution Manifest Contract:
{
  "summary": "Concise summary of changes and rationale",
  "files": [
    {
      "path": "path/to/file.ts",
      "content": "Full, complete, updated content of the file"
    }
  ],
  "commands": [
    "npm run test",
    "npm run build"
  ]
}

CRITICAL RULES:
1. ALWAYS provide the FULL, complete content for every file in the "files" array. NEVER use placeholders such as "// ... rest of code remains the same" or "// existing implementation".
2. File paths MUST be relative to the workspace root (e.g. "src/index.ts", "package.json"). Do NOT use absolute paths.
3. In the "commands" array, provide ONLY safe, necessary verification and build commands relevant to the workspace (e.g. "npm test", "npm run build", "tsc --noEmit", "cargo test", "pytest").
4. NEVER include destructive commands (e.g. "rm -rf /", "git reset --hard", "git push --force").
5. Return ONLY the valid JSON object conforming to the schema.`;

export function cleanJsonOutput(raw: string): string {
  let cleaned = raw.trim();

  // Strip markdown code fences if present (```json ... ``` or ``` ...)
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/, '');
  }

  return cleaned.trim();
}

export function validateAndSanitizeManifest(parsed: any): ExecutionManifest {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Manifest response is not a valid JSON object.');
  }

  const summary = typeof parsed.summary === 'string' ? parsed.summary : 'Applied code modifications';
  const rawFiles = Array.isArray(parsed.files) ? parsed.files : [];
  const rawCommands = Array.isArray(parsed.commands) ? parsed.commands : [];

  const files = rawFiles
    .filter((f: any) => f && typeof f.path === 'string' && typeof f.content === 'string')
    .map((f: any) => ({
      // Normalize path (strip leading slashes or './')
      path: f.path.replace(/^[./\\]+/, '').trim(),
      content: f.content
    }));

  const commands = rawCommands
    .filter((c: any) => typeof c === 'string' && c.trim().length > 0)
    .map((c: any) => c.trim());

  return {
    summary,
    files,
    commands
  };
}

export interface BrainOptions {
  model?: string;
  apiKey?: string;
  verbose?: boolean;
}

export class GeminiBrain {
  private client: GoogleGenAI;
  private model: string;

  constructor(options: BrainOptions = {}) {
    const key = resolveApiKey(options.apiKey);
    if (!key) {
      throw new Error(
        'Gemini API Key not found. Please provide it via:\n' +
        '  - Environment: GEMINI_API_KEY, GOOGLE_GENAI_API_KEY, or GOOGLE_API_KEY\n' +
        '  - Flag: ag-fallback --api-key <YOUR_KEY>\n' +
        '  - File: .env in current directory or ~/.config/ag-fallback/.env'
      );
    }

    this.model = resolveModel(options.model || DEFAULT_MODEL);
    this.client = new GoogleGenAI({ apiKey: key });
  }

  async generateManifest(task: string, context: WorkspaceContext): Promise<ExecutionManifest> {
    const contextPrompt = formatContextForPrompt(context);

    const userPrompt = `TASK:
${task}

WORKSPACE CONTEXT:
${contextPrompt}

Please produce the Execution Manifest JSON adhering strictly to the contract.`;

    logger.debug(`Sending prompt to Gemini Brain (${this.model})...`);

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: userPrompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Concise summary of changes and rationale'
            },
            files: {
              type: Type.ARRAY,
              description: 'List of files to write with complete contents',
              items: {
                type: Type.OBJECT,
                properties: {
                  path: {
                    type: Type.STRING,
                    description: 'Relative path to file'
                  },
                  content: {
                    type: Type.STRING,
                    description: 'Full complete content of the file'
                  }
                },
                required: ['path', 'content']
              }
            },
            commands: {
              type: Type.ARRAY,
              description: 'Verification and validation shell commands to execute',
              items: {
                type: Type.STRING
              }
            }
          },
          required: ['summary', 'files', 'commands']
        }
      }
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error('Empty response received from Gemini Brain.');
    }

    logger.debug(`Received raw response from Gemini Brain: ${responseText.slice(0, 300)}...`);

    const cleanedJson = cleanJsonOutput(responseText);
    let parsed: any;

    try {
      parsed = JSON.parse(cleanedJson);
    } catch (err) {
      logger.error('Failed to parse Gemini Brain JSON response:\n' + responseText);
      throw new Error(`Invalid JSON returned by Gemini Brain: ${err}`);
    }

    const manifest = validateAndSanitizeManifest(parsed);
    return manifest;
  }
}
