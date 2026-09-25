import test from 'node:test';
import assert from 'node:assert';
import { isQuotaExhaustion } from '../src/interceptor';

test('Interceptor - detects quota exhaustion strings', () => {
  assert.strictEqual(isQuotaExhaustion('Error: RESOURCE_EXHAUSTED: Quota exceeded for model'), true);
  assert.strictEqual(isQuotaExhaustion('HTTP 429 Too Many Requests'), true);
  assert.strictEqual(isQuotaExhaustion('You have reached your rate limit for today'), true);
  assert.strictEqual(isQuotaExhaustion('Capacity exceeded on backend'), true);
  assert.strictEqual(isQuotaExhaustion('You have exceeded your current quota, please check your plan'), true);
  assert.strictEqual(isQuotaExhaustion('Out of quota'), true);
});

test('Interceptor - does not falsely trigger on normal errors', () => {
  assert.strictEqual(isQuotaExhaustion('TypeError: Cannot read properties of undefined'), false);
  assert.strictEqual(isQuotaExhaustion('SyntaxError: Unexpected token < in JSON at position 0'), false);
  assert.strictEqual(isQuotaExhaustion('All tests passed successfully!'), false);
});
