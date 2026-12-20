import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bridges, landmarks, myDateEvents, schoolZone, upcomingEvents, usefulDates } from '../src/lib/events.ts';
import { buildWeek, weekStart } from '../src/lib/planning.ts';

const key = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

test('zone de vacances selon le code postal', () => {
  assert.equal(schoolZone('13100'), 'B'); // Aix-Marseille
  assert.equal(schoolZone('75011'), 'C');
  assert.equal(schoolZone('69001'), 'A');
  assert.equal(schoolZone('20000'), 'A'); // Corse
  assert.equal(schoolZone('97400'), null); // outre-mer : calendrier local
  assert.equal(schoolZone(''), null);
});

test("vacances d'hiver 2027 : chaque zone a ses dates", () => {
  const hiver = (cp: string) => usefulDates(new Date(2027, 0, 10), 3, cp).find((e) => e.name === "Vacances d'hiver")!;
  assert.equal(key(hiver('13100').date), '2027-2-20');
  assert.equal(key(hiver('13100').endDate!), '2027-3-7');
  assert.equal(key(hiver('75011').date), '2027-2-6');
  assert.equal(key(hiver('69001').date), '2027-2-13');
});

test('des vacances en cours restent visibles', () => {
  const now = usefulDates(new Date(2026, 11, 28), 1, '13100');
  assert.ok(now.some((e) => e.name === 'Vacances de Noël'));
});

test("ponts : l'Ascension (jeudi) donne un pont le vendredi", () => {
  const p = bridges(2027).find((e) => e.name === "Pont de l'Ascension")!;
  assert.equal(key(p.date), '2027-5-7');
  assert.equal(p.category, 'pont');
  assert.ok(bridges(2027).some((e) => e.name === 'Pont du 11 novembre' && key(e.date) === '2027-11-12'));
});

test("repères : changement d'heure, fête des voisins, journées du patrimoine", () => {
  const l = landmarks(2027);
  assert.equal(key(l.find((e) => e.name === "Passage à l'heure d'été")!.date), '2027-3-28');
  assert.equal(key(l.find((e) => e.name === "Passage à l'heure d'hiver")!.date), '2027-10-31');
  assert.equal(key(l.find((e) => e.name === 'Fête des voisins')!.date), '2027-5-28');
  assert.equal(key(l.find((e) => e.name === 'Journées du patrimoine')!.date), '2027-9-18');
});

test('mes dates à moi : tous les ans, ou une seule fois', () => {
  const ev = myDateEvents([{ id: 'a', name: 'Anniversaire', month: 3, day: 14 }, { id: 'b', name: 'Braderie', month: 6, day: 6, year: 2027 }], 2026);
  assert.equal(ev.filter((e) => e.name === 'Anniversaire').length, 2);
  assert.equal(ev.filter((e) => e.name === 'Braderie').length, 1);
  const profile = { businessType: 'boulangerie' as const, myDates: [{ id: 'a', name: 'Anniversaire de la boutique', month: 3, day: 14 }] };
  const up = upcomingEvents(profile, new Date(2026, 11, 20), 4);
  assert.ok(up.some((e) => e.name === 'Anniversaire de la boutique' && key(e.date) === '2027-3-14'));
});

test('planning : le pont apparaît le jour même', () => {
  const b = { businessName: 'X', businessType: 'boulangerie', city: 'Aix', postalCode: '13100', tone: 'chaleureux' } as never;
  const start = weekStart(new Date(2027, 4, 7));
  const week = buildWeek(b, start, {}, [], [], usefulDates(start, 2, '13100'));
  const friday = week.find((d) => d.date.getDate() === 7)!;
  assert.ok(friday.dates.some((e) => e.name === "Pont de l'Ascension"));
});
