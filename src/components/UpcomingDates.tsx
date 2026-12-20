import React, { useMemo, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Badge, Body, Button, Card, DateTile, Label } from './ui';
import { colors, fonts, radius } from '../lib/theme';
import { useApp } from '../lib/store';
import { daysUntil, inDaysLabel, upcomingEvents, upcomingHolidays, usefulDates } from '../lib/events';
import { dayKey, holidayAnswer, holidayName } from '../lib/planning';

/**
 * Les prochaines dates, dans le planning (sous la semaine) : fêtes du métier, jours fériés, vacances, ponts,
 * et les dates du commerçant. Il n'y a plus d'onglet « Fêtes » (choix de Kelian, 20 déc. 2026).
 */
export function UpcomingDates() {
  const { business, posts, prefs, setPrefs, go } = useApp();
  const b = business!;
  // Fêtes et jours fériés, dans l'ordre des dates. Un férié qui tombe le jour d'une fête (Noël, 1er janvier...)
  // n'a pas sa propre carte : la question « Êtes-vous ouvert ? » s'affiche dans la carte de la fête.
  // Les 6 prochaines dates d'abord : le reste de l'année en un appui (le planning reste court).
  const [all, setAll] = useState(false);
  const items = useMemo(() => {
    const fetes = upcomingEvents(b, new Date(), 12, b.postalCode);
    const holidays = upcomingHolidays(new Date(), 12, b.postalCode);
    const byDay = new Map(holidays.map((h) => [dayKey(h.date), h]));
    const merged = fetes.map((e) => ({ event: e, holiday: byDay.get(dayKey(e.date)) ?? null }));
    const used = new Set(merged.map((m) => m.holiday?.id).filter(Boolean));
    const alone = holidays.filter((h) => !used.has(h.id)).map((h) => ({ event: h, holiday: h }));
    // Vacances scolaires, ponts, changement d'heure... : des cartes simples, pour les avoir en tête.
    const useful = usefulDates(new Date(), 12, b.postalCode).map((e) => ({ event: e, holiday: null }));
    return [...merged, ...alone, ...useful].sort((x, y) => x.event.date.getTime() - y.event.date.getTime());
  }, [b]);

  return (
    <View style={{ gap: 12 }}>
      <Label>Les prochaines dates</Label>

      <View style={{ backgroundColor: colors.orangeSoft, borderRadius: radius.md + 2, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Body style={{ fontWeight: '700' }}>Rappels avant chaque date</Body>
          <Body size={15}>On vous prévient quelques jours avant. Vous envoyez une photo, vous validez d'un geste. Rien n'est publié sans votre accord.</Body>
        </View>
        <Switch value={prefs.enabled} onValueChange={(v) => setPrefs({ ...prefs, enabled: v })} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Activer les rappels avant chaque date" />
      </View>

      {(all ? items : items.slice(0, 6)).map(({ event: e, holiday: h }) => {
        const n = daysUntil(e.date);
        const a = h ? holidayAnswer(b, h) : undefined;
        const askOpen = h && !a;
        const holidayLine = h ? (a ? `Jour férié : vous êtes ${a.open ? 'ouvert' : 'fermé'}. Prévenez vos clients la veille.` : 'Jour férié : êtes-vous ouvert ce jour‑là ?') : null;
        const openHoliday = () => go({ name: 'planDay', day: dayKey(e.date) });

        if (e.category === 'vacances' || e.category === 'pont' || e.category === 'repere') {
          return (
            <Card key={e.id} onPress={openHoliday} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <DateTile date={e.date} tone="green" />
              <View style={{ flex: 1, gap: 2 }}>
                <Body style={{ fontWeight: '700' }}>{e.name}</Body>
                <Body soft size={15}>{e.description}</Body>
                <Body size={15} style={{ color: colors.green, fontWeight: '600' }}>{inDaysLabel(n)}</Body>
              </View>
            </Card>
          );
        }
        if (e.category === 'ferie') {
          return (
            <Card key={e.id} onPress={openHoliday} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <DateTile date={e.date} tone="green" />
              <View style={{ flex: 1, gap: 2 }}>
                <Body style={{ fontWeight: '700' }}>{holidayName(e)}</Body>
                <Body soft size={15}>{a ? `Jour férié : vous êtes ${a.open ? 'ouvert' : 'fermé'}. Prévenez vos clients la veille.` : 'Jour férié. Êtes-vous ouvert ce jour-là ?'}</Body>
                <Body size={15} style={{ color: colors.green, fontWeight: '600' }}>{inDaysLabel(n)}</Body>
              </View>
              {a ? <Badge text={a.open ? 'Ouvert' : 'Fermé'} tone="green" />
                : <Text style={{ color: colors.green, fontWeight: '700', fontSize: 16, fontFamily: fonts.body }}>Répondre ›</Text>}
            </Card>
          );
        }
        const done = posts.some((p) => p.occasionId === e.id && p.status === 'published');
        const soon = n <= e.notifyDaysBefore;
        return (
          <Card key={e.id} onPress={() => go({ name: 'create', occasionId: e.id })} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <DateTile date={e.date} tone={done ? 'green' : 'orange'} />
              <View style={{ flex: 1, gap: 2 }}>
                <Body style={{ fontWeight: '700' }}>{e.name}</Body>
                <Body soft size={15}>{e.strategy}</Body>
                {e.note ? <Body size={15} style={{ color: colors.orangeText }}>{e.note}</Body> : null}
                {!done && !soon ? <Body size={15} style={{ color: colors.green, fontWeight: '600' }}>{inDaysLabel(n)}</Body> : null}
              </View>
              {done ? <Badge text="Publié" tone="green" /> : soon ? <Badge text={inDaysLabel(n)} tone="orange" /> : null}
            </View>
            {holidayLine && (
              <Pressable onPress={openHoliday} accessibilityRole="button" hitSlop={6}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.08)', paddingTop: 10 }}>
                <Body size={15} style={{ flex: 1, color: colors.text }}>{holidayLine}</Body>
                <Text style={{ color: colors.green, fontWeight: '700', fontSize: 16, fontFamily: fonts.body }}>{askOpen ? 'Répondre ›' : 'Modifier ›'}</Text>
              </Pressable>
            )}
          </Card>
        );
      })}
      {!all && items.length > 6 && <Button title="Voir toute l'année" kind="secondary" onPress={() => setAll(true)} />}
    </View>
  );
}
