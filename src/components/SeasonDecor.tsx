import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useApp } from '../lib/store';
import { load, save } from '../lib/storage';
import { noelVariant, seasonFor, SEASONS, type MovingDates, type Season, type SeasonId } from '../lib/seasons';
import { blackFriday, easterSunday, fathersDay, mothersDay } from '../lib/events';
import { seasonItems, type Anim, type DecorItem, type Zone } from '../lib/seasonArt';
import { useReduceMotion } from './GlassBackground';

/**
 * Décorations de fêtes sur l'accueil (Noël, Pâques, Halloween...) : petites touches animées
 * très légèrement, qui bougent un peu avec le défilement. Purement décoratif : rien n'est cliquable.
 * - Désactivables dans Réglages (« Décorations de fêtes »).
 * - Si le téléphone demande de réduire les animations, elles restent immobiles.
 */

const useNativeDriver = Platform.OS !== 'web';

// Aperçu sur la version internet : « …/app/?fete=halloween » (et « &version=2 » pour Noël).
const preview = (() => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search);
  const id = q.get('fete') as SeasonId | null;
  return id && id in SEASONS ? { id, version: Math.max(0, Number(q.get('version') ?? 1) - 1) } : null;
})();

// Noël a 3 versions : à chaque ouverture de l'appli, on passe à la suivante (lu une seule fois par ouverture).
let launch: Promise<number> | null = null;
function launchNumber(): Promise<number> {
  if (!launch) launch = load<number>('decorTurn', 0).then((n) => { save('decorTurn', n + 1); return n; });
  return launch;
}

const movingDates = (y: number): MovingDates => ({ easter: easterSunday(y), mothers: mothersDay(y), fathers: fathersDay(y), blackFriday: blackFriday(y) });

export type ActiveSeason = { season: Season; variant: number };

/** Le thème du moment (ou null : hors période, ou décorations désactivées dans Réglages). */
export function useSeason(): ActiveSeason | null {
  const { prefs } = useApp();
  const season = useMemo(() => (preview ? SEASONS[preview.id] : seasonFor(new Date(), movingDates)), []);
  const [variant, setVariant] = useState<number | null>(preview ? preview.version : season?.id === 'noel' ? null : 0);
  useEffect(() => {
    if (!preview && season?.id === 'noel') launchNumber().then((n) => setVariant(noelVariant(n))).catch(() => setVariant(0));
  }, [season]);
  if (!season || prefs.seasonDecor === false || variant === null) return null;
  return { season, variant };
}

/** Défilement de l'accueil, pour l'effet de profondeur (les petits éléments traînent un peu). */
export const DecorScroll = createContext<Animated.Value | null>(null);

const DURATION: Record<Anim, number> = {
  fall: 5500, float: 3200, conf: 3600, twinkle: 1800, sparkle: 2200, burst: 3400, swing: 3400, sway: 4000, wig: 2600,
  note: 2800, leaf: 4500, bat: 2400, bob: 3000, spin: 40000, wave: 3000, flower: 3000, breathe: 3000, none: 0,
};
const ONE_WAY: Anim[] = ['burst', 'spin'];

const lerp = (t: Animated.Value, a: number | string, b: number | string) =>
  t.interpolate({ inputRange: [0, 1], outputRange: [a, b] as never });

function motion(anim: Anim, t: Animated.Value): { opacity?: Animated.AnimatedInterpolation<number>; transform: object[] } {
  switch (anim) {
    case 'fall': return { transform: [{ translateX: lerp(t, -3, 4) }, { translateY: lerp(t, -7, 8) }, { rotate: lerp(t, '-25deg', '30deg') }] };
    case 'float': return { transform: [{ translateY: lerp(t, 4, -8) }, { scale: lerp(t, 0.94, 1.06) }] };
    case 'conf': return { transform: [{ translateX: lerp(t, -3, 3) }, { translateY: lerp(t, -4, 6) }, { rotate: lerp(t, '-35deg', '40deg') }] };
    case 'twinkle': return { opacity: lerp(t, 0.45, 1) as Animated.AnimatedInterpolation<number>, transform: [] };
    case 'sparkle': return { opacity: lerp(t, 0.4, 1) as Animated.AnimatedInterpolation<number>, transform: [{ scale: lerp(t, 0.55, 1.1) }] };
    case 'burst': return {
      opacity: t.interpolate({ inputRange: [0, 0.25, 0.7, 1], outputRange: [0, 1, 0.9, 0] }),
      transform: [{ scale: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.3, 1.05, 1.15] }) }],
    };
    case 'swing': return { transform: [{ rotate: lerp(t, '-3.5deg', '3.5deg') }] };
    case 'sway': return { transform: [{ rotate: lerp(t, '-1.8deg', '1.8deg') }] };
    case 'wig': return { transform: [{ rotate: lerp(t, '-4deg', '4deg') }] };
    case 'note': return { transform: [{ translateY: lerp(t, 5, -8) }, { rotate: lerp(t, '-8deg', '8deg') }] };
    case 'leaf': return { transform: [{ translateX: lerp(t, -5, 5) }, { translateY: lerp(t, -6, 8) }, { rotate: lerp(t, '-30deg', '25deg') }] };
    case 'bat': return { transform: [{ translateX: lerp(t, -6, 6) }, { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [2, -3, 1] }) }, { scaleY: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 0.6, 1, 0.6, 1] }) }] };
    case 'bob': return { transform: [{ translateY: lerp(t, -6, 10) }] };
    case 'spin': return { transform: [{ rotate: lerp(t, '0deg', '360deg') }] };
    case 'wave': return { transform: [{ translateX: lerp(t, -5, 5) }] };
    case 'flower': return { transform: [{ rotate: lerp(t, '-12deg', '12deg') }, { scale: lerp(t, 0.95, 1.05) }] };
    case 'breathe': return { transform: [{ scale: lerp(t, 0.985, 1.015) }] };
    case 'none': return { transform: [] };
  }
}

function useLoop(anim: Anim, phase: number, still: boolean): Animated.Value {
  const t = useMemo(() => new Animated.Value(phase), [phase]);
  useEffect(() => {
    t.setValue(phase);
    if (still || anim === 'none') return;
    const dur = DURATION[anim];
    const oneWay = ONE_WAY.includes(anim);
    const easing = anim === 'spin' ? Easing.linear : anim === 'burst' ? Easing.out(Easing.quad) : Easing.inOut(Easing.sin);
    const to = (v: number, d: number) => Animated.timing(t, { toValue: v, duration: d, easing, useNativeDriver });
    // On démarre au milieu du mouvement (phase) pour que tout ne bouge pas en même temps.
    const run = Animated.sequence([
      to(1, (1 - phase) * dur),
      oneWay
        ? Animated.loop(Animated.sequence([Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver }), to(1, dur)]))
        : Animated.loop(Animated.sequence([to(0, dur), to(1, dur)])),
    ]);
    run.start();
    return () => run.stop();
  }, [t, anim, phase, still]);
  return t;
}

/** Où se place le dessin sur une largeur `width` (les dessins sont prévus pour 390 de large). */
function placeX(it: DecorItem, width: number): { left: number; w: number } {
  const [x0, , w] = it.vb;
  if (it.anchor === 'stretch') { const left = it.x + x0; return { left, w: width - left - (390 - (left + w)) }; }
  if (it.anchor === 'p') return { left: (it.x / 390) * width + x0, w };
  if (it.x < 120) return { left: it.x + x0, w };
  if (it.x > 270) return { left: width - 390 + it.x + x0, w };
  return { left: width / 2 + (it.x - 195) + x0, w };
}

/** Repère vertical de chaque zone sur l'accueil de référence (haut de page, centre du bouton, haut de la carte). */
const ZONE_Y: Record<Zone, number> = { top: 0, button: 225, card: 403 };

function Item({ it, width, still }: { it: DecorItem; width: number; still: boolean }) {
  const scroll = useContext(DecorScroll);
  const t = useLoop(it.anim, it.phase, still);
  const { left, w } = placeX(it, width);
  const [, y0, , h] = it.vb;
  const m = motion(it.anim, t);
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${it.vb.join(' ')}"${it.anchor === 'stretch' ? ' preserveAspectRatio="none"' : ''}>${it.svg}</svg>`;
  // Profondeur : le dessin descend un peu quand on fait défiler, il « traîne » derrière la page.
  const lag = scroll && it.k && !still ? { transform: [{ translateY: Animated.multiply(scroll, it.k) }] } : null;
  return (
    <Animated.View style={[{ position: 'absolute', left, top: it.y - ZONE_Y[it.zone] + y0, width: w, height: h }, lag]}>
      <Animated.View style={{ flex: 1, opacity: m.opacity, transform: m.transform as never, transformOrigin: `${-it.vb[0]}px ${-y0}px` }}>
        <SvgXml xml={xml} width={w} height={h} />
      </Animated.View>
    </Animated.View>
  );
}

/** Les dessins d'une zone de l'accueil, posés par-dessus sans gêner les boutons. */
export function SeasonDecor({ active, zone, style }: { active: ActiveSeason | null; zone: Zone; style?: object }) {
  const still = useReduceMotion();
  const [width, setWidth] = useState(0);
  const items = useMemo(() => (active ? seasonItems(active.season.id, active.variant).filter((i) => i.zone === zone) : []), [active, zone]);
  if (!items.length) return null;
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 0, overflow: 'visible' }, style]}>
      {width > 0 && items.map((it, i) => <Item key={`${active!.season.id}-${active!.variant}-${i}`} it={it} width={width} still={still} />)}
    </View>
  );
}
