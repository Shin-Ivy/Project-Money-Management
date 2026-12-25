import {
  formatIdr,
  getTodayWibIsoDate,
  isValidIsoDate,
  type TransactionItem,
} from '@cash-journal/shared';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

interface PayDateSheetProps {
  transaction: TransactionItem | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (transactionId: string, paymentDate: string) => void;
}

export function PayDateSheet({
  transaction,
  submitting,
  onCancel,
  onConfirm,
}: PayDateSheetProps) {
  const { palette, fonts } = useTheme();
  const insets = useSafeAreaInsets();
  const [paymentDate, setPaymentDate] = useState(() => getTodayWibIsoDate());
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (transaction) {
      setPaymentDate(getTodayWibIsoDate());
      setValidationError(null);
    }
  }, [transaction]);

  function handleConfirm() {
    if (!transaction) return;
    if (!isValidIsoDate(paymentDate.trim())) {
      setValidationError('Enter a valid calendar date in YYYY-MM-DD format.');
      return;
    }
    setValidationError(null);
    onConfirm(transaction.id, paymentDate.trim());
  }

  return (
    <Modal
      visible={Boolean(transaction)}
      transparent
      animationType="slide"
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, { backgroundColor: palette.overlayScrim }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surfaceBgSheet,
              borderColor: palette.surfaceBorderGrid,
              paddingBottom: Math.max(20, insets.bottom + 12),
            },
          ]}
        >
          <Text
            style={[
              styles.title,
              { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
            ]}
          >
            Mark Expense as Paid
          </Text>
          {transaction ? (
            <Text
              style={[
                styles.subtitle,
                { color: palette.surfaceTextSecondary, fontFamily: fonts.sansRegular },
              ]}
            >
              {transaction.merchant_or_title} ({formatIdr(transaction.amount)}) will deduct from{' '}
              {transaction.wallet_name}.
            </Text>
          ) : null}

          <Text
            style={[
              styles.label,
              { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
            ]}
          >
            Payment Date (YYYY-MM-DD, WIB)
          </Text>
          <TextInput
            value={paymentDate}
            onChangeText={(text) => {
              setPaymentDate(text);
              setValidationError(null);
            }}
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

          {validationError ? (
            <Text
              style={{
                color: palette.feedbackNegativeText,
                fontSize: 13,
                fontFamily: fonts.sansMedium,
              }}
            >
              {validationError}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              disabled={submitting}
              onPress={onCancel}
              style={[
                styles.btn,
                {
                  borderColor: palette.surfaceBorderControl,
                  backgroundColor: palette.surfaceBgSubtle,
                },
              ]}
            >
              <Text
                style={{
                  color: palette.surfaceTextPrimary,
                  fontSize: 15,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
                Cancel
              </Text>
            </Pressable>
            <Pressable
              disabled={submitting}
              onPress={handleConfirm}
              style={[
                styles.btnPrimary,
                { backgroundColor: palette.accentPrimaryBg },
              ]}
            >
              <Text
                style={{
                  color: palette.accentPrimaryText,
                  fontSize: 15,
                  fontFamily: fonts.sansSemiBold,
                }}
              >
                {submitting ? 'Settling...' : 'Confirm Paid'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 10,
  },
  title: { fontSize: 18 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, marginTop: 4 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  btn: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
