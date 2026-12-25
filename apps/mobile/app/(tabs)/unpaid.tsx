import {
  formatCalendarDate,
  formatIdr,
  type TransactionItem,
} from '@cash-journal/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { PayDateSheet } from '@/components/pay-date-sheet';
import { ProofTypeBadge, StatusBadge } from '@/components/status-badge';
import { TransactionDetailModal } from '@/components/transaction-detail-modal';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLedgerBadge } from '@/lib/ledger-badge-context';
import { useTheme } from '@/lib/theme';

export default function UnpaidScreen() {
  const { token } = useAuth();
  const { palette, fonts } = useTheme();
  const { setUnpaidCount } = useLedgerBadge();
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settlingTx, setSettlingTx] = useState<TransactionItem | null>(null);
  const [detailTx, setDetailTx] = useState<TransactionItem | null>(null);

  const loadUnpaid = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await mobileApi.getLedger(token, 'status=UNPAID&limit=100');
      setItems(res.transactions);
      setUnpaidCount(res.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load unpaid transactions.');
    } finally {
      setLoading(false);
    }
  }, [token, setUnpaidCount]);

  useFocusEffect(
    useCallback(() => {
      void loadUnpaid();
    }, [loadUnpaid]),
  );

  async function handleConfirmSettle(txId: string, paymentDate: string) {
    if (!token) return;
    setBusyId(txId);
    try {
      await mobileApi.payTransaction(token, txId, paymentDate);
      setSettlingTx(null);
      await loadUnpaid();
    } catch (err) {
      Alert.alert('Settlement Failed', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setBusyId(null);
    }
  }

  function confirmVoid(tx: TransactionItem) {
    Alert.alert(
      'Void Transaction',
      `Mark "${tx.merchant_or_title}" (${formatIdr(tx.amount)}) as VOID? This preserves the audit record and excludes it from balances.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void',
          style: 'destructive',
          onPress: async () => {
            if (!token) return;
            setBusyId(tx.id);
            try {
              await mobileApi.voidTransaction(token, tx.id);
              await loadUnpaid();
            } catch (err) {
              Alert.alert('Void Failed', err instanceof Error ? err.message : 'Try again.');
            } finally {
              setBusyId(null);
            }
          },
        },
      ],
    );
  }

  const totalUnpaid = items.reduce((acc, t) => acc + t.amount, 0);

  return (
    <View style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadUnpaid()} />}
      >
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor:
                totalUnpaid > 0 ? palette.feedbackWarningBg : palette.surfaceBgSheet,
              borderColor:
                totalUnpaid > 0 ? palette.feedbackWarningBorder : palette.surfaceBorderGrid,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 12,
              fontFamily: fonts.sansSemiBold,
              color: totalUnpaid > 0 ? palette.feedbackWarningText : palette.surfaceTextMuted,
            }}
          >
            Still To Pay ({items.length} {items.length === 1 ? 'entry' : 'entries'})
          </Text>
          <Text
            style={{
              fontSize: 28,
              fontFamily: fonts.monoSemiBold,
              marginTop: 4,
              color: totalUnpaid > 0 ? palette.feedbackWarningText : palette.surfaceTextPrimary,
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatIdr(totalUnpaid)}
          </Text>
        </View>

        {error ? (
          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: palette.feedbackNegativeBg,
                borderColor: palette.feedbackNegativeBorder,
              },
            ]}
          >
            <Text style={{ color: palette.feedbackNegativeText, fontFamily: fonts.sansMedium }}>
              {error}
            </Text>
            <Pressable
              onPress={() => void loadUnpaid()}
              style={{ marginTop: 8, minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={{ color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : loading && items.length === 0 ? (
          <ActivityIndicator color={palette.accentPrimaryBg} style={{ marginTop: 24 }} />
        ) : items.length === 0 ? (
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
            ]}
          >
            <Text
              style={{
                fontSize: 15,
                fontFamily: fonts.sansSemiBold,
                color: palette.surfaceTextPrimary,
              }}
            >
              All obligations settled
            </Text>
            <Text
              style={{
                fontSize: 13,
                fontFamily: fonts.sansRegular,
                color: palette.surfaceTextSecondary,
                marginTop: 4,
              }}
            >
              There are no unpaid expenses waiting for cash settlement.
            </Text>
          </View>
        ) : (
          items.map((tx) => {
            const isBusy = busyId === tx.id;
            return (
              <View
                key={tx.id}
                style={[
                  styles.itemCard,
                  {
                    backgroundColor: palette.surfaceBgSheet,
                    borderColor: palette.surfaceBorderGrid,
                  },
                ]}
              >
                <Pressable onPress={() => setDetailTx(tx)} style={{ gap: 6 }}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={[
                        styles.title,
                        { color: palette.surfaceTextPrimary, fontFamily: fonts.sansSemiBold },
                      ]}
                    >
                      {tx.merchant_or_title}
                    </Text>
                    <Text
                      style={[
                        styles.amount,
                        { color: palette.feedbackWarningText, fontFamily: fonts.monoSemiBold },
                      ]}
                    >
                      {formatIdr(tx.amount)}
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <Text
                      style={{
                        fontSize: 12,
                        color: palette.surfaceTextSecondary,
                        fontFamily: fonts.sansRegular,
                      }}
                    >
                      Purchased {formatCalendarDate(tx.purchase_date)} | {tx.wallet_name}
                      {tx.category_name ? ` | ${tx.category_name}` : ''}
                    </Text>
                    <StatusBadge status={tx.status} />
                    {tx.proof_type ? <ProofTypeBadge proofType={tx.proof_type} /> : null}
                  </View>
                </Pressable>

                <View style={styles.btnRow}>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => setSettlingTx(tx)}
                    style={[styles.payBtn, { backgroundColor: palette.accentPrimaryBg }]}
                  >
                    <Text
                      style={{
                        color: palette.accentPrimaryText,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: 14,
                      }}
                    >
                      {isBusy ? 'Settling...' : 'Mark as Paid'}
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => confirmVoid(tx)}
                    style={[
                      styles.voidBtn,
                      {
                        borderColor: palette.surfaceBorderControl,
                        backgroundColor: palette.surfaceBgSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: palette.surfaceTextPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: 14,
                      }}
                    >
                      Void
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <PayDateSheet
        transaction={settlingTx}
        submitting={Boolean(busyId)}
        onCancel={() => setSettlingTx(null)}
        onConfirm={(id, date) => void handleConfirmSettle(id, date)}
      />

      <TransactionDetailModal
        token={token}
        transaction={detailTx}
        onClose={() => setDetailTx(null)}
        onRequestSettle={(tx) => setSettlingTx(tx)}
        onVoided={() => void loadUnpaid()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  summaryCard: { borderWidth: 1, borderRadius: 10, padding: 16 },
  itemCard: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  title: { fontSize: 15, flex: 1 },
  amount: { fontSize: 16, fontVariant: ['tabular-nums'] },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  payBtn: {
    flex: 1.7,
    minHeight: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voidBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
