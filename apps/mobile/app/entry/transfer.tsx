import {
  formatIdr,
  getTodayWibIsoDate,
  isValidIsoDate,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
import { WalletPickerList } from '@/components/wallet-picker-list';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { computeTransferPreview } from '@/lib/format-input';
import { useTheme } from '@/lib/theme';

export default function TransferEntryScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [amountDigits, setAmountDigits] = useState('');
  const [date, setDate] = useState(() => getTodayWibIsoDate());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    mobileApi
      .getWallets(token)
      .then((res) => {
        setWallets(res.wallets);
        if (res.wallets[0]) setFromWalletId(res.wallets[0].id);
        if (res.wallets[1]) setToWalletId(res.wallets[1].id);
      })
      .catch(() => {
        Alert.alert('Load Failed', 'Could not load active wallets.');
      });
  }, [token]);

  const fromWallet = wallets.find((w) => w.id === fromWalletId);
  const toWallet = wallets.find((w) => w.id === toWalletId);
  const parsedAmount = amountDigits ? Number(amountDigits) : null;

  const preview = useMemo(
    () => computeTransferPreview(fromWallet, toWallet, parsedAmount),
    [fromWallet, toWallet, parsedAmount],
  );

  function handleSwapWallets() {
    setFromWalletId(toWalletId);
    setToWalletId(fromWalletId);
  }

  async function handleSave() {
    if (!token) return;
    const amount = Number(amountDigits);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive integer IDR amount.');
      return;
    }
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
      Alert.alert('Invalid Wallets', 'Choose two distinct source and destination wallets.');
      return;
    }
    if (!isValidIsoDate(date.trim())) {
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }

    const fromName = fromWallet?.name ?? 'Wallet';
    const toName = toWallet?.name ?? 'Wallet';

    setSubmitting(true);
    try {
      await mobileApi.createTransaction(token, {
        type: 'TRANSFER',
        wallet_id: fromWalletId,
        to_wallet_id: toWalletId,
        amount,
        merchant_or_title: `Transfer ${fromName} to ${toName}`,
        notes: notes.trim() || null,
        purchase_date: date.trim(),
        payment_date: date.trim(),
        status: 'PAID',
      });
      router.back();
    } catch (err) {
      Alert.alert(
        'Transfer Failed',
        err instanceof Error ? err.message : 'Could not save transfer.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {wallets.length < 2 ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: palette.feedbackWarningBg,
                borderColor: palette.feedbackWarningBorder,
              },
            ]}
          >
            <Text style={{ color: palette.feedbackWarningText, fontFamily: fonts.sansMedium }}>
              Create at least two active wallets in the Wallets tab before recording an internal
              transfer.
            </Text>
          </View>
        ) : null}

        <IdrAmountInput digits={amountDigits} onChangeDigits={setAmountDigits} />

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
          ]}
        >
          <WalletPickerList
            label="From Wallet"
            wallets={wallets}
            selectedId={fromWalletId}
            onSelect={setFromWalletId}
            disabledId={toWalletId}
          />

          <View style={styles.swapWrap}>
            <Pressable
              disabled={wallets.length < 2}
              onPress={handleSwapWallets}
              accessibilityRole="button"
              accessibilityLabel="Swap source and destination wallets"
              style={[
                styles.swapBtn,
                {
                  backgroundColor: palette.surfaceBgSubtle,
                  borderColor: palette.surfaceBorderControl,
                },
              ]}
            >
              <Ionicons name="swap-vertical" size={18} color={palette.surfaceTextPrimary} />
              <Text
                style={{
                  fontSize: 13,
                  color: palette.surfaceTextPrimary,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
                Swap Direction
              </Text>
            </Pressable>
          </View>

          <WalletPickerList
            label="To Wallet"
            wallets={wallets}
            selectedId={toWalletId}
            onSelect={setToWalletId}
            disabledId={fromWalletId}
          />

          {preview && fromWallet && toWallet ? (
            <View
              style={[
                styles.previewBox,
                {
                  backgroundColor: preview.wouldOverdraft
                    ? palette.feedbackWarningBg
                    : palette.surfaceBgSubtle,
                  borderColor: preview.wouldOverdraft
                    ? palette.feedbackWarningBorder
                    : palette.surfaceBorderGrid,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  color: palette.surfaceTextSecondary,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
                Post-Transfer Balance Preview (Combined total unchanged)
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: preview.wouldOverdraft
                    ? palette.feedbackWarningText
                    : palette.surfaceTextPrimary,
                  fontFamily: fonts.monoMedium,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {fromWallet.name}: {formatIdr(preview.fromAfter)}
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: palette.feedbackPositiveText,
                  fontFamily: fonts.monoMedium,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {toWallet.name}: {formatIdr(preview.toAfter)}
              </Text>
            </View>
          ) : null}

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Transfer Date (YYYY-MM-DD)
          </Text>
          <TextInput
            value={date}
            onChangeText={setDate}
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
          disabled={submitting || wallets.length < 2}
          onPress={() => void handleSave()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor:
                wallets.length >= 2 ? palette.accentPrimaryBg : palette.surfaceBorderControl,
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
            {submitting ? 'Saving Transfer...' : 'Save Transfer'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 24 },
  noticeBox: { borderWidth: 1, borderRadius: 10, padding: 12 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 12 },
  swapWrap: { alignItems: 'center' },
  swapBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewBox: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 4 },
  label: { fontSize: 13 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 12 },
  primaryBtn: { minHeight: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
