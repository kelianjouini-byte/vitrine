import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Chip } from './ui';
import { CheckIcon, ClockIcon } from './icons';
import { colors } from '../lib/theme';
import { DAY_NAMES, dayKey, dayLabel, parseDayKey, weekday } from '../lib/planning';

/**
 * « Programmer » : un bouton, puis le choix d'un des 7 prochains jours (aujourd'hui compris).
 * Rien n'est publié tout seul : ce jour-là, Vitrine rappelle le post et il part en un appui.
 */
export function SchedulePicker({ hour, busy, disabled, onSchedule }: {
  hour: number;
  busy?: boolean;
  disabled?: boolean;
  onSchedule: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const nextDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  }), []);

  if (!open) return <Button title="Programmer" kind="secondary" disabled={disabled} icon={<ClockIcon size={20} color={colors.green} />} onPress={() => setOpen(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <Body style={{ fontWeight: '700' }}>Quel jour le publier ?</Body>
      <Body soft size={15}>{`Ce jour-là, à ${hour} h, Vitrine vous le rappelle. Un appui sur « Publier » et c'est parti.`}</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {nextDays.map((d, i) => {
          const k = dayKey(d);
          return <Chip key={k} label={i === 0 ? "Aujourd'hui" : i === 1 ? 'Demain' : `${DAY_NAMES[weekday(d)]} ${d.getDate()}`} selected={day === k} onPress={() => setDay(k)} />;
        })}
      </View>
      <Button title={day ? `Programmer pour ${dayLabel(parseDayKey(day)).toLowerCase()}` : 'Choisissez un jour'} icon={<CheckIcon size={20} />} disabled={!day || disabled} loading={busy} onPress={() => onSchedule(day!)} />
      <Button title="Annuler" kind="ghost" disabled={busy} onPress={() => { setOpen(false); setDay(null); }} />
    </View>
  );
}
