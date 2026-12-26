import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button } from './ui';
import { CheckIcon, ClockIcon, SendIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { DAY_NAMES, dayKey, dayLabel, parseDayKey, scheduleSlots, weekday } from '../lib/planning';
import { upcomingEvents, upcomingHolidays, usefulDates } from '../lib/events';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Le choix fait en programmant : l'heure, et s'il part tout seul ou si le commerçant le publie lui-même. */
export interface ScheduleChoice {
  hour: number;
  auto: boolean;
}

/**
 * « Comment le publier ? » : deux grandes cartes, rien n'est coché d'avance (le commerçant choisit à chaque fois).
 * Servi en programmant, et sur la page du jour pour changer d'avis.
 */
export function PublishModeChoice({ value, onChange, hourText, disabled }: {
  value: boolean | null;
  onChange: (auto: boolean) => void;
  /** « À 12 h », « Samedi à 12 h »... */
  hourText: string;
  disabled?: boolean;
}) {
  const options = [
    { auto: true, title: 'Il part tout seul', text: `${hourText}, Vitrine le publie pour vous. Même si votre téléphone est éteint.`, icon: <SendIcon size={22} color={value === true ? colors.white : colors.green} /> },
    { auto: false, title: 'Je le publie moi-même', text: `${hourText}, Vitrine vous le rappelle. Un appui sur « Publier » et il part.`, icon: <ClockIcon size={22} color={value === false ? colors.white : colors.green} /> },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
      {options.map((o) => {
        const on = value === o.auto;
        return (
          <Pressable key={o.title} onPress={() => onChange(o.auto)} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={`${o.title}. ${o.text}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, padding: 14, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? colors.green : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>{o.icon}</View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{o.title}</Text>
              <Text style={{ fontSize: 15, color: colors.textSoft, fontFamily: fonts.body }}>{o.text}</Text>
            </View>
            <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.green : colors.white, alignItems: 'center', justifyContent: 'center' }}>
              {on && <CheckIcon size={14} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * « Programmer » : un bouton, puis une frise des 7 prochains jours (à partir de demain : aujourd'hui, on publie tout de suite),
 * avec les fêtes, les jours fériés et ce qui est déjà programmé. Puis l'heure (matin, midi, soir), et à chaque fois
 * le choix : « Il part tout seul » ou « Je le publie moi-même » (rappel, puis un appui).
 * canAuto = false (pas de serveur, ou employé qui envoie au patron) : seulement le rappel.
 * fixedDay : le jour est déjà choisi (on vient du planning) ; le choix s'ouvre tout de suite.
 */
export function SchedulePicker({ hour, busy, disabled, canAuto, fixedDay, onSchedule }: {
  /** L'heure des rappels (réglages) : l'heure « du matin ». */
  hour: number;
  busy?: boolean;
  disabled?: boolean;
  canAuto: boolean;
  fixedDay?: string;
  onSchedule: (day: string, choice: ScheduleChoice) => void;
}) {
  const { posts, business } = useApp();
  const [open, setOpen] = useState(!!fixedDay);
  const [day, setDay] = useState<string | null>(fixedDay ?? null);
  const slots = useMemo(() => scheduleSlots(hour), [hour]);
  const [at, setAt] = useState(slots[0].hour);
  const [auto, setAuto] = useState<boolean | null>(null);
  const nextDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    return d;
  }), []);
  // Ce qui est déjà programmé, jour par jour : « Post prévu », « Reel prévu ».
  const planned = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of posts) {
      if (p.status !== 'scheduled' || !p.scheduledFor) continue;
      const k = dayKey(new Date(p.scheduledFor));
      const what = p.mediaType === 'video' ? 'Reel' : 'Post';
      m.set(k, m.has(k) ? 'Déjà prévus' : `${what} prévu`);
    }
    return m;
  }, [posts]);
  // Fêtes du métier, jours fériés, vacances, ponts... de chaque jour : « Noël · Jour férié ».
  const occasions = useMemo(() => {
    const m = new Map<string, string[]>();
    if (!business) return m;
    const from = nextDays[0];
    const add = (k: string, name: string) => m.set(k, [...(m.get(k) ?? []), name]);
    for (const e of upcomingEvents(business, from, 1, business.postalCode)) add(dayKey(e.date), e.name);
    for (const h of upcomingHolidays(from, 1, business.postalCode)) {
      const k = dayKey(h.date);
      add(k, m.has(k) ? 'Jour férié' : h.name);
    }
    // Une date utile s'affiche le jour où elle commence ; des vacances déjà commencées, sur le premier jour.
    for (const e of usefulDates(from, 1, business.postalCode)) add(e.date < from ? dayKey(from) : dayKey(e.date), e.name);
    return m;
  }, [business, nextDays]);

  if (!open) return <Button title="Programmer" kind="secondary" disabled={disabled} icon={<ClockIcon size={20} color={colors.green} />} onPress={() => setOpen(true)} />;
  const dayName = day ? (fixedDay || day !== dayKey(nextDays[0]) ? DAY_NAMES[weekday(parseDayKey(day))].toLowerCase() : 'demain') : '';
  const ready = !!day && (!canAuto || auto !== null);
  return (
    <View style={{ gap: 12 }}>
      {!fixedDay && <Body style={{ fontWeight: '700' }}>Quel jour le publier ?</Body>}
      {!fixedDay && <View accessibilityRole="radiogroup">
        {nextDays.map((d, i) => {
          const k = dayKey(d);
          const on = day === k;
          const last = i === nextDays.length - 1;
          const fete = occasions.get(k);
          return (
            <Pressable key={k} onPress={() => setDay(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              accessibilityLabel={[i === 0 ? 'Demain' : '', dayLabel(d), ...(occasions.get(k) ?? []), planned.get(k) ?? ''].filter(Boolean).join(', ')}
              style={{ flexDirection: 'row', alignItems: 'stretch', minHeight: 64 }}>
              {/* La frise : un trait vertical, un rond par jour. */}
              <View style={{ width: 36, alignItems: 'center' }}>
                <View style={{ width: 3, flex: 1, backgroundColor: i === 0 ? 'transparent' : colors.greenSoft }} />
                <View style={{ width: on ? 24 : 16, height: on ? 24 : 16, borderRadius: 12, backgroundColor: on ? colors.green : fete ? colors.orange : colors.white, borderWidth: 3, borderColor: on ? colors.green : fete ? colors.orange : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                  {on && <CheckIcon size={13} />}
                </View>
                <View style={{ width: 3, flex: 1, backgroundColor: last ? 'transparent' : colors.greenSoft }} />
              </View>
              <View style={{ flex: 1, marginVertical: 4, marginLeft: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, paddingVertical: 8 }}>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{i === 0 ? 'Demain' : DAY_NAMES[weekday(d)]}</Text>
                  <Text style={{ fontSize: 14, color: colors.textSoft, fontFamily: fonts.body }}>{`${i === 0 ? `${DAY_NAMES[weekday(d)].toLowerCase()} ` : ''}${d.getDate()} ${MONTHS[d.getMonth()]}`}</Text>
                  {fete && <Text style={{ fontSize: 14, fontWeight: '700', color: colors.orangeText, fontFamily: fonts.body, marginTop: 2 }}>{fete.join(' · ')}</Text>}
                </View>
                {planned.has(k) && (
                  <View style={{ backgroundColor: colors.greenSoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.greenDark, fontFamily: fonts.body }}>{planned.get(k)}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>}

      <Body style={{ fontWeight: '700' }}>À quelle heure ?</Body>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
        {slots.map((s) => {
          const on = at === s.hour;
          return (
            <Pressable key={s.label} onPress={() => setAt(s.hour)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${s.label}, ${s.hour} heures`}
              style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ fontSize: 15, color: on ? colors.greenDark : colors.textSoft, fontFamily: fonts.body }}>{s.label}</Text>
              <Text style={{ fontSize: 19, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{`${s.hour} h`}</Text>
            </Pressable>
          );
        })}
      </View>

      {canAuto ? (
        <>
          <Body style={{ fontWeight: '700' }}>Comment le publier ?</Body>
          <PublishModeChoice value={auto} onChange={setAuto} hourText={`À ${at} h`} />
          <Body soft size={14}>Vous pourrez changer d'avis jusqu'à l'heure prévue.</Body>
        </>
      ) : (
        <Body soft size={15}>{`Ce jour-là, à ${at} h, Vitrine vous le rappelle. Un appui sur « Publier » et c'est parti.`}</Body>
      )}

      <Button title={!day ? 'Touchez un jour' : !ready ? 'Choisissez comment le publier' : `Programmer pour ${dayName} à ${at} h`} icon={<CheckIcon size={20} />}
        disabled={!ready || disabled} loading={busy} onPress={() => onSchedule(day!, { hour: at, auto: canAuto && auto === true })} style={{ minHeight: 60 }} />
      {!fixedDay && <Button title="Annuler" kind="ghost" disabled={busy} onPress={() => { setOpen(false); setDay(null); setAuto(null); }} />}
    </View>
  );
}
