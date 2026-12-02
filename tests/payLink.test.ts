import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAY_LINK_DAYS, payLinkToken, readPayLink } from '../supabase/functions/_shared/payLink.ts';

const secret = 'cle-de-test';
const shop = '32ad5a82-1111-4222-8333-444455556666';
const now = new Date('2026-12-02T10:00:00Z');

test('lien de paiement : il dit la bonne boutique et la bonne offre', async () => {
  const t = await payLinkToken(secret, shop, 'annual', now);
  assert.deepEqual(await readPayLink(secret, t, now), { businessId: shop, plan: 'annual' });
});

test('lien de paiement : impossible de changer la boutique ou l\'offre, ou de le signer sans la clé', async () => {
  const t = await payLinkToken(secret, shop, 'annual', now);
  assert.equal(await readPayLink(secret, t.replace('.annual.', '.founder.'), now), null);
  assert.equal(await readPayLink(secret, t.replace('32ad5a82', '32ad5a83'), now), null);
  assert.equal(await readPayLink('autre-cle', t, now), null);
  assert.equal(await readPayLink(secret, 'n.importe.quoi.x', now), null);
  assert.equal(await readPayLink(secret, undefined, now), null);
});

test('lien de paiement : valable 30 jours', async () => {
  const t = await payLinkToken(secret, shop, 'monthly', now);
  const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
  assert.ok(await readPayLink(secret, t, later(PAY_LINK_DAYS - 1)));
  assert.equal(await readPayLink(secret, t, later(PAY_LINK_DAYS + 1)), null);
});
