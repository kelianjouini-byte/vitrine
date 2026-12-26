import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, useWindowDimensions, View } from 'react-native';
import { Body, Button, Title } from './ui';
import { ChevronDownIcon, FacebookIcon, InstagramIcon, LinkIcon } from './icons';
import { colors, fonts, glassSurface } from '../lib/theme';

/**
 * Aide pas à pas « Votre Instagram est-il prêt ? ».
 * Pour publier, Meta demande : un Instagram professionnel, une Page Facebook de la boutique,
 * et les deux reliés. C'est le blocage le plus fréquent chez les commerçants.
 * Une étape par écran, presque sans texte : le chemin des boutons à toucher, dans l'ordre.
 */
type Step = { title: string; icon: React.ReactNode; tint: string; where: string; path: string[]; note?: string };
const STEPS: Step[] = [
  {
    title: 'Instagram en compte pro',
    icon: <InstagramIcon color="#C13584" size={40} />,
    tint: '#FCE8F1',
    where: 'Dans Instagram, touchez :',
    path: ['Votre photo, en bas à droite', 'Les 3 traits, en haut à droite', 'Type de compte et outils', 'Passer à un compte professionnel'],
    note: 'Gratuit. Vos photos et vos abonnés restent.',
  },
  {
    title: 'Une Page Facebook',
    icon: <FacebookIcon color="#1877F2" size={40} />,
    tint: '#E7F0FD',
    where: 'La boutique a déjà sa Page ? Passez à la suite. Sinon, dans Facebook :',
    path: ['Menu', 'Pages', 'Créer'],
  },
  {
    title: 'Relier les deux',
    icon: <LinkIcon color={colors.green} size={40} />,
    tint: colors.greenSoft,
    where: 'Dans Instagram, sur votre profil :',
    path: ['Modifier le profil', 'Page', 'La Page de votre boutique'],
  },
];

/** Espaces insécables : « ? » ne part jamais seul à la ligne. */
const nb = (t: string) => t.replace(/ ([»?!:])/g, '\u00A0$1');

export function InstagramHelp({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone?: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => { if (visible) setI(0); }, [visible]);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  // Petit téléphone : tout plus serré, et le texte défile au-dessus des boutons au lieu de passer dessous.
  const compact = useWindowDimensions().height < 720;
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 20 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: compact ? 12 : 18, paddingBottom: 12 }}>
          {/* Où on en est : 3 points, celui de l'étape en vert. */}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }} accessibilityLabel={`Étape ${i + 1} sur ${STEPS.length}`}>
            {STEPS.map((s, k) => (
              <View key={s.title} style={{ width: k === i ? 26 : 10, height: 10, borderRadius: 5, backgroundColor: k === i ? colors.green : 'rgba(36,51,43,0.15)' }} />
            ))}
          </View>

          <View style={{ alignItems: 'center', gap: compact ? 8 : 12 }}>
            <View style={{ width: compact ? 64 : 84, height: compact ? 64 : 84, borderRadius: compact ? 20 : 26, backgroundColor: step.tint, alignItems: 'center', justifyContent: 'center' }}>{step.icon}</View>
            {compact ? null : <Body soft size={15} style={{ fontWeight: '700' }} center>{`Étape ${i + 1} sur ${STEPS.length}`}</Body>}
            <Title size={compact ? 24 : 28} style={{ textAlign: 'center' }}>{step.title}</Title>
          </View>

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
        </ScrollView>

        <View style={{ width: '100%', maxWidth: 440, alignSelf: 'center', gap: 6 }}>
          {!last ? <Button title="Suivant" onPress={() => setI(i + 1)} />
            : onDone ? <Button title="C'est fait, je connecte" onPress={onDone} />
            : <Button title="C'est fait" onPress={onClose} />}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title={i > 0 ? 'Retour' : 'Fermer'} kind="ghost" onPress={() => (i > 0 ? setI(i - 1) : onClose())} /></View>
            {!last && onDone ? <View style={{ flex: 1 }}><Button title="Déjà fait" kind="ghost" onPress={onDone} /></View> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
