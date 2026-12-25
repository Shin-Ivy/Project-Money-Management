import { PROOF_TYPES, type ProofType } from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

interface ProofCaptureViewProps {
  proofType: ProofType;
  onChangeProofType: (next: ProofType) => void;
  onCapturedUri: (uri: string) => void;
  onCancel: () => void;
  busy?: boolean;
}

/**
 * Expensify + Brex inspired Step-1 proof viewfinder:
 * - Top 3-segment Proof Type selector (RECEIPT [Scan] | ITEM | CONTEXT) + calm requirement note.
 * - Live expo-camera viewfinder with receipt guide frame when RECEIPT is selected.
 * - Bottom 3-control thumb bar (Gallery | 72px Pine Shutter | Flash) padded with safe-area insets.
 * - Graceful automatic fallback to OS camera/gallery picker when camera permission is denied.
 */
export function ProofCaptureView({
  proofType,
  onChangeProofType,
  onCapturedUri,
  onCancel,
  busy = false,
}: ProofCaptureViewProps) {
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [flash, setFlash] = useState<FlashMode>('off');
  const [takingPhoto, setTakingPhoto] = useState(false);

  async function handleTakeLivePhoto() {
    if (!cameraRef.current || takingPhoto || busy) return;
    setTakingPhoto(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
      });
      if (photo?.uri) {
        onCapturedUri(photo.uri);
      }
    } catch {
      Alert.alert('Camera Unavailable', 'Falling back to system camera picker.');
      await handleSystemPicker('camera');
    } finally {
      setTakingPhoto(false);
    }
  }

  async function handleSystemPicker(source: 'camera' | 'gallery') {
    if (busy) return;
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert(
        'Permission Needed',
        `Enable ${source} access in device settings to attach visual expense proof.`,
      );
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.9, allowsEditing: false });

    if (!result.canceled && result.assets[0]?.uri) {
      onCapturedUri(result.assets[0].uri);
    }
  }

  const labelForProof = (type: ProofType) =>
    type === 'RECEIPT' ? 'Receipt (Scan)' : type === 'ITEM' ? 'Item' : 'Context';

  const cameraGranted = Boolean(permission?.granted);

  return (
    <View style={[styles.container, { backgroundColor: palette.surfaceBgCanvas }]}>
      {/* Top Proof Policy & Segment Selector */}
      <View
        style={[
          styles.topPanel,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderBottomColor: palette.surfaceBorderGrid,
          },
        ]}
      >
        <View style={styles.topRow}>
          <Text
            style={[
              styles.policyText,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansMedium },
            ]}
          >
            Visual proof is required for every expense
          </Text>
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel="Cancel expense capture"
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={22} color={palette.surfaceTextPrimary} />
          </Pressable>
        </View>

        <View style={styles.segmentRow}>
          {PROOF_TYPES.map((type) => {
            const active = proofType === type;
            return (
              <Pressable
                key={type}
                onPress={() => onChangeProofType(type)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentBtn,
                  {
                    borderColor: active ? palette.accentPrimaryBg : palette.surfaceBorderControl,
                    backgroundColor: active ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontFamily: fonts.sansSemiBold,
                    color: active ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                  }}
                >
                  {labelForProof(type)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Center Live Viewfinder or Permission Fallback */}
      <View style={styles.viewfinderStage}>
        {cameraGranted ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            flash={flash}
          >
            {proofType === 'RECEIPT' ? (
              <View style={styles.guideOverlay} pointerEvents="none">
                <View style={styles.receiptGuideBox} />
                <Text style={[styles.guideCaption, { fontFamily: fonts.sansMedium }]}>
                  Align receipt inside frame for offline ML Kit + Gemini scan
                </Text>
              </View>
            ) : (
              <View style={styles.guideOverlay} pointerEvents="none">
                <Text style={[styles.guideCaption, { fontFamily: fonts.sansMedium }]}>
                  Capture {proofType.toLowerCase()} photo (AI scan skipped for non-receipt proof)
                </Text>
              </View>
            )}
          </CameraView>
        ) : (
          <View style={styles.fallbackCardWrap}>
            <View
              style={[
                styles.fallbackCard,
                {
                  backgroundColor: palette.surfaceBgSheet,
                  borderColor: palette.surfaceBorderGrid,
                },
              ]}
            >
              <Ionicons name="camera-outline" size={34} color={palette.accentPrimaryBg} />
              <Text
                style={{
                  fontSize: 16,
                  color: palette.surfaceTextPrimary,
                  fontFamily: fonts.sansBold,
                  textAlign: 'center',
                }}
              >
                Enable Camera Viewfinder
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: palette.surfaceTextSecondary,
                  fontFamily: fonts.sansRegular,
                  textAlign: 'center',
                  lineHeight: 20,
                }}
              >
                Grant camera access to snap receipts directly, or choose an existing photo from your
                gallery below.
              </Text>
              <Pressable
                onPress={() => void requestPermission()}
                style={[styles.fallbackBtn, { backgroundColor: palette.accentPrimaryBg }]}
              >
                <Text
                  style={{
                    color: palette.accentPrimaryText,
                    fontSize: 15,
                    fontFamily: fonts.sansSemiBold,
                  }}
                >
                  Allow Camera Access
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSystemPicker('camera')}
                style={[
                  styles.fallbackBtnOutline,
                  {
                    borderColor: palette.surfaceBorderControl,
                    backgroundColor: palette.surfaceBgSubtle,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.surfaceTextPrimary,
                    fontSize: 14,
                    fontFamily: fonts.sansSemiBold,
                  }}
                >
                  Open System Camera
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {busy || takingPhoto ? (
          <View style={[styles.busyScrim, { backgroundColor: palette.overlayScrim }]}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', marginTop: 10, fontFamily: fonts.sansSemiBold }}>
              Processing proof image...
            </Text>
          </View>
        ) : null}
      </View>

      {/* Bottom 3-Control Thumb Bar (Gallery | Shutter | Flash) */}
      <View
        style={[
          styles.thumbBar,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderTopColor: palette.surfaceBorderGrid,
            paddingBottom: Math.max(16, insets.bottom + 8),
          },
        ]}
      >
        <Pressable
          disabled={busy || takingPhoto}
          onPress={() => void handleSystemPicker('gallery')}
          accessibilityRole="button"
          accessibilityLabel="Pick proof photo from gallery"
          style={[
            styles.sideAction,
            {
              backgroundColor: palette.surfaceBgSubtle,
              borderColor: palette.surfaceBorderGrid,
            },
          ]}
        >
          <Ionicons name="images-outline" size={22} color={palette.surfaceTextPrimary} />
          <Text
            style={{
              fontSize: 11,
              color: palette.surfaceTextSecondary,
              fontFamily: fonts.sansMedium,
            }}
          >
            Gallery
          </Text>
        </Pressable>

        <Pressable
          disabled={busy || takingPhoto}
          onPress={() =>
            cameraGranted ? void handleTakeLivePhoto() : void handleSystemPicker('camera')
          }
          accessibilityRole="button"
          accessibilityLabel="Capture expense proof photo"
          style={[styles.shutterOuter, { borderColor: palette.accentPrimaryBg }]}
        >
          <View style={[styles.shutterInner, { backgroundColor: palette.accentPrimaryBg }]}>
            <Ionicons name="camera" size={26} color={palette.accentPrimaryText} />
          </View>
        </Pressable>

        <Pressable
          disabled={!cameraGranted || busy || takingPhoto}
          onPress={() => setFlash((prev) => (prev === 'off' ? 'on' : 'off'))}
          accessibilityRole="button"
          accessibilityLabel={`Flash ${flash === 'on' ? 'on' : 'off'}`}
          style={[
            styles.sideAction,
            {
              backgroundColor:
                flash === 'on' ? palette.feedbackWarningBg : palette.surfaceBgSubtle,
              borderColor:
                flash === 'on' ? palette.feedbackWarningBorder : palette.surfaceBorderGrid,
              opacity: cameraGranted ? 1 : 0.45,
            },
          ]}
        >
          <Ionicons
            name={flash === 'on' ? 'flash' : 'flash-off-outline'}
            size={22}
            color={flash === 'on' ? palette.feedbackWarningText : palette.surfaceTextPrimary}
          />
          <Text
            style={{
              fontSize: 11,
              color:
                flash === 'on' ? palette.feedbackWarningText : palette.surfaceTextSecondary,
              fontFamily: fonts.sansMedium,
            }}
          >
            {flash === 'on' ? 'Flash On' : 'Flash'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topPanel: {
    borderBottomWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  policyText: { fontSize: 12, flex: 1 },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  viewfinderStage: {
    flex: 1,
    backgroundColor: '#121311',
    justifyContent: 'center',
  },
  guideOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  receiptGuideBox: {
    width: '82%',
    height: '66%',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.78)',
    borderRadius: 12,
    borderStyle: 'dashed',
  },
  guideCaption: {
    color: '#FFFFFF',
    fontSize: 12,
    backgroundColor: 'rgba(18, 19, 17, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    textAlign: 'center',
  },
  fallbackCardWrap: { padding: 20 },
  fallbackCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  fallbackBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  fallbackBtnOutline: {
    width: '100%',
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyScrim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbBar: {
    borderTopWidth: 1,
    paddingTop: 14,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sideAction: {
    minWidth: 68,
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
  },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
