import {
  formatCalendarDate,
  formatIdr,
  getTodayWibIsoDate,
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
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme';

export default function UnpaidScreen() {
  const { token } = useAuth();
  const { palette } = useTheme();
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUnpaid = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await mobileApi.getLedger(token, 'status=UNPAID&limit=100');
      setItems(res.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load unpaid transactions.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void loadUnpaid();
    }, [loadUnpaid]),
  );

  async function handleMarkPaid(tx: TransactionItem) {
    if (!token) return;
    setBusyId(tx.id);
    try {
      await mobileApi.payTransaction(token, tx.id, getTodayWibIsoDate());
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
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadUnpaid()} />}
    >
      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderColor: palette.surfaceBorderGrid,
          },
        ]}
      >
        <Text style={{ fontSize: 12, fontWeight: '600', color: palette.surfaceTextMuted }}>
          Total Unpaid Obligations ({items.length})
        </Text>
        <Text
          style={{
            fontSize: 24,
            fontWeight: '700',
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
          <Text style={{ color: palette.feedbackNegativeText }}>{error}</Text>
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
          <Text style={{ fontSize: 15, fontWeight: '600', color: palette.surfaceTextPrimary }}>
            All caught up
          </Text>
          <Text style={{ fontSize: 13, color: palette.surfaceTextSecondary, marginTop: 4 }}>
            There are no unpaid expenses awaiting cash settlement.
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
                { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { color: palette.surfaceTextPrimary }]}>
                  {tx.merchant_or_title}
                </Text>
                <Text style={[styles.amount, { color: palette.feedbackWarningText }]}>
                  {formatIdr(tx.amount)}
                </Text>
              </View>
              <Text style={{ fontSize: 13, color: palette.surfaceTextSecondary }}>
                Purchased {formatCalendarDate(tx.purchase_date)} | {tx.wallet_name}
                {tx.category_name ? ` | ${tx.category_name}` : ''}
              </Text>

              <View style={styles.btnRow}>
                <Pressable
                  disabled={isBusy}
                  onPress={() => void handleMarkPaid(tx)}
                  style={[styles.payBtn, { backgroundColor: palette.accentPrimaryBg }]}
                >
                  <Text style={{ color: palette.accentPrimaryText, fontWeight: '600', fontSize: 14 }}>
                    {isBusy ? 'Settling...' : 'Mark as Paid (Today)'}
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
                  <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600', fontSize: 14 }}>
                    Void
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  summaryCard: { borderWidth: 1, borderRadius: 10, padding: 14 },
  itemCard: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '600', flex: 1 },
  amount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  payBtn: { flex: 1.8, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  voidBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
