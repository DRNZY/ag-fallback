# ag-fallback

A CLI and runtime bridge connecting Antigravity and Google Gemini for fallback agent execution.

When Antigravity encounters quota limits, `ag-fallback` intercepts execution, offloads reasoning to Gemini (`gemini-2.5-pro` via `@google/genai`), receives a structured JSON execution manifest, applies file changes atomically, and runs validation commands locally.

---

## Features

- Automatic quota failover: monitors Antigravity execution and detects `RESOURCE_EXHAUSTED` or rate limit errors to fail over without losing task context.
- Direct split mode (`--split`): bypasses Antigravity reasoning to run Gemini directly with the local actuator.
- Dry run preview (`--dry-run`): previews proposed file writes, diffs, and verification commands without writing to disk.
- Context gathering: collects `git status`, active diffs, recently modified files, directory tree structure, and project configuration files.
- Atomic file writes: writes files through temporary staging files and atomic renames (`fs.renameSync`) within workspace root boundaries.
- Sequential command execution: runs verification and test commands with streaming output.
- Credential resolution: loads API keys from environment variables (`GEMINI_API_KEY`, `GOOGLE_GENAI_API_KEY`, `GOOGLE_API_KEY`), `.env` files, or CLI flags.

---

## Installation

From the project directory:

```bash
./scripts/install.sh
```

Or manually:

```bash
npm install
npm run build
chmod +x dist/bin/ag-fallback.js
ln -sf "$(pwd)/dist/bin/ag-fallback.js" "$HOME/.local/bin/ag-fallback"
```

Verify the installation:

```bash
ag-fallback --help
```

---

## Usage

### 1. Default mode (auto-failover)

```bash
ag-fallback "Add a retry helper with exponential backoff to src/utils.ts"
```

### 2. Direct split mode

```bash
ag-fallback --split "Refactor the database connection pool in src/db.ts"
```

### 3. Dry run preview

```bash
ag-fallback --dry-run "Update user auth schema to add 2FA"
```

### 4. Custom model selection

```bash
ag-fallback --split --model gemini-2.5-flash "Fix TypeScript typing errors in src/types.ts"
```

### 5. Skip verification commands

```bash
ag-fallback --split --skip-commands "Update documentation in README.md"
```

---

## CLI options

| Flag | Description | Default |
|------|-------------|---------|
| `-s, --split` | Direct split mode using Gemini Brain | `false` |
| `-d, --dry-run` | Preview file changes without writing to disk | `false` |
| `-m, --model <model>` | Gemini model name | `gemini-2.5-pro` |
| `-k, --api-key <key>` | Google Gemini API key | Environment / `.env` |
| `-C, --cwd <path>` | Target workspace directory | Current working directory |
| `--skip-commands` | Apply file changes but skip verification commands | `false` |
| `--agy-bin <path>` | Antigravity CLI binary path | `agy` or `$ANTIGRAVITY_AGENTAPI_EXE` |
| `--raw` | Output raw JSON execution manifest | `false` |
| `-v, --verbose` | Enable debug logging | `false` |
| `-V, --version` | Display version number | `1.0.0` |
| `-h, --help` | Display help screen | |

---

## Execution manifest schema

```json
{
  "summary": "Brief summary of changes and rationale",
  "files": [
    {
      "path": "src/utils/retry.ts",
      "content": "export async function retry<T>(...) { ... }"
    }
  ],
  "commands": [
    "npm run test",
    "npm run build"
  ]
}
```

---

## Testing

Run the test suite:

```bash
npm test
```

---

## License

MIT
