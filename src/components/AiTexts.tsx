/**
 * Textes écrits par l'IA chaque mois (150, ou 600 avec Vitrine Équipe) :
 * le compteur, la petite phrase « Il vous reste… » et le message quand tout est utilisé.
 */
import React from 'react';
import { View } from 'react-native';
import { Body, Button, Card } from './ui';
import { colors } from '../lib/theme';
import { useApp } from '../lib/store';
import { resetLabel, type AiTexts } from '../lib/billing';
import type { AiLimitError } from '../lib/api';

/** « 37 sur 150 » avec une barre. Rien si la boutique n'a pas de limite (accès offert). */
export function AiTextsMeter({ texts }: { texts: AiTexts | null | undefined }) {
  if (!texts || texts.limit == null) return null;
  const share = Math.min(1, texts.used / Math.max(1, texts.limit));
  const low = (texts.left ?? 0) <= Math.ceil(texts.limit * 0.1);
  return (
    <Card style={{ gap: 8 }}>
      <Body style={{ fontWeight: '700' }}>Textes écrits par l'IA ce mois-ci</Body>
      <Body size={26} style={{ fontWeight: '700' }}>
        {texts.used} <Body soft size={17}>sur {texts.limit}</Body>
      </Body>
      <View
        style={{ height: 10, borderRadius: 5, backgroundColor: 'rgba(36,51,43,0.1)', overflow: 'hidden' }}
        accessible accessibilityLabel={`${texts.used} textes utilisés sur ${texts.limit}`}
      >
        <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: 5, backgroundColor: low ? colors.orange : colors.green }} />
      </View>
      <Body soft size={15}>
        {texts.left ? `Il en reste ${texts.left}. ` : 'Tous les textes de ce mois sont utilisés. '}
        Le compteur repart à zéro {resetLabel(texts.resetsAt)}. Vous pouvez toujours écrire vous-même.
      </Body>
    </Card>
  );
}

/** Sous le texte d'un post : « Il vous reste 112 textes écrits par l'IA ce mois-ci. » */
export function AiTextsLeft({ texts }: { texts: AiTexts }) {
  if (texts.limit == null || texts.left == null) return null;
  return (
    <Body soft size={14} center>
      {texts.left === 0
        ? "C'était votre dernier texte écrit par l'IA ce mois-ci."
        : `Il vous reste ${texts.left} texte${texts.left > 1 ? 's' : ''} écrit${texts.left > 1 ? 's' : ''} par l'IA ce mois-ci.`}
    </Body>
  );
}

/**
 * Tous les textes du mois sont utilisés. kept : le texte précédent est toujours là (« Autre texte »).
 * Le patron voit un bouton vers Vitrine Équipe (sauf s'il l'a déjà) ; l'employé, une phrase pour son patron.
 */
export function AiLimitNotice({ error, kept, onOffers }: { error: AiLimitError; kept: boolean; onOffers: () => void }) {
  const { isPatron } = useApp();
  return (
    <Card style={{ gap: 10, borderColor: colors.orange, borderWidth: 1.5 }}>
      <Body style={{ fontWeight: '700' }} size={18}>Vos textes du mois sont utilisés</Body>
      <Body size={15}>{error.message}</Body>
      <Body size={15} style={{ fontWeight: '600' }}>
        {kept ? 'Votre texte est toujours là : vous pouvez le modifier et le publier.' : 'Écrivez votre texte dans le cadre ci-dessous, puis publiez.'}
      </Body>
      {!error.team && (isPatron
        ? <Button title="Découvrir Vitrine Équipe" kind="secondary" onPress={onOffers} />
        : <Body soft size={15}>Pour en avoir plus, parlez de Vitrine Équipe à votre patron.</Body>)}
    </Card>
  );
}
