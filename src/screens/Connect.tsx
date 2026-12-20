import React, { useState } from 'react';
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
  const { back, business, team, connections } = useApp();
  // Meta pas encore branché sur le serveur : on ne bloque pas le commerçant sur cet écran.
  const [metaReady, setMetaReady] = useState(true);
  const connected = ['instagram', 'facebook'].every((p) => connections.find((c) => c.platform === p)?.status === 'connected');
  const many = (team?.shops.length ?? 0) > 1 && Boolean(business?.city);
  const here = many ? `boutique ${deVille(business?.city ?? '')}` : 'boutique';
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {/* Boutique tout juste ajoutée : la connexion est obligatoire (sinon ses posts ne partiraient nulle part). */}
        {justAdded && metaReady && !connected ? null : <BackButton onPress={back} />}
        <Title size={26} style={{ flex: 1 }}>{justAdded ? `Votre ${here} est ajoutée` : many ? `Les réseaux de la ${here}` : 'Instagram et Facebook'}</Title>
      </View>
      <Body soft>
        {justAdded
          ? `Dernière étape : reliez-la à son Instagram et à sa Page Facebook. Comme ça, ses posts partiront au bon endroit.`
          : many
            ? `Chaque boutique a ses propres comptes. Ici, ceux de la ${here} : ses posts partent seulement sur eux.`
            : 'Sans eux, Vitrine ne peut rien publier pour vous. On le fait une seule fois.'}
      </Body>
      <NetworkCards onDone={justAdded ? back : undefined} onAvailability={setMetaReady} />
      {justAdded && connected && <Button title="Continuer" onPress={back} />}
    </ScrollView>
  );
}
