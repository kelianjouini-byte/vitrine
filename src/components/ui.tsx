import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle, type StyleProp } from 'react-native';
import { brand, colors, fonts, glass, glassSurface, greenGradient, radius } from '../lib/theme';
import { BackIcon, CheckIcon, ChevronDownIcon, ChevronIcon, FacebookMark, InstagramMark, LockIcon, VideoIcon } from './icons';
import type { Platform, Post, SocialConnection } from '../lib/types';
import { isBackendConfigured } from '../lib/config';

export function Title({ children, size = 26, style }: { children: React.ReactNode; size?: number; style?: StyleProp<any> }) {
  return <Text style={[{ fontFamily: fonts.title, fontSize: size, color: colors.text, fontWeight: '600' }, style]}>{children}</Text>;
}

export function Body({ children, soft, size = 16, style, center }: { children: React.ReactNode; soft?: boolean; size?: number; style?: StyleProp<any>; center?: boolean }) {
  return (
    <Text style={[{ fontFamily: fonts.body, fontSize: size, lineHeight: size * 1.4, color: soft ? colors.textSoft : colors.text, textAlign: center ? 'center' : 'left' }, style]}>
      {children}
    </Text>
  );
}

/** Petite ligne rassurante sous le bouton de paiement : cadenas + « Paiement sécurisé par stripe ». */
export function SecurePayment() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }} accessible accessibilityLabel="Paiement sécurisé par Stripe">
      <LockIcon size={15} color={colors.textSoft} />
      <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.textSoft }}>Paiement sécurisé par</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: '#635BFF' }}>stripe</Text>
    </View>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger';
/** small : texte un peu plus petit, pour 2 boutons côte à côte sur un petit téléphone (sinon le texte passe sur 2 lignes). */
export function Button({ title, onPress, kind = 'primary', loading, disabled, icon, style, small }: { title: string; onPress?: () => void; kind?: BtnKind; loading?: boolean; disabled?: boolean; icon?: React.ReactNode; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const bg = { primary: colors.green, secondary: glass.bgStrong, ghost: 'transparent', danger: glass.bgStrong }[kind];
  const off = Boolean(disabled) && !loading;
  const fg = off && kind === 'primary' ? colors.textSoft : { primary: colors.white, secondary: colors.green, ghost: colors.textSoft, danger: colors.redText }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        kind === 'primary' && (off ? s.btnOff : s.btnPrimary),
        kind !== 'primary' && { backgroundColor: bg },
        { opacity: off && kind !== 'primary' ? 0.55 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        kind === 'secondary' && { borderWidth: 1.5, borderColor: colors.green },
        kind === 'danger' && { borderWidth: 1.5, borderColor: colors.red },
        kind === 'ghost' && { minHeight: 44 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 6 : 10 }}>
          {icon}
          <Text style={{ color: fg, fontSize: kind === 'ghost' || small ? 16 : 18, fontWeight: '700', fontFamily: fonts.body }}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const inner = <View style={[s.card, style]}>{children}</View>;
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>{inner}</Pressable> : inner;
}

const BADGES = {
  green: [colors.greenSoft, colors.green],
  orange: [colors.orangeSoft, colors.orangeText],
  sand: [colors.sandSoft, colors.sandText],
  grey: ['#EEF1ED', colors.textSoft],
  red: [colors.redSoft, colors.redText],
} as const;
export function Badge({ text, tone = 'grey' }: { text: string; tone?: keyof typeof BADGES }) {
  const [bg, fg] = BADGES[tone];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
      <Text style={{ color: fg, fontSize: 14, fontWeight: '700', fontFamily: fonts.body }}>{text}</Text>
    </View>
  );
}

export function DateTile({ date, tone = 'orange' }: { date: Date; tone?: keyof typeof BADGES }) {
  const [bg, fg] = BADGES[tone];
  const months = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
  return (
    <View style={{ width: 54, height: 58, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.title, fontSize: 22, fontWeight: '700', color: fg }}>{date.getDate()}</Text>
      <Text style={{ fontSize: 12, fontWeight: '700', color: fg, letterSpacing: 0.5 }}>{months[date.getMonth()]}</Text>
    </View>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, fontFamily: fonts.body }}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.placeholder}
        {...props}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        style={[s.input, focused ? s.inputFocus : null, error ? { borderColor: colors.red } : null, props.multiline ? { minHeight: 96, textAlignVertical: 'top', paddingTop: 14 } : null]}
      />
      {error ? <Text style={{ color: colors.redText, fontSize: 15, fontWeight: '600', fontFamily: fonts.body }}>{error}</Text> : hint ? <Text style={{ color: colors.textSoft, fontSize: 15, lineHeight: 21 }}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 999, borderWidth: 1.5, borderColor: selected ? colors.green : 'rgba(36,51,43,0.28)', backgroundColor: selected ? colors.greenSoft : glass.bgStrong }}
    >
      <Text style={{ fontSize: 16, color: selected ? colors.green : colors.text, fontWeight: selected ? '700' : '500', fontFamily: fonts.body }}>{label}</Text>
    </Pressable>
  );
}

/** Les 7 jours de la semaine à cocher : jours de fermeture de la boutique (0 = lundi). */
export function ClosedDaysPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const names = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {names.map((n, i) => {
        const on = value.includes(i);
        return (
          <Pressable key={n} onPress={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${n} : boutique fermée`}
            style={{ flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.green : 'rgba(36,51,43,0.10)', backgroundColor: on ? colors.greenSoft : 'rgba(255,255,255,0.82)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontWeight: '700', fontSize: 15, color: on ? colors.green : colors.text, fontFamily: fonts.body }}>{n.slice(0, 3)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bandeau d'information honnête : fonctionnalité pas encore branchée, erreur, etc. */
export function Notice({ tone = 'orange', title, text }: { tone?: 'orange' | 'red' | 'green'; title: string; text?: string }) {
  const bg = { orange: colors.orangeSoft, red: colors.redSoft, green: colors.greenSoft }[tone];
  const fg = { orange: colors.orangeText, red: colors.redText, green: colors.green }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.md, padding: 14, gap: 4 }}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: 16, fontFamily: fonts.body }}>{title}</Text>
      {text ? <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21, fontFamily: fonts.body }}>{text}</Text> : null}
    </View>
  );
}

/** Bouton rond « Retour » en verre, en haut des écrans secondaires. */
export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Retour" style={({ pressed }) => [s.round, { opacity: pressed ? 0.8 : 1 }]}>
      <BackIcon color={colors.text} size={20} />
    </Pressable>
  );
}

/** Petite pastille colorée qui porte une icône au trait (cartes de l'accueil, bilan...). */
export function IconTile({ children, tone = 'green', size = 48 }: { children: React.ReactNode; tone?: 'green' | 'orange'; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: tone === 'green' ? 'rgba(220,239,227,0.9)' : 'rgba(252,239,217,0.9)', alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </View>
  );
}

/**
 * Volet repliable : une ligne (icône, titre, petit résumé) qu'on touche pour ouvrir ou refermer.
 * Fermé par défaut : l'écran reste court, et on n'ouvre que ce qui nous intéresse.
 */
export function Fold({ icon, title, summary, children, tone = 'green' }: { icon: React.ReactNode; title: string; summary?: string; children: React.ReactNode; tone?: 'green' | 'orange' }) {
  const [open, setOpen] = React.useState(false);
  return (
    <View style={s.card}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={summary ? `${title}. ${summary}` : title}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, opacity: pressed ? 0.75 : 1 })}>
        <IconTile tone={tone} size={44}>{icon}</IconTile>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 17, fontWeight: '700', color: colors.text }}>{title}</Text>
          {summary ? <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 15, color: colors.textSoft }}>{summary}</Text> : null}
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><ChevronDownIcon size={22} color={colors.green} /></View>
      </Pressable>
      {open && <View style={{ marginTop: 14, gap: 10 }}>{children}</View>}
    </View>
  );
}

/** Flèche discrète au bout d'une carte cliquable. */
export const Chevron = ({ color = colors.green }: { color?: string }) => <ChevronIcon size={20} color={color} />;

const s = StyleSheet.create({
  round: { ...glassSurface, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '700', letterSpacing: 1, color: colors.textSoft, textTransform: 'uppercase', fontFamily: fonts.body },
  btn: { minHeight: 58, borderRadius: radius.md + 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnOff: { backgroundColor: colors.greenSoft, borderWidth: 1.5, borderColor: 'rgba(47,118,88,0.25)' },
  btnPrimary: { ...greenGradient, boxShadow: '0px 12px 24px -12px rgba(31,95,69,0.6)' },
  card: { ...glassSurface, borderRadius: radius.lg - 2, padding: 16 },
  netCard: { ...glassSurface, flex: 1, minHeight: 150, borderRadius: radius.lg - 4, borderWidth: 2, borderColor: glass.edge, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 8, gap: 4 },
  netLogo: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  netCheck: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: 'rgba(36,51,43,0.18)', backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  inputFocus: { borderColor: colors.green, borderWidth: 2, outlineStyle: 'none' } as any,
  input: { minHeight: 54, borderRadius: 14, borderWidth: 1.5, borderColor: colors.fieldLine, backgroundColor: glass.bgStrong, paddingHorizontal: 16, fontSize: 17, color: colors.text, fontFamily: fonts.body },
});

/**
 * « Publier sur » : Instagram et/ou Facebook (au moins un reste coché). Sert aux posts et aux stories.
 * Deux grandes cartes avec le vrai logo, aux couleurs de chaque réseau adoucies pour le thème.
 */
const isConnected = (p: Platform, connections: SocialConnection[]) => connections.find((c) => c.platform === p)?.status === 'connected';
const NET_NAME: Record<Platform, string> = { instagram: 'Instagram', facebook: 'Facebook' };

/** Réseaux cochés au départ : ceux qui sont connectés (les deux si aucun ne l'est encore). */
export function defaultPlatforms(connections: SocialConnection[]): Platform[] {
  const on = (['instagram', 'facebook'] as Platform[]).filter((p) => isConnected(p, connections));
  return on.length ? on : ['instagram', 'facebook'];
}

/** Réseaux cochés mais pas connectés : tant qu'il y en a, on ne laisse pas publier (sinon faux « envoyé » puis échec). */
export function unconnectedPlatforms(value: Platform[], connections: SocialConnection[]): Platform[] {
  return isBackendConfigured ? value.filter((p) => !isConnected(p, connections)) : [];
}

export function PlatformPicker({ value, onChange, connections, onConnect, keepNote }: { value: Platform[]; onChange: (p: Platform[]) => void; connections: SocialConnection[]; onConnect?: () => void; keepNote?: string }) {
  const toggle = (p: Platform) => onChange(value.includes(p) ? (value.length > 1 ? value.filter((x) => x !== p) : value) : [...value, p]);
  // onConnect n'est donné qu'à celui qui publie lui-même (le patron) : un employé envoie au patron, qui publie.
  const missing = onConnect ? unconnectedPlatforms(value, connections) : [];
  const all = missing.length === value.length;
  return (
    <View style={{ gap: 10 }}>
      <Body style={{ fontWeight: '600' }}>Publier sur</Body>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {(['instagram', 'facebook'] as Platform[]).map((p) => {
          const on = value.includes(p);
          const conn = connections.find((c) => c.platform === p)?.status === 'connected';
          const b = brand[p];
          const name = p === 'instagram' ? 'Instagram' : 'Facebook';
          return (
            <Pressable key={p} onPress={() => toggle(p)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Publier sur ${name}`}
              style={({ pressed }) => [s.netCard, on ? { backgroundColor: b.soft, borderColor: b.line, borderWidth: 2 } : null, { opacity: pressed ? 0.85 : 1 }]}>
              <View style={[s.netCheck, on ? (conn || !isBackendConfigured ? { backgroundColor: colors.green, borderColor: colors.green } : { backgroundColor: colors.orange, borderColor: colors.orange }) : null]}>
                {on && <CheckIcon size={16} color="#fff" />}
              </View>
              <View style={[s.netLogo, b.tile, { opacity: on ? 1 : 0.45 }]}>
                {p === 'instagram' ? <InstagramMark size={34} /> : <FacebookMark size={38} />}
              </View>
              <Text style={{ color: on ? colors.text : colors.textSoft, fontWeight: '700', fontSize: 18, fontFamily: fonts.body }}>{name}</Text>
              <Text style={{ color: conn ? colors.green : colors.textSoft, fontSize: 14, fontFamily: fonts.body, textAlign: 'center' }}>{conn ? 'Connecté' : 'pas encore connecté'}</Text>
            </Pressable>
          );
        })}
      </View>
      {missing.length > 0 && (
        <View style={{ gap: 10 }}>
          <Notice tone="orange"
            title={all ? (value.length > 1 ? 'Instagram et Facebook ne sont pas encore connectés' : `${NET_NAME[value[0]]} n'est pas encore connecté`) : `${NET_NAME[missing[0]]} n'est pas connecté`}
            text={all ? 'Sans eux, rien ne peut partir. Connectez-les d\'abord, ça prend une minute.' : `Décochez ${NET_NAME[missing[0]]} pour publier seulement sur ${NET_NAME[value.find((p) => !missing.includes(p))!]}, ou connectez-le.`} />
          <Button title="Connecter mes réseaux" kind="secondary" onPress={onConnect!} />
          {all && <Body soft size={14} center>{keepNote ?? 'Après la connexion, il faudra refaire celle-ci. On ne le fait qu\'une fois.'}</Body>}
        </View>
      )}
    </View>
  );
}

/**
 * Employé : pas de cartes Instagram / Facebook ni de « Connecter » (c'est le patron qui s'en occupe).
 * S'il publie seul et que les réseaux de la boutique ne sont pas connectés, on lui dit simplement qui peut le faire.
 */
export function PatronNetworksNote({ connections, patron, canPublish }: { connections: SocialConnection[]; patron?: string; canPublish: boolean }) {
  if (!canPublish || !unconnectedPlatforms(['instagram', 'facebook'], connections).length) return null;
  const who = patron?.trim() || 'votre patron';
  return <Notice tone="orange" title="Instagram et Facebook ne sont pas encore connectés" text={`C'est ${who} qui s'en occupe. En attendant, gardez votre post pour plus tard.`} />;
}

/** Vignette d'un post, d'un Reel ou d'une story (Mes posts, bilan). Une story vidéo n'a pas d'image gardée : on montre une icône. */
export function PostThumb({ post, width, height }: { post: Post; width: number; height: number }) {
  const tag = post.kind === 'story' ? 'Story' : post.mediaType === 'video' ? 'Reel' : (post.photoCount ?? 1) > 1 ? `${post.photoCount} photos` : null;
  return (
    <View style={{ width, height, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
      {post.imageUri
        ? <Image source={{ uri: post.imageUri }} style={{ width, height }} />
        : <VideoIcon size={28} color={colors.green} />}
      {tag && (
        <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(20,28,23,0.75)', borderRadius: 8, paddingHorizontal: 5 }}>
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{tag}</Text>
        </View>
      )}
    </View>
  );
}

/**
 * Pastille avec un chiffre. Rouge : quelque chose à faire (posts à valider). Verte : une bonne nouvelle
 * (nouveaux j'aime et commentaires, choix de Kelian). Sans chiffre : simple point.
 */
export function CountBadge({ n, label, tone = 'red' }: { n?: number; label?: string; tone?: 'red' | 'green' }) {
  const bg = tone === 'green' ? colors.green : '#D93B30';
  return n ? (
    <View accessibilityLabel={label} style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' }}>
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800', fontFamily: fonts.body }}>{n > 9 ? '9+' : n}</Text>
    </View>
  ) : (
    <View accessibilityLabel={label} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: bg }} />
  );
}
