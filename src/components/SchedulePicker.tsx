import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button } from './ui';
import { CheckIcon, ClockIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { DAY_NAMES, dayKey, dayLabel, parseDayKey, weekday } from '../lib/planning';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/**
 * « Programmer » : un bouton, puis une frise des 7 prochains jours (à partir de demain : aujourd'hui, on publie tout de suite).
 * Rien n'est publié tout seul : ce jour-là, Vitrine rappelle le post et il part en un appui.
 */
export function SchedulePicker({ hour, busy, disabled, onSchedule }: {
  hour: number;
  busy?: boolean;
  disabled?: boolean;
  onSchedule: (day: string) => void;
}) {
  const { posts } = useApp();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const nextDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    return d;
  }), []);
  // Jours où un post attend déjà : on le montre sur la frise.
  const planned = useMemo(() => new Set(posts.filter((p) => p.status === 'scheduled' && p.scheduledFor).map((p) => dayKey(new Date(p.scheduledFor!)))), [posts]);

  if (!open) return <Button title="Programmer" kind="secondary" disabled={disabled} icon={<ClockIcon size={20} color={colors.green} />} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 12 }}>
      <Body style={{ fontWeight: '700' }}>Quel jour le publier ?</Body>
      <Body soft size={15}>{`Ce jour-là, à ${hour} h, Vitrine vous le rappelle. Un appui sur « Publier » et c'est parti.`}</Body>
      <View accessibilityRole="radiogroup">
        {nextDays.map((d, i) => {
          const k = dayKey(d);
          const on = day === k;
          const last = i === nextDays.length - 1;
          return (
            <Pressable key={k} onPress={() => setDay(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={`${i === 0 ? 'Demain, ' : ''}${dayLabel(d)}${planned.has(k) ? ', déjà un post prévu' : ''}`}
              style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 64 }}>
              {/* La frise : un trait vertical, un rond par jour. */}
              <View style={{ width: 36, alignItems: 'center' }}>
                <View style={{ width: 3, flex: 1, backgroundColor: i === 0 ? 'transparent' : colors.greenSoft }} />
                <View style={{ width: on ? 24 : 16, height: on ? 24 : 16, borderRadius: 12, backgroundColor: on ? colors.green : colors.white, borderWidth: 3, borderColor: on ? colors.green : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <CheckIcon size={13} />}
                </View>
                <View style={{ width: 3, flex: 1, backgroundColor: last ? 'transparent' : colors.greenSoft }} />
              </View>
              <View style={{ flex: 1, marginVertical: 4, marginLeft: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{i === 0 ? 'Demain' : DAY_NAMES[weekday(d)]}</Text>
                  <Text style={{ fontSize: 14, color: colors.textSoft, fontFamily: fonts.body }}>{`${i === 0 ? `${DAY_NAMES[weekday(d)].toLowerCase()} ` : ''}${d.getDate()} ${MONTHS[d.getMonth()]}`}</Text>
                </View>
                {planned.has(k) && <Text style={{ fontSize: 13, fontWeight: '700', color: colors.orangeText, fontFamily: fonts.body }}>Déjà prévu</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button title={day ? `Programmer pour ${dayLabel(parseDayKey(day)).toLowerCase()}` : 'Touchez un jour'} icon={<CheckIcon size={20} />} disabled={!day || disabled} loading={busy} onPress={() => onSchedule(day!)} style={{ minHeight: 60 }} />
      <Button title="Annuler" kind="ghost" disabled={busy} onPress={() => { setOpen(false); setDay(null); }} />
    </View>
  );
}
