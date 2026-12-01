import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../lib/theme';
import { Button, Card, IconButton, T } from './ui';

export default function ReceiptCamera({ onPhoto, onClose, onLibrary }: { onPhoto: (uri: string) => void; onClose: () => void; onLibrary: () => void }) {
  const camera = useRef<CameraView>(null);
  const mounted = useRef(true);
  const capturing = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const insets = useSafeAreaInsets();
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function allowCamera() {
    try {
      if (permission?.canAskAgain) await requestPermission();
      else await Linking.openSettings();
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'Camera permission could not be requested.');
    }
  }

  async function capture() {
    if (!ready || capturing.current || !camera.current) return;
    capturing.current = true;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 1 });
      if (mounted.current) onPhoto(photo.uri);
    } catch (cause) {
      if (mounted.current) Alert.alert('Could not take photo', cause instanceof Error ? cause.message : 'Try again or upload a receipt photo.');
    } finally {
      capturing.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <View style={{ flex: 1, backgroundColor: colors.ink }}>
    {permission?.granted && !error ? <CameraView key={attempt} ref={camera} style={StyleSheet.absoluteFill} facing="back" mode="picture" onCameraReady={() => setReady(true)} onMountError={event => { setReady(false); setError(event.message); }} /> : null}
    <View style={{ position: 'absolute', top: insets.top + 16, left: 20 }}><IconButton icon="chevron-back" size={44} label="Close camera" onPress={onClose} /></View>
    {!permission ? <ActivityIndicator color={colors.cream} style={{ flex: 1 }} /> : !permission.granted || error ? <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
      <Card tone="field"><T size={18} weight="heavy">{error ? 'Camera unavailable' : 'Allow camera access'}</T><T color={colors.brownLight}>{error ?? 'ShelfLife uses your camera to photograph your receipt.'}</T>
        {error ? <Button label="Try camera again" onPress={() => { setError(null); setReady(false); setAttempt(value => value + 1); }} />
          : <Button label={permission.canAskAgain ? 'Allow camera' : 'Open settings'} onPress={() => { void allowCamera(); }} />}
        <Button variant="secondary" label="Upload from photos" onPress={onLibrary} />
      </Card>
    </View> : <>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom + 32, 48), alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Take receipt photo" accessibilityState={{ disabled: !ready || busy }} disabled={!ready || busy} onPress={capture} style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: colors.input, padding: 5, opacity: !ready || busy ? 0.5 : 1 }}>
          <View style={{ flex: 1, borderRadius: 40, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center' }}>{busy ? <ActivityIndicator color={colors.forest} /> : null}</View>
        </Pressable>
        <View style={{ position: 'absolute', left: 24, bottom: 20 }}><IconButton icon="images-outline" label="Choose receipt from photos" onPress={onLibrary} /></View>
      </View>
    </>}
  </View>;
}
