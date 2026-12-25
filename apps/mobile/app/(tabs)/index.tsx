import {
  formatIdr,
  type LedgerResponse,
  type TransactionItem,
} from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PayDateSheet } from '@/components/pay-date-sheet';
import { ProofTypeBadge, StatusBadge } from '@/components/status-badge';
import { TransactionDetailModal } from '@/components/transaction-detail-modal';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { groupTransactionsByWibDate } from '@/lib/format-input';
import { useLedgerBadge } from '@/lib/ledger-badge-context';
import { useTheme } from '@/lib/theme';

export default function OverviewScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const { setUnpaidCount } = useLedgerBadge();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hideBalances, setHideBalances] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [settlingTx, setSettlingTx] = useState<TransactionItem | null>(null);
  const [settlingBusy, setSettlingBusy] = useState(false);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [recentRes, unpaidRes] = await Promise.all([
          mobileApi.getLedger(token, 'limit=40'),
          mobileApi.getLedger(token, 'status=UNPAID&limit=1'),
        ]);
        setLedger(recentRes);
        setUnpaidCount(unpaidRes.pagination.total);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load overview.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, setUnpaidCount],
  );

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  async function handleConfirmSettle(txId: string, paymentDate: string) {
    if (!token) return;
    setSettlingBusy(true);
    try {
      await mobileApi.payTransaction(token, txId, paymentDate);
      setSettlingTx(null);
      await loadData(true);
    } catch (err) {
      Alert.alert('Settlement Failed', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSettlingBusy(false);
    }
  }

  const totalBalance = (ledger?.wallets ?? []).reduce((sum, w) => sum + w.derived_balance, 0);
  const groupedTransactions = useMemo(
    () => groupTransactionsByWibDate(ledger?.transactions ?? []),
    [ledger?.transactions],
  );

  const maskOrFormat = (amount: number) => (hideBalances ? 'Rp •••••••' : formatIdr(amount));

  return (
    <View style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(16, insets.top + 10), paddingBottom: 28 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} />
        }
      >
        {/* Brand Top Bar + Privacy Balance Toggle (Bank Jago pattern) */}
        <View style={styles.topBar}>
          <View>
            <Text
              style={[
                styles.wordmark,
                { color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold },
              ]}
            >
              Pundi
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: palette.surfaceTextMuted,
                fontFamily: fonts.sansRegular,
              }}
            >
              Proof-based personal ledger
            </Text>
          </View>

          <Pressable
            onPress={() => setHideBalances((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={hideBalances ? 'Show balances' : 'Hide balances'}
            style={[
              styles.iconBtn,
              {
                backgroundColor: palette.surfaceBgSheet,
                borderColor: palette.surfaceBorderGrid,
              },
            ]}
          >
            <Ionicons
              name={hideBalances ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={palette.surfaceTextPrimary}
            />
          </Pressable>
        </View>

        {/* Hero Derived Liquidity Card (Revolut + Monzo + Bank Jago synthesis) */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
          ]}
        >
          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextMuted, fontFamily: fonts.sansMedium },
            ]}
          >
            Combined Derived Balance (All-Time Paid)
          </Text>
          <Text
            style={[
              styles.heroAmount,
              { color: palette.surfaceTextPrimary, fontFamily: fonts.monoSemiBold },
            ]}
          >
            {maskOrFormat(totalBalance)}
          </Text>

          <View style={styles.subMetricRow}>
            <View
              style={[
                styles.subMetricPill,
                {
                  backgroundColor: palette.feedbackPositiveBg,
                  borderColor: palette.feedbackPositiveBorder,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  color: palette.feedbackPositiveText,
                  fontFamily: fonts.sansMedium,
                }}
              >
                Income (Paid)
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color: palette.feedbackPositiveText,
                  fontFamily: fonts.monoSemiBold,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {maskOrFormat(ledger?.kpi.total_income_paid ?? 0)}
              </Text>
            </View>

            <Pressable
              onPress={() => router.push('/(tabs)/unpaid')}
              style={[
                styles.subMetricPill,
                {
                  backgroundColor:
                    (ledger?.kpi.total_unpaid ?? 0) > 0
                      ? palette.feedbackWarningBg
                      : palette.surfaceBgSubtle,
                  borderColor:
                    (ledger?.kpi.total_unpaid ?? 0) > 0
                      ? palette.feedbackWarningBorder
                      : palette.surfaceBorderGrid,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  color:
                    (ledger?.kpi.total_unpaid ?? 0) > 0
                      ? palette.feedbackWarningText
                      : palette.surfaceTextSecondary,
                  fontFamily: fonts.sansMedium,
                }}
              >
                Unpaid Liabilities
              </Text>
              <Text
                style={{
                  fontSize: 13,
                  color:
                    (ledger?.kpi.total_unpaid ?? 0) > 0
                      ? palette.feedbackWarningText
                      : palette.surfaceTextPrimary,
                  fontFamily: fonts.monoSemiBold,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {maskOrFormat(ledger?.kpi.total_unpaid ?? 0)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Thumb-Zone 3-Action Strip (Primary Proof-First Scan/Expense + Income + Transfer) */}
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => router.push('/entry/expense')}
            style={[styles.actionBtnPrimary, { backgroundColor: palette.accentPrimaryBg }]}
          >
            <Ionicons name="scan-outline" size={18} color={palette.accentPrimaryText} />
            <Text
              style={[
                styles.actionBtnPrimaryText,
                { color: palette.accentPrimaryText, fontFamily: fonts.sansSemiBold },
              ]}
            >
              Scan / Expense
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
            <Ionicons name="add" size={18} color={palette.surfaceTextPrimary} />
            <Text
              style={[
                styles.actionBtnText,
                { color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold },
              ]}
            >
              Income
            </Text>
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
            <Ionicons name="swap-horizontal" size={18} color={palette.surfaceTextPrimary} />
            <Text
              style={[
                styles.actionBtnText,
                { color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold },
              ]}
            >
              Transfer
            </Text>
          </Pressable>
        </View>

        {/* Horizontal Active Wallet Cards */}
        {ledger && ledger.wallets.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.walletScroll}
          >
            {ledger.wallets.map((w) => (
              <Pressable
                key={w.id}
                onPress={() => router.push('/(tabs)/wallets')}
                style={[
                  styles.walletCard,
                  {
                    backgroundColor: palette.surfaceBgSheet,
                    borderColor: palette.surfaceBorderGrid,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.walletName,
                    { color: palette.surfaceTextSecondary, fontFamily: fonts.sansMedium },
                  ]}
                >
                  {w.name}
                </Text>
                <Text
                  style={[
                    styles.walletBalance,
                    { color: palette.surfaceTextPrimary, fontFamily: fonts.monoSemiBold },
                  ]}
                >
                  {maskOrFormat(w.derived_balance)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {/* Date-Grouped Recent Ledger Feed */}
        <Text
          style={[
            styles.sectionTitle,
            { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
          ]}
        >
          Recent Activity
        </Text>

        {loading && !ledger ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={palette.accentPrimaryBg} />
            <Text
              style={{
                color: palette.surfaceTextSecondary,
                marginTop: 8,
                fontFamily: fonts.sansRegular,
              }}
            >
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
            <Text style={{ color: palette.feedbackNegativeText, fontFamily: fonts.sansSemiBold }}>
              {error}
            </Text>
            <Pressable
              onPress={() => void loadData()}
              style={{ marginTop: 10, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : groupedTransactions.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
            ]}
          >
            <Text
              style={{
                color: palette.surfaceTextPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: 15,
              }}
            >
              No transactions recorded yet
            </Text>
            <Text
              style={{
                color: palette.surfaceTextSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: 13,
                marginTop: 4,
                lineHeight: 19,
              }}
            >
              Tap Scan / Expense above to capture a receipt, item, or context photo, or record an
              income entry.
            </Text>
          </View>
        ) : (
          groupedTransactions.map((group) => (
            <View key={group.isoDate} style={styles.groupBlock}>
              <Text
                style={[
                  styles.dateHeader,
                  { color: palette.surfaceTextMuted, fontFamily: fonts.sansSemiBold },
                ]}
              >
                {group.label}
              </Text>

              <View
                style={[
                  styles.listCard,
                  {
                    backgroundColor: palette.surfaceBgSheet,
                    borderColor: palette.surfaceBorderGrid,
                  },
                ]}
              >
                {group.items.map((tx, idx) => {
                  const isVoid = tx.status === 'VOID';
                  const amountColor = isVoid
                    ? palette.surfaceTextMuted
                    : tx.type === 'INCOME'
                      ? palette.feedbackPositiveText
                      : palette.surfaceTextPrimary;

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => setSelectedTx(tx)}
                      style={[
                        styles.txRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.surfaceBorderGrid },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text
                          style={[
                            styles.txTitle,
                            {
                              color: isVoid
                                ? palette.surfaceTextMuted
                                : palette.surfaceTextPrimary,
                              fontFamily: fonts.sansSemiBold,
                              textDecorationLine: isVoid ? 'line-through' : 'none',
                            },
                          ]}
                        >
                          {tx.merchant_or_title}
                        </Text>

                        <View style={styles.metaChipRow}>
                          <Text
                            style={{
                              fontSize: 12,
                              color: palette.surfaceTextMuted,
                              fontFamily: fonts.sansRegular,
                            }}
                          >
                            {tx.type === 'TRANSFER' && tx.to_wallet_name
                              ? `${tx.wallet_name} -> ${tx.to_wallet_name}`
                              : tx.wallet_name}
                            {tx.category_name ? ` | ${tx.category_name}` : ''}
                          </Text>
                          {tx.proof_type ? <ProofTypeBadge proofType={tx.proof_type} /> : null}
                          {tx.status !== 'PAID' ? <StatusBadge status={tx.status} /> : null}
                        </View>
                      </View>

                      <Text
                        style={[
                          styles.txAmount,
                          {
                            color: amountColor,
                            fontFamily: fonts.monoSemiBold,
                            textDecorationLine: isVoid ? 'line-through' : 'none',
                          },
                        ]}
                      >
                        {hideBalances
                          ? 'Rp ••••'
                          : formatIdr(tx.amount, {
                              showPlus: tx.type === 'INCOME',
                              showMinus: tx.type === 'EXPENSE',
                            })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <TransactionDetailModal
        token={token}
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onRequestSettle={(tx) => setSettlingTx(tx)}
        onVoided={() => void loadData(true)}
      />

      <PayDateSheet
        transaction={settlingTx}
        submitting={settlingBusy}
        onCancel={() => setSettlingTx(null)}
        onConfirm={(id, date) => void handleConfirmSettle(id, date)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 14 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  wordmark: { fontSize: 20, letterSpacing: -0.3 },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 6 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14 },
  label: { fontSize: 12 },
  heroAmount: { fontSize: 32, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  subMetricRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  subMetricPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtnPrimary: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnPrimaryText: { fontSize: 14 },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionBtnText: { fontSize: 13 },
  walletScroll: { gap: 10 },
  walletCard: { borderWidth: 1, borderRadius: 10, padding: 12, minWidth: 148, gap: 4 },
  walletName: { fontSize: 12 },
  walletBalance: { fontSize: 16, fontVariant: ['tabular-nums'] },
  sectionTitle: { fontSize: 15, marginTop: 2 },
  groupBlock: { gap: 6 },
  dateHeader: { fontSize: 12, letterSpacing: 0.2 },
  listCard: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  txRow: {
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  txTitle: { fontSize: 15 },
  metaChipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  txAmount: { fontSize: 14, fontVariant: ['tabular-nums'] },
  stateBox: { paddingVertical: 32, alignItems: 'center' },
});
