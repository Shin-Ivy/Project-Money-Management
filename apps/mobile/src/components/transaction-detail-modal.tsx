import {
  formatCalendarDate,
  formatIdr,
  type TransactionItem,
} from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mobileApi } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { ProofTypeBadge, StatusBadge } from './status-badge';

interface TransactionDetailModalProps {
  token: string | null;
  transaction: TransactionItem | null;
  onClose: () => void;
  onRequestSettle?: (tx: TransactionItem) => void;
  onVoided?: () => void;
}

export function TransactionDetailModal({
  token,
  transaction,
  onClose,
  onRequestSettle,
  onVoided,
}: TransactionDetailModalProps) {
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  const loadProof = useCallback(async () => {
    if (!token || !transaction?.proof_object_key) {
      setProofUrl(null);
      setProofError(null);
      return;
    }
    setLoadingProof(true);
    setProofError(null);
    try {
      const res = await mobileApi.getProofViewUrl(token, transaction.proof_object_key);
      setProofUrl(res.view_url);
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Could not load proof photo.');
    } finally {
      setLoadingProof(false);
    }
  }, [token, transaction]);

  useEffect(() => {
    void loadProof();
  }, [loadProof]);

  function handleConfirmVoid() {
    if (!token || !transaction) return;
    Alert.alert(
      'Void Transaction',
      `Mark "${transaction.merchant_or_title}" (${formatIdr(transaction.amount)}) as VOID? The audit record stays preserved while its cash balance effect is removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Void Entry',
          style: 'destructive',
          onPress: async () => {
            setVoiding(true);
            try {
              await mobileApi.voidTransaction(token, transaction.id);
              onVoided?.();
              onClose();
            } catch (err) {
              Alert.alert('Void Failed', err instanceof Error ? err.message : 'Try again.');
            } finally {
              setVoiding(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Modal visible={Boolean(transaction)} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: palette.surfaceBgCanvas,
            paddingTop: Math.max(12, insets.top),
          },
        ]}
      >
        <View
          style={[
            styles.header,
            {
              backgroundColor: palette.surfaceBgSheet,
              borderBottomColor: palette.surfaceBorderGrid,
            },
          ]}
        >
          <Text
            style={[
              styles.headerTitle,
              { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
            ]}
          >
            Transaction Audit Detail
          </Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close detail"
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={24} color={palette.surfaceTextPrimary} />
          </Pressable>
        </View>

        {transaction ? (
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(24, insets.bottom + 16) },
            ]}
          >
            {/* Proof Image Card */}
            {transaction.proof_object_key ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surfaceBgSheet,
                    borderColor: palette.surfaceBorderGrid,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={{
                      fontSize: 13,
                      color: palette.surfaceTextSecondary,
                      fontFamily: fonts.sansSemiBold,
                    }}
                  >
                    Visual Proof
                  </Text>
                  {transaction.proof_type ? (
                    <ProofTypeBadge proofType={transaction.proof_type} />
                  ) : null}
                </View>

                {loadingProof ? (
                  <View style={styles.proofStateBox}>
                    <ActivityIndicator color={palette.accentPrimaryBg} />
                    <Text
                      style={{
                        fontSize: 13,
                        color: palette.surfaceTextSecondary,
                        marginTop: 8,
                        fontFamily: fonts.sansRegular,
                      }}
                    >
                      Loading signed proof photo...
                    </Text>
                  </View>
                ) : proofError ? (
                  <View
                    style={[
                      styles.errorBox,
                      {
                        backgroundColor: palette.feedbackNegativeBg,
                        borderColor: palette.feedbackNegativeBorder,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: palette.feedbackNegativeText,
                        fontSize: 13,
                        fontFamily: fonts.sansMedium,
                      }}
                    >
                      {proofError}
                    </Text>
                    <Pressable onPress={() => void loadProof()} style={{ marginTop: 8 }}>
                      <Text
                        style={{
                          color: palette.surfaceTextPrimary,
                          fontFamily: fonts.sansSemiBold,
                        }}
                      >
                        Retry loading proof
                      </Text>
                    </Pressable>
                  </View>
                ) : proofUrl ? (
                  <Image
                    source={{ uri: proofUrl }}
                    style={[styles.proofImage, { backgroundColor: palette.surfaceBgCanvas }]}
                    resizeMode="contain"
                  />
                ) : null}
              </View>
            ) : null}

            {/* Summary & Audit Metadata Card */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surfaceBgSheet,
                  borderColor: palette.surfaceBorderGrid,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text
                  style={[
                    styles.merchant,
                    {
                      color: palette.surfaceTextPrimary,
                      fontFamily: fonts.sansBold,
                      textDecorationLine: transaction.status === 'VOID' ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {transaction.merchant_or_title}
                </Text>
                <StatusBadge status={transaction.status} />
              </View>

              <Text
                style={[
                  styles.amount,
                  {
                    color:
                      transaction.status === 'VOID'
                        ? palette.surfaceTextMuted
                        : transaction.type === 'INCOME'
                          ? palette.feedbackPositiveText
                          : palette.surfaceTextPrimary,
                    fontFamily: fonts.monoSemiBold,
                    textDecorationLine: transaction.status === 'VOID' ? 'line-through' : 'none',
                  },
                ]}
              >
                {formatIdr(transaction.amount, {
                  showPlus: transaction.type === 'INCOME',
                  showMinus: transaction.type === 'EXPENSE',
                })}
              </Text>

              <View style={styles.metaGroup}>
                <MetaLine label="Type" value={transaction.type} />
                <MetaLine
                  label="Wallet"
                  value={
                    transaction.type === 'TRANSFER' && transaction.to_wallet_name
                      ? `${transaction.wallet_name} -> ${transaction.to_wallet_name}`
                      : transaction.wallet_name
                  }
                />
                <MetaLine label="Category" value={transaction.category_name ?? '-'} />
                <MetaLine
                  label="Purchase Date"
                  value={formatCalendarDate(transaction.purchase_date)}
                  mono
                />
                <MetaLine
                  label="Payment Date"
                  value={formatCalendarDate(transaction.payment_date)}
                  mono
                />
                <MetaLine label="Channel" value={transaction.source} />
                <MetaLine label="Notes" value={transaction.notes ?? '-'} />
              </View>
            </View>

            {/* Actions (Append-only: Settle UNPAID or Void PAID/UNPAID) */}
            {transaction.status !== 'VOID' ? (
              <View style={styles.actionStack}>
                {transaction.status === 'UNPAID' && onRequestSettle ? (
                  <Pressable
                    disabled={voiding}
                    onPress={() => {
                      onClose();
                      onRequestSettle(transaction);
                    }}
                    style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
                  >
                    <Text
                      style={{
                        color: palette.accentPrimaryText,
                        fontSize: 15,
                        fontFamily: fonts.sansSemiBold,
                      }}
                    >
                      Mark as Paid
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  disabled={voiding}
                  onPress={handleConfirmVoid}
                  style={[
                    styles.voidBtn,
                    {
                      borderColor: palette.feedbackNegativeBorder,
                      backgroundColor: palette.feedbackNegativeBg,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: palette.feedbackNegativeText,
                      fontSize: 15,
                      fontFamily: fonts.sansSemiBold,
                    }}
                  >
                    {voiding ? 'Voiding...' : 'Void Transaction (Preserve Audit Trail)'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}

function MetaLine({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const { palette, fonts } = useTheme();
  return (
    <View style={[styles.metaRow, { borderTopColor: palette.surfaceBorderGrid }]}>
      <Text
        style={{
          fontSize: 13,
          color: palette.surfaceTextMuted,
          fontFamily: fonts.sansRegular,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 13,
          color: palette.surfaceTextPrimary,
          fontFamily: mono ? fonts.monoMedium : fonts.sansMedium,
          fontVariant: mono ? ['tabular-nums'] : undefined,
          flexShrink: 1,
          textAlign: 'right',
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    minHeight: 56,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { fontSize: 17 },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  scrollContent: { padding: 16, gap: 14 },
  card: { borderWidth: 1, borderRadius: 10, padding: 14, gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  proofStateBox: { paddingVertical: 32, alignItems: 'center' },
  proofImage: { width: '100%', height: 280, borderRadius: 8 },
  errorBox: { borderWidth: 1, borderRadius: 8, padding: 12 },
  merchant: { fontSize: 18, flex: 1 },
  amount: { fontSize: 28, fontVariant: ['tabular-nums'] },
  metaGroup: { marginTop: 4 },
  metaRow: {
    borderTopWidth: 1,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionStack: { gap: 10 },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  voidBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
