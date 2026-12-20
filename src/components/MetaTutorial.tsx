import React, { useState } from 'react';
import { Modal, Platform as RNPlatform, View } from 'react-native';
import { Asset } from 'expo-asset';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Body, Button } from './ui';
import { colors } from '../lib/theme';

const VIDEO = require('../../assets/videos/tuto-connexion-facebook.mp4');

/**
 * Mini vidéo (25 s, sans son) montrée juste avant d'ouvrir la page Facebook :
 * un rond orange touche le bon bouton sur chaque écran de Meta.
 * « J'ai compris, c'est parti » lance la vraie connexion.
 */
export function MetaTutorial({ visible, onGo, onClose, hint }: { visible: boolean; onGo: () => void; onClose: () => void; hint?: string }) {
  // Changer la clé relance la vidéo depuis le début (« Revoir »).
  const [round, setRound] = useState(0);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#F8FAF7', paddingTop: 16, paddingBottom: 20, paddingHorizontal: 16, gap: 10 }}>
        {/* Plusieurs boutiques : la phrase qui compte, au-dessus de la vidéo. */}
        {hint ? (
          <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.greenSoft, borderRadius: 18, padding: 14 }}>
            <Body style={{ fontWeight: '700', color: colors.greenDark }} center>{hint}</Body>
          </View>
        ) : null}
        <View style={{ flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
          {visible ? <TutorialVideo key={round} /> : null}
        </View>
        <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 6 }}>
          <Button title="J'ai compris, c'est parti" onPress={onGo} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Revoir" kind="ghost" onPress={() => setRound((r) => r + 1)} /></View>
            <View style={{ flex: 1 }}><Button title="Annuler" kind="ghost" onPress={onClose} /></View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function TutorialVideo() {
  const uri = Asset.fromModule(VIDEO).uri;
  if (RNPlatform.OS === 'web') {
    return React.createElement('video', {
      src: uri, autoPlay: true, muted: true, playsInline: true,
      style: { width: '100%', height: '100%', objectFit: 'contain', background: '#F8FAF7' },
    });
  }
  return <NativeVideo uri={uri} />;
}

function NativeVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.muted = true; p.loop = false; p.play(); });
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} />;
}
