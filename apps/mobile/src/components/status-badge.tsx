import type { ProofType, TransactionStatus } from '@cash-journal/shared';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

export function StatusBadge({ status }: { status: TransactionStatus }) {
  const { palette, fonts } = useTheme();

  const colors =
    status === 'PAID'
      ? {
          bg: palette.feedbackPositiveBg,
          border: palette.feedbackPositiveBorder,
          text: palette.feedbackPositiveText,
          label: 'Paid',
        }
      : status === 'UNPAID'
        ? {
            bg: palette.feedbackWarningBg,
            border: palette.feedbackWarningBorder,
            text: palette.feedbackWarningText,
            label: 'Unpaid',
          }
        : {
            bg: palette.feedbackNeutralBg,
            border: palette.feedbackNeutralBorder,
            text: palette.feedbackNeutralText,
            label: 'Void',
          };

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <Text style={[styles.text, { color: colors.text, fontFamily: fonts.sansSemiBold }]}>
        {colors.label}
      </Text>
    </View>
  );
}

export function ProofTypeBadge({ proofType }: { proofType: ProofType }) {
  const { palette, fonts } = useTheme();
  const label =
    proofType === 'RECEIPT' ? 'Receipt' : proofType === 'ITEM' ? 'Item' : 'Context';

  return (
    <View
      style={[
        styles.proofBadge,
        {
          backgroundColor: palette.surfaceBgSubtle,
          borderColor: palette.surfaceBorderGrid,
        },
      ]}
    >
      <Text
        style={[
          styles.proofText,
          { color: palette.surfaceTextSecondary, fontFamily: fonts.sansMedium },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
  },
  proofBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  proofText: {
    fontSize: 11,
  },
});
