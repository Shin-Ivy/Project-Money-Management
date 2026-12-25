import {
  getTodayWibIsoDate,
  isValidIsoDate,
  type CategoryItem,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { useTheme } from '@/lib/theme';

export default function IncomeEntryScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amountDigits, setAmountDigits] = useState('');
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
    const amount = Number(amountDigits);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive integer IDR amount.');
      return;
    }
    if (!title.trim() || !walletId || !isValidIsoDate(date.trim())) {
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
        purchase_date: date.trim(),
        payment_date: date.trim(),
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
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <IdrAmountInput digits={amountDigits} onChangeDigits={setAmountDigits} tone="positive" />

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
            Income Title
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Salary, invoice payment, etc."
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
            label="Deposit Wallet (Live Derived Balance)"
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
            {categories.map((c) => {
              const selected = c.id === categoryId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategoryId(selected ? null : c.id)}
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
                    {c.name}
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
            Date (YYYY-MM-DD)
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
          disabled={submitting}
          onPress={() => void handleSave()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text
            style={{
              color: palette.accentPrimaryText,
              fontFamily: fonts.sansBold,
              fontSize: 16,
            }}
          >
            {submitting ? 'Saving Income...' : 'Save Income'}
          </Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: 24 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 12 },
  label: { fontSize: 13 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 12 },
  primaryBtn: { minHeight: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
