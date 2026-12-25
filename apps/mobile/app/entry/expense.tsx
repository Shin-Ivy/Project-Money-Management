import {
  getTodayWibIsoDate,
  isValidIsoDate,
  type CategoryItem,
  type ProofType,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IdrAmountInput } from '@/components/idr-amount-input';
import { ProofCaptureView } from '@/components/proof-capture-view';
import { ProofTypeBadge } from '@/components/status-badge';
import { WalletPickerList } from '@/components/wallet-picker-list';
import { ApiError, mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { sanitizeIdrDigits } from '@/lib/format-input';
import {
  prepareProofImage,
  uploadProofToR2,
  type PreparedProofImage,
} from '@/lib/image-proof';
import { extractReceiptTextOnDevice } from '@/lib/ocr';
import { useTheme } from '@/lib/theme';

export default function ExpenseEntryScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [step, setStep] = useState<'capture' | 'review'>('capture');
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [proofType, setProofType] = useState<ProofType>('RECEIPT');
  const [preparedImage, setPreparedImage] = useState<PreparedProofImage | null>(null);
  const [processingCapture, setProcessingCapture] = useState(false);

  const [scanningStage, setScanningStage] = useState<string | null>(null);
  const [aiDraftMeta, setAiDraftMeta] = useState<{
    usedAi: boolean;
    message: string;
    tone: 'positive' | 'warning' | 'neutral';
  } | null>(null);

  const [amountDigits, setAmountDigits] = useState('');
  const [merchant, setMerchant] = useState('');
  const [notes, setNotes] = useState('');
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [purchaseDate, setPurchaseDate] = useState(() => getTodayWibIsoDate());
  const [status, setStatus] = useState<'PAID' | 'UNPAID'>('PAID');
  const [paymentDate, setPaymentDate] = useState(() => getTodayWibIsoDate());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    Promise.all([mobileApi.getWallets(token), mobileApi.getCategories(token)])
      .then(([wRes, cRes]) => {
        setWallets(wRes.wallets);
        if (wRes.wallets[0]) setWalletId(wRes.wallets[0].id);
        setCategories(cRes.categories.filter((c) => c.type === 'EXPENSE'));
      })
      .catch(() => {
        Alert.alert('Load Failed', 'Could not load wallets and categories.');
      });
  }, [token]);

  async function handleCapturedUri(uri: string) {
    if (!token) return;
    setProcessingCapture(true);
    setAiDraftMeta(null);

    try {
      const prepared = await prepareProofImage(uri);
      setPreparedImage(prepared);
      setStep('review');
      setProcessingCapture(false);

      if (proofType !== 'RECEIPT') {
        setAiDraftMeta({
          usedAi: false,
          tone: 'neutral',
          message: `Attached as ${proofType} proof. Enter expense details below.`,
        });
        return;
      }

      // Non-blocking hybrid pipeline: Offline ML Kit OCR -> Gemini text structurer
      setScanningStage('Reading receipt text on device (ML Kit)...');
      const ocr = await extractReceiptTextOnDevice(prepared.uri);

      if (!ocr.eligibleForAi) {
        setScanningStage(null);
        setAiDraftMeta({
          usedAi: false,
          tone: 'neutral',
          message:
            'Receipt text could not be read clearly on device. Proof is attached; fill fields manually.',
        });
        return;
      }

      setScanningStage('Structuring receipt summary with Gemini...');
      try {
        const parsed = await mobileApi.parseReceiptText(token, ocr.rawText);
        if (parsed.draft.amount) {
          setAmountDigits(sanitizeIdrDigits(String(parsed.draft.amount)));
        }
        if (parsed.draft.merchant_or_title) {
          setMerchant(parsed.draft.merchant_or_title);
        }
        if (parsed.draft.purchase_date) {
          setPurchaseDate(parsed.draft.purchase_date);
          setPaymentDate(parsed.draft.purchase_date);
        }
        if (parsed.draft.category_id) {
          setCategoryId(parsed.draft.category_id);
        }
        setAiDraftMeta({
          usedAi: true,
          tone: 'positive',
          message: `AI Draft (${parsed.quota.used}/${parsed.quota.limit} daily scans used) - Verify fields before saving.`,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 429) {
          setAiDraftMeta({
            usedAi: false,
            tone: 'warning',
            message:
              'Daily AI scan limit reached (40/day). Proof attached; complete fields manually.',
          });
        } else {
          setAiDraftMeta({
            usedAi: false,
            tone: 'neutral',
            message: 'Gemini parsing unavailable right now. Complete fields manually.',
          });
        }
      } finally {
        setScanningStage(null);
      }
    } catch (err) {
      setProcessingCapture(false);
      Alert.alert('Image Error', err instanceof Error ? err.message : 'Failed to process photo.');
    }
  }

  async function handleSave() {
    if (!token) return;
    if (!preparedImage) {
      Alert.alert('Proof Required', 'Capture or choose a proof photo first.');
      setStep('capture');
      return;
    }

    const amount = Number(amountDigits);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive whole integer IDR amount.');
      return;
    }
    if (!merchant.trim()) {
      Alert.alert('Merchant Required', 'Enter a merchant or expense title.');
      return;
    }
    if (!walletId) {
      Alert.alert('Wallet Required', 'Select a source wallet.');
      return;
    }
    if (!isValidIsoDate(purchaseDate.trim())) {
      Alert.alert('Invalid Purchase Date', 'Use YYYY-MM-DD calendar format.');
      return;
    }
    if (status === 'PAID' && !isValidIsoDate(paymentDate.trim())) {
      Alert.alert('Invalid Payment Date', 'Use YYYY-MM-DD calendar format.');
      return;
    }

    setSubmitting(true);
    try {
      const proofKey = await uploadProofToR2(token, preparedImage);
      await mobileApi.createTransaction(token, {
        type: 'EXPENSE',
        wallet_id: walletId,
        category_id: categoryId,
        amount,
        merchant_or_title: merchant.trim(),
        notes: notes.trim() || null,
        purchase_date: purchaseDate.trim(),
        payment_date: status === 'PAID' ? paymentDate.trim() : null,
        status,
        proof_type: proofType,
        proof_object_key: proofKey,
      });
      router.back();
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not save expense.');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'capture') {
    return (
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: palette.surfaceBgSheet }}>
        <ProofCaptureView
          proofType={proofType}
          onChangeProofType={setProofType}
          onCapturedUri={(uri) => void handleCapturedUri(uri)}
          onCancel={() => (preparedImage ? setStep('review') : router.back())}
          busy={processingCapture}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
    >
      {/* Review Header */}
      <View
        style={[
          styles.reviewHeader,
          {
            paddingTop: Math.max(12, insets.top + 6),
            backgroundColor: palette.surfaceBgSheet,
            borderBottomColor: palette.surfaceBorderGrid,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close expense form"
          style={styles.headerBtn}
        >
          <Ionicons name="close" size={22} color={palette.surfaceTextPrimary} />
        </Pressable>
        <Text
          style={{
            fontSize: 16,
            color: palette.surfaceTextPrimary,
            fontFamily: fonts.sansSemiBold,
          }}
        >
          Review Expense Draft
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Attached Proof Strip */}
        {preparedImage ? (
          <View
            style={[
              styles.proofStrip,
              {
                backgroundColor: palette.surfaceBgSheet,
                borderColor: palette.surfaceBorderGrid,
              },
            ]}
          >
            <Image source={{ uri: preparedImage.uri }} style={styles.thumb} resizeMode="cover" />
            <View style={{ flex: 1, gap: 4 }}>
              <ProofTypeBadge proofType={proofType} />
              <Text
                style={{
                  fontSize: 12,
                  color: palette.surfaceTextMuted,
                  fontFamily: fonts.sansRegular,
                }}
              >
                EXIF stripped ({Math.round(preparedImage.fileSize / 1024)} KB)
              </Text>
            </View>
            <Pressable
              onPress={() => setStep('capture')}
              style={[
                styles.retakeBtn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor: palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 13,
                  color: palette.surfaceTextPrimary,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
                Change
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Non-blocking ML Kit / Gemini Status or AI Draft Provenance Banner */}
        {scanningStage ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: palette.surfaceBgSubtle,
                borderColor: palette.surfaceBorderGrid,
              },
            ]}
          >
            <ActivityIndicator size="small" color={palette.accentPrimaryBg} />
            <Text
              style={{
                flex: 1,
                fontSize: 13,
                color: palette.surfaceTextPrimary,
                fontFamily: fonts.sansMedium,
              }}
            >
              {scanningStage}
            </Text>
          </View>
        ) : aiDraftMeta ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor:
                  aiDraftMeta.tone === 'positive'
                    ? palette.feedbackPositiveBg
                    : aiDraftMeta.tone === 'warning'
                      ? palette.feedbackWarningBg
                      : palette.surfaceBgSubtle,
                borderColor:
                  aiDraftMeta.tone === 'positive'
                    ? palette.feedbackPositiveBorder
                    : aiDraftMeta.tone === 'warning'
                      ? palette.feedbackWarningBorder
                      : palette.surfaceBorderGrid,
              },
            ]}
          >
            <Ionicons
              name={
                aiDraftMeta.usedAi
                  ? 'checkmark-circle-outline'
                  : aiDraftMeta.tone === 'warning'
                    ? 'alert-circle-outline'
                    : 'information-circle-outline'
              }
              size={18}
              color={
                aiDraftMeta.tone === 'positive'
                  ? palette.feedbackPositiveText
                  : aiDraftMeta.tone === 'warning'
                    ? palette.feedbackWarningText
                    : palette.surfaceTextSecondary
              }
            />
            <Text
              style={{
                flex: 1,
                fontSize: 13,
                color:
                  aiDraftMeta.tone === 'positive'
                    ? palette.feedbackPositiveText
                    : aiDraftMeta.tone === 'warning'
                      ? palette.feedbackWarningText
                      : palette.surfaceTextSecondary,
                fontFamily: fonts.sansMedium,
              }}
            >
              {aiDraftMeta.message}
            </Text>
          </View>
        ) : null}

        {/* Oversized IDR Amount Input */}
        <IdrAmountInput digits={amountDigits} onChangeDigits={setAmountDigits} />

        {/* Grouped Metadata Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
          ]}
        >
          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Merchant / Title
          </Text>
          <TextInput
            value={merchant}
            onChangeText={setMerchant}
            placeholder="Merchant or description"
            placeholderTextColor={palette.surfaceTextMuted}
            style={[
              styles.input,
              {
                color: palette.surfaceTextPrimary,
                borderColor: palette.surfaceBorderControl,
                fontFamily: fonts.sansRegular,
              },
            ]}
          />

          <WalletPickerList
            label="Wallet (Live Derived Balance)"
            wallets={wallets}
            selectedId={walletId}
            onSelect={setWalletId}
          />

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Category
          </Text>
          <View style={styles.wrapRow}>
            {categories.map((cat) => {
              const selected = cat.id === categoryId;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(selected ? null : cat.id)}
                  style={[
                    styles.selectPill,
                    {
                      borderColor: selected
                        ? palette.accentPrimaryBg
                        : palette.surfaceBorderControl,
                      backgroundColor: selected ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontFamily: fonts.sansSemiBold,
                      color: selected ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                    }}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Purchase Date (YYYY-MM-DD)
          </Text>
          <TextInput
            value={purchaseDate}
            onChangeText={setPurchaseDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={palette.surfaceTextMuted}
            style={[
              styles.input,
              {
                color: palette.surfaceTextPrimary,
                borderColor: palette.surfaceBorderControl,
                fontFamily: fonts.monoMedium,
              },
            ]}
          />

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Settlement Status
          </Text>
          <View style={styles.row}>
            {(['PAID', 'UNPAID'] as const).map((st) => {
              const active = status === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setStatus(st)}
                  style={[
                    styles.segmentBtn,
                    {
                      borderColor: active
                        ? palette.accentPrimaryBg
                        : palette.surfaceBorderControl,
                      backgroundColor: active ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: fonts.sansSemiBold,
                      color: active ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                    }}
                  >
                    {st === 'PAID' ? 'Paid Now' : 'Unpaid (Pay Later)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {status === 'UNPAID' ? (
            <Text
              style={{
                fontSize: 12,
                color: palette.feedbackWarningText,
                fontFamily: fonts.sansMedium,
              }}
            >
              Unpaid expenses appear in your liabilities queue and will not deduct wallet balance
              until marked Paid.
            </Text>
          ) : (
            <>
              <Text
                style={[
                  styles.label,
                  { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
                ]}
              >
                Payment Date (YYYY-MM-DD)
              </Text>
              <TextInput
                value={paymentDate}
                onChangeText={setPaymentDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={palette.surfaceTextMuted}
                style={[
                  styles.input,
                  {
                    color: palette.surfaceTextPrimary,
                    borderColor: palette.surfaceBorderControl,
                    fontFamily: fonts.monoMedium,
                  },
                ]}
              />
            </>
          )}

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Notes (Optional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Optional notes"
            placeholderTextColor={palette.surfaceTextMuted}
            style={[
              styles.input,
              {
                color: palette.surfaceTextPrimary,
                borderColor: palette.surfaceBorderControl,
                fontFamily: fonts.sansRegular,
              },
            ]}
          />
        </View>
      </ScrollView>

      {/* Safe-Area Sticky Save Bar */}
      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderTopColor: palette.surfaceBorderGrid,
            paddingBottom: Math.max(14, insets.bottom + 8),
          },
        ]}
      >
        <Pressable
          disabled={submitting || !preparedImage}
          onPress={() => void handleSave()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: preparedImage
                ? palette.accentPrimaryBg
                : palette.surfaceBorderControl,
            },
          ]}
        >
          <Text
            style={{
              color: palette.accentPrimaryText,
              fontFamily: fonts.sansBold,
              fontSize: 16,
            }}
          >
            {submitting ? 'Uploading Proof & Saving...' : 'Save Expense'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  reviewHeader: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 14, paddingBottom: 24 },
  proofStrip: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumb: { width: 58, height: 58, borderRadius: 8 },
  retakeBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 12 },
  label: { fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segmentBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  selectPill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
