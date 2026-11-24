// QR scanner (expo-camera, phones). Requests camera permission and ignores
// codes while `paused`. The web build uses TicketScanner.web.js instead.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, type } from '../lib/theme';
import Button from './Button';
import { Camera } from './icons';

export default function TicketScanner({ paused, onScan }) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return (
      <View style={styles.box}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.box}>
        <Camera size={sizes.icon} color={colors.textSecondary} />
        <Text style={styles.text}>Allow the camera to scan runners' QR tickets.</Text>
        <Button
          title={permission.canAskAgain ? 'Allow camera' : 'Open phone settings'}
          variant="secondary"
          onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
        />
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={paused ? undefined : ({ data }) => onScan(data)}
      />
      {/* The square to hold the QR code in. */}
      <View style={styles.target} pointerEvents="none" />
      {paused ? <View style={styles.dim} pointerEvents="none" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  frame: {
    height: 300,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  target: {
    width: 200,
    height: 200,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
});
