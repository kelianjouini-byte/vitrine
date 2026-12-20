import React from 'react';
import { ScrollView, View } from 'react-native';
import { BackButton, Body, Button, Title } from '../components/ui';
import { NetworkCards } from '../components/NetworkCards';
import { useApp } from '../lib/store';
import { deVille } from '../lib/team';

/**
 * Connecter Instagram et Facebook, sur un écran à part (au lieu de chercher en bas des Réglages).
 * Plusieurs boutiques : le titre dit laquelle. Juste après « Ajouter une boutique » (justAdded),
 * on propose de connecter tout de suite ses comptes à elle, avec « Plus tard ».
 */
export function Connect({ justAdded }: { justAdded?: boolean }) {
  const { back, business, team } = useApp();
  const many = (team?.shops.length ?? 0) > 1 && Boolean(business?.city);
  const here = many ? `boutique ${deVille(business?.city ?? '')}` : 'boutique';
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <BackButton onPress={back} />
        <Title size={26} style={{ flex: 1 }}>{justAdded ? `Votre ${here} est ajoutée` : many ? `Les réseaux de la ${here}` : 'Instagram et Facebook'}</Title>
      </View>
      <Body soft>
        {justAdded
          ? `Maintenant, reliez-la à son Instagram et à sa Page Facebook. Comme ça, ses posts partiront au bon endroit.`
          : many
            ? `Chaque boutique a ses propres comptes. Ici, ceux de la ${here} : ses posts partent seulement sur eux.`
            : 'Sans eux, Vitrine ne peut rien publier pour vous. On le fait une seule fois.'}
      </Body>
      <NetworkCards />
      {justAdded && <Button title="Plus tard" kind="ghost" onPress={back} />}
    </ScrollView>
  );
}
