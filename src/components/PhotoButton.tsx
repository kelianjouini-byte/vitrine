import React, { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import { colors, greenGradient } from '../lib/theme';
import { CameraIcon, PlusIcon } from './icons';
import { useReduceMotion } from './GlassBackground';

const RING = 150;
const DISC = 128;
const useNativeDriver = Platform.OS !== 'web';

/**
 * Une onde qui part d'un bouton et s'efface, comme un caillou dans l'eau (gros bouton photo,
 * cartes Photo et Vidéo). `size` = taille du bouton, `radius` = son arrondi.
 */
export function Wave({ delay, still, size = RING, radius = RING / 2, color = colors.orange, width = 3 }: { delay: number; still: boolean; size?: number; radius?: number; color?: string; width?: number }) {
  const t = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    if (still) { t.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver }));
    const start = setTimeout(() => loop.start(), delay);
    return () => { clearTimeout(start); loop.stop(); };
  }, [t, still, delay]);
  if (still) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', width: size, height: size, borderRadius: radius, borderWidth: width, borderColor: color,
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.42] }) }],
      }}
    />
  );
}

/**
 * Le gros bouton rond de l'accueil : appareil photo, petit « + » orange, et des ondes orange
 * qui donnent envie d'appuyer. Purement visuel : c'est l'accueil qui gère l'appui.
 * Si le téléphone demande de réduire les animations, il n'y a pas d'ondes.
 */
export function PhotoButton({ ring = RING }: { ring?: number }) {
  const still = useReduceMotion();
  const disc = Math.round((ring * DISC) / RING);
  return (
    <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }} importantForAccessibility="no-hide-descendants">
      <Wave delay={0} still={still} size={ring} radius={ring / 2} />
      <Wave delay={1300} still={still} size={ring} radius={ring / 2} />
      <View style={{ width: ring, height: ring, borderRadius: ring / 2, backgroundColor: 'rgba(255,255,255,0.7)', borderWidth: 2, borderColor: colors.orange, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 22px 40px -14px rgba(31,95,69,0.5)' }}>
        <View style={{ ...greenGradient, width: disc, height: disc, borderRadius: disc / 2, alignItems: 'center', justifyContent: 'center' }}>
          <CameraIcon size={Math.round(disc * 0.4)} />
        </View>
        <View style={{ position: 'absolute', right: 6, bottom: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.orange, borderWidth: 3, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
          <PlusIcon size={22} color={colors.text} />
        </View>
      </View>
    </View>
  );
}
