import React, { useMemo, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Badge, Body, Button, Card, DateTile } from './ui';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { daysUntil, inDaysLabel, upcomingEvents, upcomingHolidays, usefulDates } from '../lib/events';
import { dayKey, holidayAnswer, holidayName } from '../lib/planning';
import type { Business } from '../lib/types';

/**
 * Fêtes du métier, jours fériés, vacances, ponts et dates du commerçant, dans l'ordre des dates.
 * Un férié qui tombe le jour d'une fête (Noël, 1er janvier...) n'a pas sa propre ligne : la fête porte la question « Ouvert ? ».
 */
export function upcomingItems(b: Business) {
  const fetes = upcomingEvents(b, new Date(), 12, b.postalCode);
  const holidays = upcomingHolidays(new Date(), 12, b.postalCode);
  const byDay = new Map(holidays.map((h) => [dayKey(h.date), h]));
  const merged = fetes.map((e) => ({ event: e, holiday: byDay.get(dayKey(e.date)) ?? null }));
  const used = new Set(merged.map((m) => m.holiday?.id).filter(Boolean));
  const alone = holidays.filter((h) => !used.has(h.id)).map((h) => ({ event: h, holiday: h }));
  const useful = usefulDates(new Date(), 12, b.postalCode).map((e) => ({ event: e, holiday: null }));
  return [...merged, ...alone, ...useful].sort((x, y) => x.event.date.getTime() - y.event.date.getTime());
}

/** Résumé d'une ligne pour le volet fermé : « Réveillon, dans 2 jours ». */
export function nextDateSummary(b: Business): string {
  const next = upcomingItems(b).find((i) => daysUntil(i.event.date) >= 0);
  if (!next) return '';
  const name = next.event.category === 'ferie' ? holidayName(next.event) : next.event.name;
  return `${name}, ${inDaysLabel(daysUntil(next.event.date)).toLowerCase()}`;
}

/**
 * Le contenu du volet « Fêtes et dates » du planning (il n'y a plus d'onglet « Fêtes », choix de Kelian, 20 déc. 2026).
 * Une ligne par date : le nom et quand. Le conseil détaillé s'affiche quand on touche la date.
 */
export function UpcomingDates() {
  const { business, posts, prefs, setPrefs, go } = useApp();
  const b = business!;
  const [all, setAll] = useState(false);
  const items = useMemo(() => upcomingItems(b), [b]);

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 4 }}>
        <View style={{ flex: 1 }}>
          <Body style={{ fontWeight: '700' }}>Me prévenir avant</Body>
          <Body soft size={14}>Rien n'est publié sans vous.</Body>
        </View>
        <Switch value={prefs.enabled} onValueChange={(v) => setPrefs({ ...prefs, enabled: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Me prévenir avant chaque date" />
      </View>

      {(all ? items : items.slice(0, 6)).map(({ event: e, holiday: h }) => {
        const n = daysUntil(e.date);
        const a = h ? holidayAnswer(b, h) : undefined;
        const info = e.category === 'vacances' || e.category === 'pont' || e.category === 'repere';
        const isFete = !info && e.category !== 'ferie';
        const done = isFete && posts.some((p) => p.occasionId === e.id && p.status === 'published');
        // Fête : on prépare le post. Férié, vacances, pont : la journée du planning (question « Ouvert ? », conseil).
        const open = () => (isFete ? go({ name: 'create', occasionId: e.id }) : go({ name: 'planDay', day: dayKey(e.date) }));
        const right = done ? <Badge text="Publié" tone="green" />
          : h && !a ? <Text style={{ color: colors.green, fontWeight: '700', fontSize: 15, fontFamily: fonts.body }}>Ouvert ?</Text>
          : a ? <Badge text={a.open ? 'Ouvert' : 'Fermé'} tone="green" />
          : null;
        return (
          <Card key={e.id} onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
            <DateTile date={e.date} tone={isFete && !done ? 'orange' : 'green'} />
            <View style={{ flex: 1, gap: 2 }}>
              <Body style={{ fontWeight: '700' }}>{e.category === 'ferie' ? holidayName(e) : e.name}</Body>
              <Body soft size={15}>{inDaysLabel(n)}</Body>
            </View>
            {right}
          </Card>
        );
      })}
      {!all && items.length > 6 && <Button title="Voir toute l'année" kind="ghost" onPress={() => setAll(true)} />}
    </View>
  );
}
