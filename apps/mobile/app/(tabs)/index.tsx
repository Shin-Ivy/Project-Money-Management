import {
  formatCalendarDate,
  formatIdr,
  type LedgerResponse,
} from '@cash-journal/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme';

export default function OverviewScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const router = useRouter();
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await mobileApi.getLedger(token, 'limit=30');
        setLedger(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load overview.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const totalBalance = (ledger?.wallets ?? []).reduce((sum, w) => sum + w.derived_balance, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} />
      }
    >
      {/* Combined Derived Balance + Unpaid Summary */}
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={[styles.label, { color: palette.surfaceTextMuted }]}>
          Combined Derived Balance
        </Text>
        <Text style={[styles.heroAmount, { color: palette.surfaceTextPrimary }]}>
          {formatIdr(totalBalance)}
        </Text>

        {ledger && ledger.kpi.total_unpaid > 0 ? (
          <Pressable
            onPress={() => router.push('/(tabs)/unpaid')}
            style={[
              styles.unpaidBanner,
              {
                backgroundColor: palette.feedbackWarningBg,
                borderColor: palette.feedbackWarningBorder,
              },
            ]}
          >
            <Text style={{ color: palette.feedbackWarningText, fontWeight: '600', fontSize: 13 }}>
              Unpaid Liabilities: {formatIdr(ledger.kpi.total_unpaid)}
            </Text>
            <Text style={{ color: palette.feedbackWarningText, fontSize: 12 }}>Settle</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Fast Entry Actions */}
      <View style={styles.actionRow}>
        <Pressable
          onPress={() => router.push('/entry/expense')}
          style={[styles.actionBtnPrimary, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text style={[styles.actionBtnPrimaryText, { color: palette.accentPrimaryText }]}>
            Log Expense
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/entry/income')}
          style={[
            styles.actionBtn,
            {
              backgroundColor: palette.surfaceBgSheet,
              borderColor: palette.surfaceBorderControl,
            },
          ]}
        >
          <Text style={[styles.actionBtnText, { color: palette.surfaceTextPrimary }]}>Income</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/entry/transfer')}
          style={[
            styles.actionBtn,
            {
              backgroundColor: palette.surfaceBgSheet,
              borderColor: palette.surfaceBorderControl,
            },
          ]}
        >
          <Text style={[styles.actionBtnText, { color: palette.surfaceTextPrimary }]}>
            Transfer
          </Text>
        </Pressable>
      </View>

      {/* Wallet Cards */}
      {ledger && ledger.wallets.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.walletScroll}>
          {ledger.wallets.map((w) => (
            <View
              key={w.id}
              style={[
                styles.walletCard,
                {
                  backgroundColor: palette.surfaceBgSheet,
                  borderColor: palette.surfaceBorderGrid,
                },
              ]}
            >
              <Text style={[styles.walletName, { color: palette.surfaceTextSecondary }]}>
                {w.name}
              </Text>
              <Text style={[styles.walletBalance, { color: palette.surfaceTextPrimary }]}>
                {formatIdr(w.derived_balance)}
              </Text>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Recent Transactions */}
      <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>
        Recent Transactions
      </Text>

      {loading && !ledger ? (
        <View style={styles.stateBox}>
          <ActivityIndicator color={palette.accentPrimaryBg} />
          <Text style={{ color: palette.surfaceTextSecondary, marginTop: 8 }}>
            Loading ledger entries...
          </Text>
        </View>
      ) : error ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: palette.feedbackNegativeBg,
              borderColor: palette.feedbackNegativeBorder,
            },
          ]}
        >
          <Text style={{ color: palette.feedbackNegativeText, fontWeight: '600' }}>{error}</Text>
          <Pressable onPress={() => void loadData()} style={{ marginTop: 8 }}>
            <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600' }}>Retry</Text>
          </Pressable>
        </View>
      ) : ledger && ledger.transactions.length === 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
          ]}
        >
          <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600', fontSize: 15 }}>
            No entries recorded yet
          </Text>
          <Text style={{ color: palette.surfaceTextSecondary, fontSize: 13, marginTop: 4 }}>
            Tap Log Expense above to capture a receipt, item, or context photo.
          </Text>
        </View>
      ) : (
        <View
          style={[
            styles.listCard,
            { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
          ]}
        >
          {(ledger?.transactions ?? []).map((tx, idx) => {
            const isVoid = tx.status === 'VOID';
            const amountColor = isVoid
              ? palette.surfaceTextMuted
              : tx.type === 'INCOME'
                ? palette.feedbackPositiveText
                : palette.surfaceTextPrimary;

            return (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.surfaceBorderGrid },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      styles.txTitle,
                      {
                        color: isVoid ? palette.surfaceTextMuted : palette.surfaceTextPrimary,
                        textDecorationLine: isVoid ? 'line-through' : 'none',
                      },
                    ]}
                  >
                    {tx.merchant_or_title}
                  </Text>
                  <Text style={{ fontSize: 12, color: palette.surfaceTextMuted }}>
                    {formatCalendarDate(tx.purchase_date)} | {tx.wallet_name}
                    {tx.category_name ? ` | ${tx.category_name}` : ''}
                    {tx.status !== 'PAID' ? ` | ${tx.status}` : ''}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.txAmount,
                    {
                      color: amountColor,
                      textDecorationLine: isVoid ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {formatIdr(tx.amount, {
                    showPlus: tx.type === 'INCOME',
                    showMinus: tx.type === 'EXPENSE',
                  })}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14 },
  label: { fontSize: 12, fontWeight: '600' },
  heroAmount: { fontSize: 28, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  unpaidBanner: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtnPrimary: {
    flex: 1.4,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnPrimaryText: { fontSize: 15, fontWeight: '600' },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: { fontSize: 14, fontWeight: '600' },
  walletScroll: { gap: 10 },
  walletCard: { borderWidth: 1, borderRadius: 10, padding: 12, minWidth: 148 },
  walletName: { fontSize: 12, fontWeight: '600' },
  walletBalance: { fontSize: 16, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  listCard: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  txRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  txTitle: { fontSize: 15, fontWeight: '600' },
  txAmount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stateBox: { paddingVertical: 32, alignItems: 'center' },
});
