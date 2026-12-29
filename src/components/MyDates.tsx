import React, { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Body, Button, Chip, Field } from './ui';
import { PlusIcon, TrashIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import type { MyDate } from '../lib/types';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const SHORT = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const daysIn = (month: number, year = 2028) => new Date(year, month, 0).getDate();

/**
 * « Mes dates à moi » : le commerçant ajoute ses propres dates (anniversaire de la boutique, braderie, fête du village, congés).
 * Elles deviennent des occasions comme les autres : dans le planning et les rappels. Affiché dans un volet du planning.
 */
export function MyDates() {
  const { business, saveBusiness } = useApp();
  const b = business!;
  const list = b.myDates ?? [];
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState<number | null>(null);
  const [yearly, setYearly] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reset = () => { setAdding(false); setName(''); setDay(''); setMonth(null); setYearly(true); setError(null); };

  function save() {
    const n = Number(day);
    if (!name.trim()) return setError('Écrivez le nom de la date.');
    if (!month) return setError('Touchez le mois.');
    if (!Number.isInteger(n) || n < 1 || n > daysIn(month)) return setError(`Écrivez un jour entre 1 et ${daysIn(month)}.`);
    // Une seule fois : la prochaine fois que ce jour arrive (cette année, ou l'an prochain s'il est passé).
    const now = new Date();
    const thisYear = new Date(now.getFullYear(), month - 1, n) >= new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const date: MyDate = { id: Crypto.randomUUID(), name: name.trim().slice(0, 60), month, day: n, ...(yearly ? {} : { year: thisYear ? now.getFullYear() : now.getFullYear() + 1 }) };
    saveBusiness({ ...b, myDates: [...list, date] });
    reset();
  }

  const remove = (id: string) => saveBusiness({ ...b, myDates: list.filter((d) => d.id !== id) });

  return (
    <View style={{ gap: 12 }}>
        {list.length === 0 && !adding && (
          <Body soft size={15}>Braderie, anniversaire de la boutique, congés... Vitrine vous les rappelle.</Body>
        )}
        {list.map((d) => (
          <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: '700' }}>{d.name}</Body>
              <Body soft size={15}>{`${d.day === 1 ? '1er' : d.day} ${MONTHS[d.month - 1]}${d.year ? ` ${d.year}` : ', tous les ans'}`}</Body>
            </View>
            <Pressable onPress={() => remove(d.id)} accessibilityRole="button" accessibilityLabel={`Retirer ${d.name}`} hitSlop={8}
              style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
              <TrashIcon size={22} color={colors.textSoft} />
            </Pressable>
          </View>
        ))}
        {adding ? (
          <View style={{ gap: 12 }}>
            <Field label="Le nom de la date" value={name} onChangeText={(t) => { setName(t); setError(null); }} maxLength={60} placeholder="Ex. : Anniversaire de la boutique" />
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, fontFamily: fonts.body }}>Le mois</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SHORT.map((m, i) => <Chip key={m} label={m} selected={month === i + 1} onPress={() => { setMonth(i + 1); setError(null); }} />)}
            </View>
            <Field label="Le jour" value={day} onChangeText={(t) => { setDay(t.replace(/\D/g, '').slice(0, 2)); setError(null); }} keyboardType="number-pad" maxLength={2} placeholder="Ex. : 14" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Body style={{ flex: 1 }}>Tous les ans</Body>
              <Switch value={yearly} onValueChange={setYearly} trackColor={{ true: colors.green, false: '#C9D1CB' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} accessibilityLabel="Tous les ans" />
            </View>
            {error && <Body size={15} style={{ color: colors.redText }}>{error}</Body>}
            <Button title="Ajouter cette date" onPress={save} />
            <Button title="Annuler" kind="ghost" onPress={reset} />
          </View>
        ) : (
          <Button title="Ajouter une date" kind="secondary" icon={<PlusIcon size={20} color={colors.green} />} onPress={() => setAdding(true)} />
        )}
    </View>
  );
}

/** Résumé d'une ligne pour le volet fermé. */
export function myDatesSummary(list: MyDate[] | undefined): string {
  const n = list?.length ?? 0;
  if (n === 0) return 'Braderie, congés, anniversaire...';
  return n === 1 ? list![0].name : `${n} dates`;
}
