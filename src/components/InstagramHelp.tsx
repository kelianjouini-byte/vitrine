import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, useWindowDimensions, View } from 'react-native';
import { Body, Button, Title } from './ui';
import { ChevronDownIcon, FacebookIcon, InstagramIcon, LinkIcon } from './icons';
import { colors, fonts, glassSurface } from '../lib/theme';

/**
 * « Votre Instagram est-il prêt ? » : un petit questionnaire en 3 questions Oui / Non.
 * Pour publier, Meta demande un Instagram professionnel, une Page Facebook de la boutique,
 * et les deux reliés. Celui qui a tout répond 3 fois « Oui » et se connecte.
 * « Non / Je ne sais pas » montre seulement le chemin des boutons pour CETTE étape.
 * start : la question où commencer (après un échec, Vitrine sait déjà ce qui manque).
 */
type Step = { question: string; hint?: string; title: string; icon: React.ReactNode; tint: string; where: string; path: string[]; note?: string };
const STEPS: Step[] = [
  {
    question: 'Votre Instagram est-il en compte pro ?',
    hint: 'Sur votre profil Instagram, un bouton « Tableau de bord professionnel » apparaît.',
    title: 'Passer en compte pro',
    icon: <InstagramIcon color="#C13584" size={40} />,
    tint: '#FCE8F1',
    where: 'Dans Instagram, touchez :',
    path: ['Votre profil (votre photo, en bas à droite)', 'Les 3 traits, en haut à droite', 'Type de compte et outils', 'Passer à un compte professionnel'],
    note: 'Gratuit. Vos photos et vos abonnés restent.',
  },
  {
    question: 'Votre boutique a-t-elle sa Page Facebook ?',
    hint: 'Une Page au nom de la boutique, pas votre profil personnel.',
    title: 'Créer la Page Facebook',
    icon: <FacebookIcon color="#1877F2" size={40} />,
    tint: '#E7F0FD',
    where: 'Dans Facebook, touchez :',
    path: ['Menu', 'Pages', 'Créer'],
    note: 'Donnez le nom de la boutique et son métier. 2\u00A0minutes.',
  },
  {
    question: 'Votre Instagram est-il relié à cette Page ?',
    hint: 'Si vous ne savez pas, faites la vérification : elle prend 30 secondes.',
    title: 'Relier les deux',
    icon: <LinkIcon color={colors.green} size={40} />,
    tint: colors.greenSoft,
    where: 'Dans Instagram, sur votre profil, touchez :',
    path: ['Modifier le profil', 'Page', 'La Page de votre boutique'],
  },
];

/** Espaces insécables : « ? » ne part jamais seul à la ligne. */
const nb = (t: string) => t.replace(/« /g, '«\u00A0').replace(/ ([»?!:])/g, '\u00A0$1');

export function InstagramHelp({ visible, onClose, onDone, start = 0 }: { visible: boolean; onClose: () => void; onDone?: () => void; start?: number }) {
  const [i, setI] = useState(start);
  // false = la question ; true = le chemin des boutons pour faire l'étape.
  const [guide, setGuide] = useState(false);
  useEffect(() => { if (visible) { setI(Math.min(Math.max(start, 0), STEPS.length - 1)); setGuide(false); } }, [visible, start]);
  // Petit téléphone : tout plus serré, et le texte défile au-dessus des boutons au lieu de passer dessous.
  const compact = useWindowDimensions().height < 720;
  const step = STEPS[i];

  /** Étape suivante, ou fin du questionnaire : on lance la connexion. */
  const next = () => {
    setGuide(false);
    if (i < STEPS.length - 1) setI(i + 1);
    else if (onDone) onDone();
    else onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 20 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: compact ? 12 : 18, paddingBottom: 12 }}>
          {/* Où on en est : 3 points, celui de la question en vert. */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }} accessibilityLabel={`Question ${i + 1} sur ${STEPS.length}`}>
            {STEPS.map((s, k) => (
              <View key={s.title} style={{ width: k === i ? 26 : 10, height: 10, borderRadius: 5, backgroundColor: k <= i ? colors.green : 'rgba(36,51,43,0.15)' }} />
            ))}
          </View>

          <View style={{ alignItems: 'center', gap: compact ? 8 : 12, marginTop: compact ? 0 : 12 }}>
            <View style={{ width: compact ? 64 : 84, height: compact ? 64 : 84, borderRadius: compact ? 20 : 26, backgroundColor: step.tint, alignItems: 'center', justifyContent: 'center' }}>{step.icon}</View>
            <Title size={compact ? 24 : 28} style={{ textAlign: 'center' }}>{nb(guide ? step.title : step.question)}</Title>
          </View>

          {!guide ? (
            step.hint ? <Body soft center>{nb(step.hint)}</Body> : null
          ) : (
            <>
              <Body soft center>{nb(step.where)}</Body>
              {/* Le chemin : chaque bouton à toucher, dans l'ordre, relié par une petite flèche. */}
              <View style={{ alignItems: 'center' }}>
                {step.path.map((label, k) => (
                  <React.Fragment key={label}>
                    {k > 0 ? <ChevronDownIcon size={20} color={colors.green} /> : null}
                    <View style={{ ...glassSurface, borderRadius: 16, paddingVertical: compact ? 9 : 12, paddingHorizontal: 18, minWidth: 240, alignItems: 'center' }}>
                      <Body size={17} style={{ fontWeight: '700', fontFamily: fonts.body }} center>{label}</Body>
                    </View>
                  </React.Fragment>
                ))}
              </View>
              {step.note ? <Body soft size={15} center>{step.note}</Body> : null}
            </>
          )}
        </ScrollView>

        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 8 }}>
          {!guide ? (
            <>
              <Button title="Oui" onPress={next} />
              <Button title="Non / Je ne sais pas" kind="secondary" onPress={() => setGuide(true)} />
              <Button title={i > 0 ? 'Retour' : 'Fermer'} kind="ghost" onPress={() => (i > 0 ? setI(i - 1) : onClose())} />
            </>
          ) : (
            <>
              <Button title="C'est fait" onPress={next} />
              <Button title="Retour à la question" kind="ghost" onPress={() => setGuide(false)} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
