import chalk from 'chalk';

export interface DiffStats {
  added: number;
  removed: number;
  isNew: boolean;
}

export function computeLineStats(oldContent: string | null, newContent: string): DiffStats {
  if (oldContent === null) {
    const lines = newContent.split('\n').length;
    return { added: lines, removed: 0, isNew: true };
  }

  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  // Simple and fast line diff counter
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  let added = 0;
  for (const line of newLines) {
    if (!oldSet.has(line)) added++;
  }

  let removed = 0;
  for (const line of oldLines) {
    if (!newSet.has(line)) removed++;
  }

  return { added, removed, isNew: false };
}

export function formatDiffPreview(filePath: string, oldContent: string | null, newContent: string, maxPreviewLines = 15): string {
  const stats = computeLineStats(oldContent, newContent);
  const out: string[] = [];

  const statusBadge = stats.isNew ? chalk.green('NEW') : chalk.cyan('MODIFIED');
  out.push(`${chalk.bold(filePath)} [${statusBadge}] ${chalk.green(`+${stats.added}`)} ${chalk.red(`-${stats.removed}`)}`);

  const newLines = newContent.split('\n');
  const preview = newLines.slice(0, maxPreviewLines);

  for (let i = 0; i < preview.length; i++) {
    const lineNum = chalk.dim((i + 1).toString().padStart(4, ' ') + ' | ');
    out.push(lineNum + chalk.white(preview[i]));
  }

  if (newLines.length > maxPreviewLines) {
    out.push(chalk.dim(`     ... (${newLines.length - maxPreviewLines} more lines)`));
  }

  return out.join('\n');
}
