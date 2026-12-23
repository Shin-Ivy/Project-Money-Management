import {
  getTodayWibIsoDate,
  isValidIsoDate,
  parsePositiveIntegerAmount,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme';

export default function TransferEntryScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const router = useRouter();

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [amountText, setAmountText] = useState('');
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

  async function handleSave() {
    if (!token) return;
    const amount = parsePositiveIntegerAmount(amountText);
    if (!amount) {
      Alert.alert('Invalid Amount', 'Enter a positive integer IDR amount.');
      return;
    }
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
      Alert.alert('Invalid Wallets', 'Choose two distinct source and destination wallets.');
      return;
    }
    if (!isValidIsoDate(date)) {
      Alert.alert('Invalid Date', 'Use YYYY-MM-DD format.');
      return;
    }

    const fromName = wallets.find((w) => w.id === fromWalletId)?.name ?? 'Wallet';
    const toName = wallets.find((w) => w.id === toWalletId)?.name ?? 'Wallet';

    setSubmitting(true);
    try {
      await mobileApi.createTransaction(token, {
        type: 'TRANSFER',
        wallet_id: fromWalletId,
        to_wallet_id: toWalletId,
        amount,
        merchant_or_title: `Transfer ${fromName} to ${toName}`,
        notes: notes.trim() || null,
        purchase_date: date,
        payment_date: date,
        status: 'PAID',
      });
      router.back();
    } catch (err) {
      Alert.alert('Transfer Failed', err instanceof Error ? err.message : 'Could not save transfer.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        {wallets.length < 2 ? (
          <Text style={{ color: palette.feedbackWarningText, fontSize: 14 }}>
            Create at least two active wallets in the Wallets tab before recording an internal transfer.
          </Text>
        ) : null}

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

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>From Wallet</Text>
        <View style={styles.wrapRow}>
          {wallets.map((w) => (
            <Pressable
              key={w.id}
              onPress={() => setFromWalletId(w.id)}
              style={[
                styles.selectPill,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    fromWalletId === w.id ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color:
                    fromWalletId === w.id ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {w.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>To Wallet</Text>
        <View style={styles.wrapRow}>
          {wallets.map((w) => (
            <Pressable
              key={w.id}
              onPress={() => setToWalletId(w.id)}
              style={[
                styles.selectPill,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    toWalletId === w.id ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color:
                    toWalletId === w.id ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {w.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
          Transfer Date (YYYY-MM-DD)
        </Text>
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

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
          <Text style={{ color: palette.accentPrimaryText, fontWeight: '700', fontSize: 16 }}>
            {submitting ? 'Saving Transfer...' : 'Save Transfer'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  label: { fontSize: 13, fontWeight: '600' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectPill: {
    minHeight: 40,
    paddingHorizontal: 12,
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
  primaryBtn: {
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
});
