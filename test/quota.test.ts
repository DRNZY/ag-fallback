import test from 'node:test';
import assert from 'node:assert';
import { evaluateQuotaThreshold } from '../src/quota';

test('Quota Monitor - triggers on <= 5% remaining quota', () => {
  const text1 = '5-hour limit: 4% remaining';
  const eval1 = evaluateQuotaThreshold(text1, 5);
  assert.strictEqual(eval1.shouldTrigger, true);
  assert.strictEqual(eval1.remainingPercent, 4);

  const text2 = 'Weekly quota: 3.5% remaining';
  const eval2 = evaluateQuotaThreshold(text2, 5);
  assert.strictEqual(eval2.shouldTrigger, true);
  assert.strictEqual(eval2.remainingPercent, 3.5);

  const text3 = 'Quota is at 5% remaining';
  const eval3 = evaluateQuotaThreshold(text3, 5);
  assert.strictEqual(eval3.shouldTrigger, true);
  assert.strictEqual(eval3.remainingPercent, 5);
});

test('Quota Monitor - does not trigger when quota is above threshold', () => {
  const text1 = '5-hour limit: 15% remaining';
  const eval1 = evaluateQuotaThreshold(text1, 5);
  assert.strictEqual(eval1.shouldTrigger, false);

  const text2 = 'Weekly quota: 82% remaining';
  const eval2 = evaluateQuotaThreshold(text2, 5);
  assert.strictEqual(eval2.shouldTrigger, false);
});

test('Quota Monitor - triggers on >= 95% quota usage', () => {
  const text = '96% of weekly quota used';
  const evalResult = evaluateQuotaThreshold(text, 5);
  assert.strictEqual(evalResult.shouldTrigger, true);
  assert.strictEqual(evalResult.remainingPercent, 4);
});

test('Quota Monitor - triggers on explicit low quota warnings', () => {
  const text = 'WARNING: Near 5-hour limit for current session';
  const evalResult = evaluateQuotaThreshold(text, 5);
  assert.strictEqual(evalResult.shouldTrigger, true);
});
