import {
  formatIdr,
  type CategoryItem,
  type CategoryType,
  type WalletWithBalance,
} from '@cash-journal/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDigitsAsIdr, sanitizeIdrDigits } from '@/lib/format-input';
import { useTheme } from '@/lib/theme';

export default function WalletsScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [walletName, setWalletName] = useState('');
  const [initialDigits, setInitialDigits] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<CategoryType>('EXPENSE');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [wRes, cRes] = await Promise.all([
        mobileApi.getWallets(token, true),
        mobileApi.getCategories(token),
      ]);
      setWallets(wRes.wallets);
      setCategories(cRes.categories);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll]),
  );

  async function handleCreateWallet() {
    if (!token || !walletName.trim()) {
      Alert.alert('Name Required', 'Enter a wallet name.');
      return;
    }
    const parsedInitial = initialDigits ? Number(initialDigits) : 0;
    if (!Number.isSafeInteger(parsedInitial) || parsedInitial < 0) {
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
      setInitialDigits('');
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
    if (!token || !categoryName.trim()) {
      Alert.alert('Name Required', 'Enter a category name.');
      return;
    }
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

  const activeTotal = wallets
    .filter((w) => !w.is_archived)
    .reduce((acc, w) => acc + w.derived_balance, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadAll()} />}
    >
      <View
        style={[
          styles.summaryBar,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={{ fontSize: 13, color: palette.surfaceTextSecondary, fontFamily: fonts.sansMedium }}>
          Total Active Wallets
        </Text>
        <Text
          style={{
            fontSize: 18,
            color: palette.surfaceTextPrimary,
            fontFamily: fonts.monoSemiBold,
            fontVariant: ['tabular-nums'],
          }}
        >
          {formatIdr(activeTotal)}
        </Text>
      </View>

      <Text
        style={[
          styles.sectionTitle,
          { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
        ]}
      >
        Wallets
      </Text>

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
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontFamily: fonts.sansSemiBold,
                  color: w.is_archived ? palette.surfaceTextMuted : palette.surfaceTextPrimary,
                }}
              >
                {w.name}
                {w.is_archived ? ' (Archived)' : ''}
              </Text>
              <Text
                style={{
                  fontSize: 15,
                  color: palette.surfaceTextPrimary,
                  fontFamily: fonts.monoSemiBold,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatIdr(w.derived_balance)}
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  color: palette.surfaceTextMuted,
                  fontFamily: fonts.sansRegular,
                }}
              >
                Initial: {formatIdr(w.initial_balance)}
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
              <Text
                style={{
                  color: palette.surfaceTextPrimary,
                  fontSize: 13,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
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
        <Text
          style={{
            fontSize: 14,
            fontFamily: fonts.sansBold,
            color: palette.surfaceTextPrimary,
          }}
        >
          Add Wallet
        </Text>
        <TextInput
          value={walletName}
          onChangeText={setWalletName}
          placeholder="Wallet name (e.g., BCA Main)"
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
        <TextInput
          value={formatDigitsAsIdr(initialDigits)}
          onChangeText={(next) => setInitialDigits(sanitizeIdrDigits(next))}
          keyboardType="number-pad"
          placeholder="Initial balance in IDR (default 0)"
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
        <Pressable
          disabled={saving}
          onPress={() => void handleCreateWallet()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text
            style={{
              color: palette.accentPrimaryText,
              fontFamily: fonts.sansSemiBold,
              fontSize: 15,
            }}
          >
            Add Wallet
          </Text>
        </Pressable>
      </View>

      <Text
        style={[
          styles.sectionTitle,
          { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
        ]}
      >
        Categories
      </Text>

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
              <Text
                style={{
                  fontSize: 12,
                  color: palette.surfaceTextPrimary,
                  fontFamily: fonts.sansMedium,
                }}
              >
                {cat.name} ({cat.type === 'INCOME' ? 'Income' : 'Expense'})
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.typeToggleRow}>
          {(['EXPENSE', 'INCOME'] as const).map((t) => {
            const active = categoryType === t;
            return (
              <Pressable
                key={t}
                onPress={() => setCategoryType(t)}
                style={[
                  styles.typeBtn,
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
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={categoryName}
          onChangeText={setCategoryName}
          placeholder="New category name"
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

        <Pressable
          disabled={saving}
          onPress={() => void handleCreateCategory()}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text
            style={{
              color: palette.accentPrimaryText,
              fontFamily: fonts.sansSemiBold,
              fontSize: 15,
            }}
          >
            Add Category
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  summaryBar: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 16 },
  card: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  row: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  smallBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formCard: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  primaryBtn: { minHeight: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  typeToggleRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
