import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noelVariant, seasonFor, SEASONS, type SeasonId } from '../src/lib/seasons.ts';
import { seasonItems } from '../src/lib/seasonArt.ts';
import { blackFriday, easterSunday, fathersDay, mothersDay } from '../src/lib/events.ts';

const dates = (y: number) => ({ easter: easterSunday(y), mothers: mothersDay(y), fathers: fathersDay(y), blackFriday: blackFriday(y) });
const on = (y: number, m: number, d: number) => seasonFor(new Date(y, m - 1, d), dates)?.id ?? null;

test('Le bon thème selon la date', () => {
  assert.equal(on(2026, 12, 1), 'noel');
  assert.equal(on(2026, 12, 26), 'noel');
  assert.equal(on(2026, 12, 27), 'nouvel-an');
  assert.equal(on(2027, 1, 6), 'nouvel-an');
  assert.equal(on(2027, 1, 7), null);
  assert.equal(on(2027, 2, 14), 'saint-valentin');
  assert.equal(on(2027, 2, 15), null);
  // Pâques 2027 : 28 mars (2 semaines avant, jusqu'au lundi de Pâques).
  assert.equal(on(2027, 3, 14), 'paques');
  assert.equal(on(2027, 3, 29), 'paques');
  assert.equal(on(2027, 3, 30), null);
  assert.equal(on(2027, 5, 1), 'muguet');
  // Fête des mères 2027 : 30 mai ; fête des pères : 20 juin.
  assert.equal(on(2027, 5, 20), 'fete-des-meres');
  assert.equal(on(2027, 6, 15), 'fete-des-peres');
  assert.equal(on(2027, 6, 21), 'musique');
  assert.equal(on(2027, 7, 14), '14-juillet');
  assert.equal(on(2027, 8, 10), 'ete');
  assert.equal(on(2027, 9, 15), 'automne');
  assert.equal(on(2027, 10, 31), 'halloween');
  // Black Friday 2026 : vendredi 27 novembre (la semaine qui précède).
  assert.equal(on(2026, 11, 21), 'black-friday');
  assert.equal(on(2026, 11, 27), 'black-friday');
  assert.equal(on(2026, 11, 28), null);
  assert.equal(on(2026, 11, 10), null);
});

test('Noël : une version différente à chaque ouverture', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(noelVariant), [0, 1, 2, 0, 1]);
});

test('Chaque thème a ses dessins, sans emoji', () => {
  for (const id of Object.keys(SEASONS) as SeasonId[]) {
    for (const v of id === 'noel' ? [0, 1, 2] : [0]) {
      const items = seasonItems(id, v);
      assert.ok(items.length > 0, id);
      for (const it of items) {
        assert.ok(it.vb[2] > 0 && it.vb[3] > 0, id);
        assert.ok(!/\p{Extended_Pictographic}/u.test(it.svg), id);
        assert.ok(!/NaN|undefined/.test(it.svg), `${id} ${it.svg.slice(0, 60)}`);
        // Autour du bouton, rien ne dépasse au-dessus de lui : une carte peut s'afficher juste au-dessus.
        if (it.zone === 'button') assert.ok(it.y + it.vb[1] >= 104 && it.y >= 136, `${id} y=${it.y}`);
      }
    }
  }
});
