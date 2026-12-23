import {
  getTodayWibIsoDate,
  isValidIsoDate,
  parsePositiveIntegerAmount,
  PROOF_TYPES,
  type CategoryItem,
  type ProofType,
  type WalletWithBalance,
} from '@cash-journal/shared';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError, mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  prepareProofImage,
  uploadProofToR2,
  type PreparedProofImage,
} from '@/lib/image-proof';
import { extractReceiptTextOnDevice } from '@/lib/ocr';
import { useTheme } from '@/lib/theme';

export default function ExpenseEntryScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const router = useRouter();

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [proofType, setProofType] = useState<ProofType>('RECEIPT');
  const [preparedImage, setPreparedImage] = useState<PreparedProofImage | null>(null);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const [amountText, setAmountText] = useState('');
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

  async function pickProof(source: 'camera' | 'gallery') {
    if (!token) return;
    setOcrStatus(null);

    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        `Grant ${source} access to attach mandatory expense proof.`,
      );
      return;
    }

    const pickerResult =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.9, allowsEditing: false });

    if (pickerResult.canceled || !pickerResult.assets[0]) return;

    setScanning(true);
    try {
      const prepared = await prepareProofImage(pickerResult.assets[0].uri);
      setPreparedImage(prepared);

      // Run offline ML Kit OCR only for RECEIPT proofs
      if (proofType === 'RECEIPT') {
        const ocr = await extractReceiptTextOnDevice(prepared.uri);
        if (ocr.eligibleForAi) {
          try {
            const parsed = await mobileApi.parseReceiptText(token, ocr.rawText);
            if (parsed.draft.amount) setAmountText(String(parsed.draft.amount));
            if (parsed.draft.merchant_or_title) setMerchant(parsed.draft.merchant_or_title);
            if (parsed.draft.purchase_date) {
              setPurchaseDate(parsed.draft.purchase_date);
              setPaymentDate(parsed.draft.purchase_date);
            }
            if (parsed.draft.category_id) setCategoryId(parsed.draft.category_id);
            setOcrStatus(
              `Receipt parsed on-device (${parsed.quota.used}/${parsed.quota.limit} daily AI scans used). Review fields before saving.`,
            );
          } catch (err) {
            if (err instanceof ApiError && err.status === 429) {
              setOcrStatus(
                'Daily AI scan limit reached (40/day). Proof attached; complete fields manually.',
              );
            } else {
              setOcrStatus('Receipt parsing skipped. Complete fields manually with proof attached.');
            }
          }
        } else {
          setOcrStatus('Receipt text too short for auto-fill. Complete fields manually.');
        }
      } else {
        setOcrStatus(`Proof attached (${proofType}). AI scan skipped.`);
      }
    } catch (err) {
      Alert.alert('Image Error', err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setScanning(false);
    }
  }

  async function handleSave() {
    if (!token) return;
    if (!preparedImage) {
      Alert.alert('Proof Required', 'Attach a receipt, item, or context photo first.');
      return;
    }

    const amount = parsePositiveIntegerAmount(amountText);
    if (!amount) {
      Alert.alert('Invalid Amount', 'Enter a positive whole integer IDR amount.');
      return;
    }

    if (!merchant.trim()) {
      Alert.alert('Merchant Required', 'Enter a merchant or expense title.');
      return;
    }

    if (!walletId) {
      Alert.alert('Wallet Required', 'Select a wallet.');
      return;
    }

    if (!isValidIsoDate(purchaseDate)) {
      Alert.alert('Invalid Purchase Date', 'Use YYYY-MM-DD format.');
      return;
    }

    if (status === 'PAID' && !isValidIsoDate(paymentDate)) {
      Alert.alert('Invalid Payment Date', 'Use YYYY-MM-DD format.');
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
        purchase_date: purchaseDate,
        payment_date: status === 'PAID' ? paymentDate : null,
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

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
    >
      {/* Step 1: Proof Type & Capture */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>
          1. Mandatory Visual Proof
        </Text>
        <View style={styles.row}>
          {PROOF_TYPES.map((type) => (
            <Pressable
              key={type}
              onPress={() => setProofType(type)}
              style={[
                styles.chipBtn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    proofType === type ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  fontSize: 13,
                  color: proofType === type ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {type}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.row}>
          <Pressable
            disabled={scanning}
            onPress={() => void pickProof('camera')}
            style={[styles.primaryBtn, { flex: 1, backgroundColor: palette.accentPrimaryBg }]}
          >
            <Text style={{ color: palette.accentPrimaryText, fontWeight: '600', fontSize: 15 }}>
              Camera
            </Text>
          </Pressable>
          <Pressable
            disabled={scanning}
            onPress={() => void pickProof('gallery')}
            style={[
              styles.secondaryBtn,
              {
                flex: 1,
                borderColor: palette.surfaceBorderControl,
                backgroundColor: palette.surfaceBgSheet,
              },
            ]}
          >
            <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600', fontSize: 15 }}>
              Photo Gallery
            </Text>
          </Pressable>
        </View>

        {scanning ? (
          <View style={styles.statusRow}>
            <ActivityIndicator color={palette.accentPrimaryBg} />
            <Text style={{ color: palette.surfaceTextSecondary }}>
              Compressing proof and scanning receipt...
            </Text>
          </View>
        ) : null}

        {preparedImage ? (
          <Image source={{ uri: preparedImage.uri }} style={styles.preview} resizeMode="cover" />
        ) : null}

        {ocrStatus ? (
          <Text style={{ fontSize: 13, color: palette.surfaceTextSecondary }}>{ocrStatus}</Text>
        ) : null}
      </View>

      {/* Step 2: Review & Confirm Draft */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>
          2. Expense Details
        </Text>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Amount (IDR)</Text>
        <TextInput
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.amountInput,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
          Merchant / Title
        </Text>
        <TextInput
          value={merchant}
          onChangeText={setMerchant}
          placeholder="Merchant or description"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Wallet</Text>
        <View style={styles.wrapRow}>
          {wallets.map((w) => (
            <Pressable
              key={w.id}
              onPress={() => setWalletId(w.id)}
              style={[
                styles.selectPill,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    walletId === w.id ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color: walletId === w.id ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {w.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Category</Text>
        <View style={styles.wrapRow}>
          {categories.map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => setCategoryId(cat.id === categoryId ? null : cat.id)}
              style={[
                styles.selectPill,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    categoryId === cat.id ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color:
                    categoryId === cat.id ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {cat.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
          Purchase Date (YYYY-MM-DD)
        </Text>
        <TextInput
          value={purchaseDate}
          onChangeText={setPurchaseDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Payment Status</Text>
        <View style={styles.row}>
          {(['PAID', 'UNPAID'] as const).map((st) => (
            <Pressable
              key={st}
              onPress={() => setStatus(st)}
              style={[
                styles.chipBtn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    status === st ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color: status === st ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {st}
              </Text>
            </Pressable>
          ))}
        </View>

        {status === 'PAID' ? (
          <>
            <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
              Payment Date (YYYY-MM-DD)
            </Text>
            <TextInput
              value={paymentDate}
              onChangeText={setPaymentDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={palette.surfaceTextMuted}
              style={[
                styles.input,
                { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
              ]}
            />
          </>
        ) : null}

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
          Notes (Optional)
        </Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional notes"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Pressable
          disabled={submitting || !preparedImage}
          onPress={() => void handleSave()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: preparedImage
                ? palette.accentPrimaryBg
                : palette.surfaceBorderControl,
              marginTop: 8,
            },
          ]}
        >
          <Text style={{ color: palette.accentPrimaryText, fontWeight: '700', fontSize: 16 }}>
            {submitting ? 'Uploading Proof & Saving...' : 'Save Expense'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectPill: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: { height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  secondaryBtn: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountInput: {
    height: 62,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    fontSize: 34,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  input: { height: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  preview: { width: '100%', height: 180, borderRadius: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
