import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Body, Chevron, IconTile } from './ui';
import { CheckIcon, ChevronDownIcon, PlusIcon, StoreIcon } from './icons';
import { colors, fonts } from '../lib/theme';
import { useApp } from '../lib/store';
import { shopLabel } from '../lib/team';

/**
 * Bouton en haut de l'accueil : la boutique ouverte. On appuie dessus pour en changer, ou en ajouter une (patron).
 * N'apparaît que s'il y a plusieurs boutiques (ou un patron qui peut en ajouter, via Réglages).
 */
export function ShopSwitcher() {
  const { business, team, switchShop, isPatron, go } = useApp();
  const [open, setOpen] = useState(false);
  const shops = team?.shops ?? [];
  if (shops.length < 2 || !business) return null;

  return (
    <>
      {/* Bande bien visible : dans quelle boutique on est, et « Changer » pour passer à une autre. */}
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Vous êtes dans la boutique ${shopLabel(business, true)}. Changer de boutique`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 22, minHeight: 64, backgroundColor: colors.green, opacity: pressed ? 0.9 : 1 })}
      >
        <StoreIcon size={26} color={colors.white} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, fontFamily: fonts.body }}>Vous êtes dans</Text>
          {/* Le nom de la ville en entier (2 lignes s'il le faut), jamais coupé par « … ». */}
          <Text numberOfLines={2} style={{ color: colors.white, fontWeight: '700', fontSize: 18, lineHeight: 22, fontFamily: fonts.body }}>{business.city || business.businessName}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 }}>
          <Text style={{ color: colors.white, fontWeight: '700', fontSize: 15, fontFamily: fonts.body }}>Changer</Text>
          <ChevronDownIcon size={16} color={colors.white} />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} accessibilityLabel="Fermer" style={{ flex: 1, backgroundColor: 'rgba(36,51,43,0.35)', justifyContent: 'flex-end' }}>
          <Pressable onPress={() => {}} style={{ margin: 12, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.97)', padding: 20, paddingTop: 14, width: '100%', maxWidth: 536, alignSelf: 'center' }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(36,51,43,0.18)', alignSelf: 'center', marginBottom: 14 }} />
            <Text style={{ fontFamily: fonts.title, fontSize: 21, fontWeight: '600', color: colors.text, marginBottom: 6 }}>Mes boutiques</Text>
            {shops.map((s) => {
              const current = s.id === business.id;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => { setOpen(false); if (!current && s.id) switchShop(s.id); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: current }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.08)' }}
                >
                  <IconTile size={42}><StoreIcon size={20} color={colors.green} /></IconTile>
                  <View style={{ flex: 1 }}>
                    <Body style={{ fontWeight: current ? '700' : '500' }}>{s.businessName}</Body>
                    <Body soft size={14}>{s.city}</Body>
                  </View>
                  {current ? <CheckIcon size={22} color={colors.green} /> : <Chevron />}
                </Pressable>
              );
            })}
            {isPatron && (
              <Pressable onPress={() => { setOpen(false); go({ name: 'shopAdd' }); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(36,51,43,0.08)' }}>
                <IconTile size={42}><PlusIcon size={20} color={colors.green} /></IconTile>
                <Text style={{ flex: 1, color: colors.green, fontWeight: '700', fontSize: 16, fontFamily: fonts.body }}>Ajouter une boutique</Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
