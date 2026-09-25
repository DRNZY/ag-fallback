#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "⚡ Installing ag-fallback (Antigravity-to-Gemini Split Agent Bridge)..."

cd "$PROJECT_ROOT"

# 1. Install dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "📦 Installing dependencies..."
  npm install
fi

# 2. Build TypeScript
echo "🔨 Compiling TypeScript..."
npm run build

# 3. Ensure executable permissions
chmod +x "$PROJECT_ROOT/dist/bin/ag-fallback.js"

# 4. Link globally
mkdir -p "$HOME/.local/bin"
ln -sf "$PROJECT_ROOT/dist/bin/ag-fallback.js" "$HOME/.local/bin/ag-fallback"

if command -v bun &> /dev/null; then
  mkdir -p "$HOME/.bun/bin"
  ln -sf "$PROJECT_ROOT/dist/bin/ag-fallback.js" "$HOME/.bun/bin/ag-fallback"
fi

echo "✔ Successfully linked ag-fallback to ~/.local/bin/ag-fallback"
echo "✔ Verification: $(command -v ag-fallback || echo 'ag-fallback linked in ~/.local/bin')"
echo ""
echo "🚀 ag-fallback is ready to use!"
