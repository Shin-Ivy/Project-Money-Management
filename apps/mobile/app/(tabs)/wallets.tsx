import {
  formatIdr,
  parsePositiveIntegerAmount,
  type CategoryItem,
  type CategoryType,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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

export default function WalletsScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [walletName, setWalletName] = useState('');
  const [initialBalanceText, setInitialBalanceText] = useState('0');
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<CategoryType>('EXPENSE');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    const [wRes, cRes] = await Promise.all([
      mobileApi.getWallets(token, true),
      mobileApi.getCategories(token),
    ]);
    setWallets(wRes.wallets);
    setCategories(cRes.categories);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll]),
  );

  async function handleCreateWallet() {
    if (!token || !walletName.trim()) return;
    const parsedInitial =
      initialBalanceText.trim() === '0'
        ? 0
        : (parsePositiveIntegerAmount(initialBalanceText) ?? -1);
    if (parsedInitial < 0) {
      Alert.alert('Invalid Balance', 'Initial balance must be 0 or a positive integer.');
      return;
    }

    setSaving(true);
    try {
      await mobileApi.createWallet(token, {
        name: walletName.trim(),
        initial_balance: parsedInitial,
      });
      setWalletName('');
      setInitialBalanceText('0');
      await loadAll();
    } catch (err) {
      Alert.alert('Wallet Error', err instanceof Error ? err.message : 'Could not create wallet.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive(wallet: WalletWithBalance) {
    if (!token) return;
    try {
      await mobileApi.updateWallet(token, wallet.id, { is_archived: !wallet.is_archived });
      await loadAll();
    } catch (err) {
      Alert.alert('Wallet Error', err instanceof Error ? err.message : 'Could not update wallet.');
    }
  }

  async function handleCreateCategory() {
    if (!token || !categoryName.trim()) return;
    setSaving(true);
    try {
      await mobileApi.createCategory(token, {
        name: categoryName.trim(),
        type: categoryType,
      });
      setCategoryName('');
      await loadAll();
    } catch (err) {
      Alert.alert(
        'Category Error',
        err instanceof Error ? err.message : 'Could not create category.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>Wallets</Text>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        {wallets.map((w, idx) => (
          <View
            key={w.id}
            style={[
              styles.row,
              idx > 0 && { borderTopWidth: 1, borderTopColor: palette.surfaceBorderGrid },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: palette.surfaceTextPrimary }}>
                {w.name}
                {w.is_archived ? ' (Archived)' : ''}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: palette.surfaceTextSecondary,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatIdr(w.derived_balance)}
              </Text>
            </View>
            <Pressable
              onPress={() => void handleToggleArchive(w)}
              style={[
                styles.smallBtn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor: palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text style={{ color: palette.surfaceTextPrimary, fontSize: 13, fontWeight: '600' }}>
                {w.is_archived ? 'Restore' : 'Archive'}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View
        style={[
          styles.formCard,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={{ fontSize: 14, fontWeight: '700', color: palette.surfaceTextPrimary }}>
          Add Wallet
        </Text>
        <TextInput
          value={walletName}
          onChangeText={setWalletName}
          placeholder="Wallet name (e.g., BCA Main)"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />
        <TextInput
          value={initialBalanceText}
          onChangeText={setInitialBalanceText}
          keyboardType="number-pad"
          placeholder="Initial balance in IDR"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />
        <Pressable
          disabled={saving}
          onPress={() => void handleCreateWallet()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text style={{ color: palette.accentPrimaryText, fontWeight: '600', fontSize: 15 }}>
            Add Wallet
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>Categories</Text>

      <View
        style={[
          styles.formCard,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <View style={styles.chipWrap}>
          {categories.map((cat) => (
            <View
              key={cat.id}
              style={[
                styles.chip,
                {
                  backgroundColor: palette.surfaceBgSubtle,
                  borderColor: palette.surfaceBorderGrid,
                },
              ]}
            >
              <Text style={{ fontSize: 12, color: palette.surfaceTextPrimary }}>
                {cat.name} ({cat.type === 'INCOME' ? 'In' : 'Out'})
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.typeToggleRow}>
          {(['EXPENSE', 'INCOME'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setCategoryType(t)}
              style={[
                styles.typeBtn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor:
                    categoryType === t ? palette.accentPrimaryBg : palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  color:
                    categoryType === t ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                }}
              >
                {t}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={categoryName}
          onChangeText={setCategoryName}
          placeholder="New category name"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            { color: palette.surfaceTextPrimary, borderColor: palette.surfaceBorderControl },
          ]}
        />

        <Pressable
          disabled={saving}
          onPress={() => void handleCreateCategory()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text style={{ color: palette.accentPrimaryText, fontWeight: '600', fontSize: 15 }}>
            Add Category
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formCard: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  input: { height: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  primaryBtn: { height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  typeToggleRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
