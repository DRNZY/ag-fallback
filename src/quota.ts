/**
 * Quota & Threshold Monitor for Antigravity & ag-fallback
 */

export interface QuotaEvaluation {
  shouldTrigger: boolean;
  reason?: string;
  remainingPercent?: number;
}

export const DEFAULT_QUOTA_THRESHOLD_PERCENT = 5; // Trigger when remaining quota <= 5% (or usage >= 95%)

const REMAINING_PERCENT_PATTERNS = [
  // "5-hour limit: 4% remaining" or "weekly limit remaining: 3%"
  /(?:5[- ]?hour|5h|hourly|weekly|week|daily)?\s*(?:limit|quota)?\s*(?:remaining|left|available)[^0-9]*([0-9]+(?:\.[0-9]+)?)\s*%/i,
  // "4% remaining on 5-hour limit" or "4% of weekly quota remaining"
  /([0-9]+(?:\.[0-9]+)?)\s*%\s*(?:of\s+[^%]+)?(?:remaining|left|available)/i,
  // "quota is at 4% remaining" or "quota below 5%"
  /quota\s*(?:is\s*at|below|remaining|left)\s*([0-9]+(?:\.[0-9]+)?)\s*%/i,
];

const USAGE_PERCENT_PATTERNS = [
  // "96% of weekly quota used" or "95% quota used" or "95% consumed"
  /([0-9]+(?:\.[0-9]+)?)\s*%\s*(?:of\s+[^%]+)?(?:used|usage|consumed|reached|depleted)/i,
  // "5-hour limit: 95% consumed"
  /(?:5[- ]?hour|5h|hourly|weekly|week|daily)?\s*(?:limit|quota)?\s*(?:used|consumed|reached|usage)[^0-9]*([0-9]+(?:\.[0-9]+)?)\s*%/i,
];

const EXPLICIT_LOW_QUOTA_KEYWORDS = [
  /low\s*quota\s*warning/i,
  /near\s*(?:weekly|5[- ]?hour|quota)\s*limit/i,
  /approaching\s*(?:weekly|5[- ]?hour|quota)\s*limit/i,
  /quota\s*threshold\s*exceeded/i,
  /quota\s*(?:nearly|almost)\s*depleted/i
];

export function evaluateQuotaThreshold(
  text: string,
  thresholdPercent: number = DEFAULT_QUOTA_THRESHOLD_PERCENT
): QuotaEvaluation {
  if (!text) {
    return { shouldTrigger: false };
  }

  // 1. Check remaining percentage patterns
  for (const pattern of REMAINING_PERCENT_PATTERNS) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const percent = parseFloat(match[1]);
      if (!isNaN(percent) && percent <= thresholdPercent) {
        return {
          shouldTrigger: true,
          remainingPercent: percent,
          reason: `Remaining quota (${percent}%) is at or below the ${thresholdPercent}% threshold`
        };
      }
    }
  }

  // 2. Check usage percentage patterns (usage >= 100 - threshold)
  const usageThreshold = 100 - thresholdPercent;
  for (const pattern of USAGE_PERCENT_PATTERNS) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const usedPercent = parseFloat(match[1]);
      if (!isNaN(usedPercent) && usedPercent >= usageThreshold) {
        const remaining = Math.max(0, 100 - usedPercent);
        return {
          shouldTrigger: true,
          remainingPercent: remaining,
          reason: `Quota usage (${usedPercent}%) reached or exceeded ${usageThreshold}% (${remaining}% remaining)`
        };
      }
    }
  }

  // 3. Check explicit warning phrases
  for (const pattern of EXPLICIT_LOW_QUOTA_KEYWORDS) {
    if (pattern.test(text)) {
      return {
        shouldTrigger: true,
        reason: `Detected proactive low quota warning: "${text.match(pattern)?.[0]}"`
      };
    }
  }

  return { shouldTrigger: false };
}
