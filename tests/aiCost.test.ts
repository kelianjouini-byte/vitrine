import { test } from 'node:test';
import assert from 'node:assert/strict';
import { costUsd, priceOf, priceTable, usageFromGemini, usageFromOpenAI, DEFAULT_PRICES } from '../supabase/functions/_shared/aiCost.ts';

test('coût d\'un appel Gemini payant', () => {
  const t = priceTable(undefined);
  // 2 000 tokens lus à 1,50 $ + 500 écrits à 7,50 $ (par million).
  const c = costUsd({ provider: 'gemini', model: 'gemini-3.8-flash', tokensIn: 2000, tokensOut: 500 }, t)!;
  assert.ok(Math.abs(c - (2000 * 1.5 + 500 * 7.5) / 1e6) < 1e-12);
});

test('Groq gratuit = 0, modèle inconnu = null, variante de nom reconnue', () => {
  const t = priceTable(undefined);
  assert.equal(costUsd({ provider: 'groq', model: 'qwen/qwen3.8-27b', tokensIn: 5000, tokensOut: 900 }, t), 0);
  assert.equal(costUsd({ provider: 'openai', model: 'gpt-9', tokensIn: 10, tokensOut: 10 }, t), null);
  assert.deepEqual(priceOf('models/gemini-3.5-flash-lite-001', 'gemini', t), DEFAULT_PRICES['gemini-3.5-flash-lite']);
  // « gemini-3.5-flash-lite » ne doit pas prendre le prix de « gemini-3.5-flash ».
  assert.deepEqual(priceOf('gemini-3.5-flash-lite', 'gemini', t), [0.3, 2.5]);
});

test('le secret AI_PRICES corrige les prix, un secret mal écrit est ignoré', () => {
  const t = priceTable('{"gemini-3.8-flash": [0.75, 3.75], "gpt-9": [2, 8], "mauvais": [1]}');
  assert.deepEqual(t['gemini-3.8-flash'], [0.75, 3.75]);
  assert.deepEqual(t['gpt-9'], [2, 8]);
  assert.equal(t['mauvais'], undefined);
  assert.deepEqual(priceTable('pas du json'), priceTable(undefined));
});

test('tokens lus dans les réponses (réflexion de Gemini comptée comme écrite)', () => {
  assert.deepEqual(usageFromOpenAI({ prompt_tokens: 1200, completion_tokens: 300, total_tokens: 2100 }), { tokensIn: 1200, tokensOut: 900 });
  assert.deepEqual(usageFromOpenAI({ prompt_tokens: 100, completion_tokens: 50 }), { tokensIn: 100, tokensOut: 50 });
  assert.equal(usageFromOpenAI(undefined), null);
  assert.deepEqual(usageFromGemini({ promptTokenCount: 80, toolUsePromptTokenCount: 400, candidatesTokenCount: 60, thoughtsTokenCount: 200 }), { tokensIn: 480, tokensOut: 260 });
});
