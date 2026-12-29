import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button } from './ui';
import { CheckIcon, ClockIcon, SendIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { DAY_NAMES, dayKey, dayLabel, parseDayKey, scheduleSlots, slotsLeft, weekday } from '../lib/planning';
import { upcomingEvents, upcomingHolidays, usefulDates } from '../lib/events';


/** Le choix fait en programmant : l'heure, et s'il part tout seul ou si le commerçant le publie lui-même. */
export interface ScheduleChoice {
  hour: number;
  auto: boolean;
}

/**
 * « Comment le publier ? » : deux tuiles côte à côte, rien n'est coché d'avance (le commerçant choisit à chaque fois).
 * Servi en programmant, et sur la page du jour pour changer d'avis.
 */
export function PublishModeChoice({ value, onChange, disabled }: {
  value: boolean | null;
  onChange: (auto: boolean) => void;
  disabled?: boolean;
}) {
  const options = [
    { auto: true, title: 'Tout seul', text: 'Vitrine le publie', Icon: SendIcon },
    { auto: false, title: 'Moi-même', text: 'Un rappel, un appui', Icon: ClockIcon },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
      {options.map(({ auto, title, text, Icon }) => {
        const on = value === auto;
        return (
          <Pressable key={title} onPress={() => onChange(auto)} disabled={disabled} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={auto ? 'Il part tout seul : Vitrine le publie à l\'heure prévue, même téléphone éteint' : 'Je le publie moi-même : un rappel, puis un appui sur Publier'}
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 18, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 })}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: on ? colors.green : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
              {on ? <CheckIcon size={22} /> : <Icon size={22} color={colors.green} />}
            </View>
            <Text style={{ fontSize: 18, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{title}</Text>
            <Text style={{ fontSize: 14, color: colors.textSoft, fontFamily: fonts.body, textAlign: 'center' }}>{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Petit titre d'étape : « 1  Quel jour ? ». */
function Step({ n, title }: { n: number; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.white, fontWeight: '700', fontSize: 14, fontFamily: fonts.body }}>{n}</Text>
      </View>
      <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, fontFamily: fonts.body }}>{title}</Text>
    </View>
  );
}

/**
 * « Programmer » : un bouton, puis les 7 prochains jours (aujourd'hui compris tant qu'il reste une heure : photo le matin, post à midi ou le soir),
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
  // Aujourd'hui est proposé tant qu'il reste au moins une heure (midi, le soir...).
  const now = useMemo(() => new Date(), [open]);
  const today = dayKey(now);
  const todayOpen = slotsLeft(slots, today, now).length > 0;
  const nextDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i + (todayOpen ? 0 : 1));
    return d;
  }), [now, todayOpen]);
  const tomorrow = (() => { const d = new Date(now); d.setDate(d.getDate() + 1); return dayKey(d); })();
  const relative = (k: string) => (k === today ? "Aujourd'hui" : k === tomorrow ? 'Demain' : '');
  // Les heures de ce jour-là : aujourd'hui, celles qui sont passées sont grisées.
  const left = day ? slotsLeft(slots, day, now) : slots;
  const hourOf = left.some((s) => s.hour === at) ? at : left[0]?.hour ?? at;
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
  const dayName = day ? (relative(day).toLowerCase() || DAY_NAMES[weekday(parseDayKey(day))].toLowerCase()) : '';
  const ready = !!day && left.length > 0 && (!canAuto || auto !== null);
  return (
    <View style={{ gap: 12 }}>
      {!fixedDay && <Step n={1} title="Quel jour ?" />}
      {!fixedDay && (
        <>
          {/* Les 7 jours en petites tuiles ; un point orange = une fête ou un jour férié. */}
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6 }}>
            {nextDays.map((d, i) => {
              const k = dayKey(d);
              const on = day === k;
              const fete = occasions.get(k);
              return (
                <Pressable key={k} onPress={() => setDay(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  accessibilityLabel={[relative(k), dayLabel(d), ...(fete ?? []), planned.get(k) ?? ''].filter(Boolean).join(', ')}
                  style={({ pressed }) => ({ flex: 1, minHeight: 72, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.green : colors.white, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.85 : 1 })}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: on ? colors.white : colors.textSoft, fontFamily: fonts.body }}>{k === today ? 'Auj.' : DAY_NAMES[weekday(d)].slice(0, 3)}</Text>
                  <Text style={{ fontSize: 20, fontWeight: '700', color: on ? colors.white : colors.text, fontFamily: fonts.body }}>{d.getDate()}</Text>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fete ? colors.orange : planned.has(k) ? (on ? colors.white : colors.green) : 'transparent' }} />
                </Pressable>
              );
            })}
          </View>
          {day && (
            <Body size={15} style={{ color: colors.greenDark, fontWeight: '600' }}>
              {[`${relative(day) ? `${relative(day)}, ` : ''}${dayLabel(parseDayKey(day)).toLowerCase()}`, ...(occasions.get(day) ?? []), planned.get(day) ?? ''].filter(Boolean).join(' · ')}
            </Body>
          )}
        </>
      )}

      <Step n={fixedDay ? 1 : 2} title="À quelle heure ?" />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
        {slots.map((s) => {
          const past = !left.includes(s);
          const on = !past && hourOf === s.hour;
          return (
            <Pressable key={s.label} onPress={() => setAt(s.hour)} disabled={past} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: past }} accessibilityLabel={`${s.label}, ${s.hour} heures${past ? ', déjà passé' : ''}`}
              style={({ pressed }) => ({ flex: 1, minHeight: 64, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.green : colors.border, backgroundColor: on ? colors.greenSoft : colors.white, alignItems: 'center', justifyContent: 'center', opacity: past ? 0.4 : pressed ? 0.85 : 1 })}>
              <Text style={{ fontSize: 14, color: on ? colors.greenDark : colors.textSoft, fontFamily: fonts.body }}>{past ? 'Passé' : s.label}</Text>
              <Text style={{ fontSize: 19, fontWeight: '700', color: on ? colors.greenDark : colors.text, fontFamily: fonts.body }}>{`${s.hour} h`}</Text>
            </Pressable>
          );
        })}
      </View>

      {canAuto ? (
        <>
          <Step n={fixedDay ? 2 : 3} title="Comment le publier ?" />
          <PublishModeChoice value={auto} onChange={setAuto} />
        </>
      ) : (
        <Body soft size={15}>{`À ${hourOf} h, Vitrine vous le rappelle.`}</Body>
      )}

      <Button title={!day ? 'Touchez un jour' : !left.length ? 'Choisissez un autre jour' : !ready ? 'Choisissez « comment »' : `Programmer · ${dayName} ${hourOf} h`} icon={<CheckIcon size={20} />}
        disabled={!ready || disabled} loading={busy} onPress={() => onSchedule(day!, { hour: hourOf, auto: canAuto && auto === true })} style={{ minHeight: 60 }} />
      {!fixedDay && <Button title="Annuler" kind="ghost" disabled={busy} onPress={() => { setOpen(false); setDay(null); setAuto(null); }} />}
    </View>
  );
}
