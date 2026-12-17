import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, phoneError } from '../src/lib/phone.ts';

test('le numéro est rangé au format français lisible', () => {
  assert.equal(normalizePhone('0612345678'), '06 12 34 56 78');
  assert.equal(normalizePhone(' 06.12.34.56.78 '), '06 12 34 56 78');
  assert.equal(normalizePhone('+33 6 12 34 56 78'), '06 12 34 56 78');
  assert.equal(normalizePhone('+33 (0)4 42 00 00 00'), '04 42 00 00 00');
  assert.equal(normalizePhone('+32 470 12 34 56'), '+32470123456');
});

test('un numéro incomplet est refusé ; le format seul ne juge pas un champ vide', () => {
  assert.equal(normalizePhone('06 12 34'), null);
  assert.equal(normalizePhone('appelez-moi'), null);
  assert.equal(phoneError(''), '');
  assert.equal(phoneError('   '), '');
  assert.notEqual(phoneError('0612'), '');
  assert.equal(phoneError('06 12 34 56 78'), '');
});
