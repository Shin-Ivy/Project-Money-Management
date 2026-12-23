import {
  getTodayWibIsoDate,
  isValidIsoDate,
  parsePositiveIntegerAmount,
  type CategoryItem,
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

export default function IncomeEntryScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const router = useRouter();

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amountText, setAmountText] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => getTodayWibIsoDate());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    Promise.all([mobileApi.getWallets(token), mobileApi.getCategories(token)])
      .then(([wRes, cRes]) => {
        setWallets(wRes.wallets);
        if (wRes.wallets[0]) setWalletId(wRes.wallets[0].id);
        setCategories(cRes.categories.filter((c) => c.type === 'INCOME'));
      })
      .catch(() => {
        Alert.alert('Load Failed', 'Could not load wallets and categories.');
      });
  }, [token]);

  async function handleSave() {
    if (!token) return;
    const amount = parsePositiveIntegerAmount(amountText);
    if (!amount) {
      Alert.alert('Invalid Amount', 'Enter a positive integer IDR amount.');
      return;
    }
    if (!title.trim() || !walletId || !isValidIsoDate(date)) {
      Alert.alert('Missing Fields', 'Fill in title, wallet, and valid YYYY-MM-DD date.');
      return;
    }

    setSubmitting(true);
    try {
      await mobileApi.createTransaction(token, {
        type: 'INCOME',
        wallet_id: walletId,
        category_id: categoryId,
        amount,
        merchant_or_title: title.trim(),
        notes: notes.trim() || null,
        purchase_date: date,
        payment_date: date,
        status: 'PAID',
      });
      router.back();
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not save income.');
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
        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Amount (IDR)</Text>
        <TextInput
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.amountInput,
            { color: palette.feedbackPositiveText, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Income Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Salary, freelance invoice, etc."
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Deposit Wallet</Text>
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
          {categories.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCategoryId(c.id === categoryId ? null : c.id)}
              style={[
                styles.selectPill,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    categoryId === c.id ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color:
                    categoryId === c.id ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {c.name}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>
          Date (YYYY-MM-DD)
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
          disabled={submitting}
          onPress={() => void handleSave()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text style={{ color: palette.accentPrimaryText, fontWeight: '700', fontSize: 16 }}>
            {submitting ? 'Saving...' : 'Save Income'}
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
