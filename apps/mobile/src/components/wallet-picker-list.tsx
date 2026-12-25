import { formatIdr, type WalletWithBalance } from '@cash-journal/shared';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

interface WalletPickerListProps {
  label: string;
  wallets: WalletWithBalance[];
  selectedId: string;
  onSelect: (walletId: string) => void;
  disabledId?: string;
}

/**
 * Bank Jago inspired inline wallet picker displaying live derived IDR balance
 * alongside each wallet so users verify available funds before committing.
 */
export function WalletPickerList({
  label,
  wallets,
  selectedId,
  onSelect,
  disabledId,
}: WalletPickerListProps) {
  const { palette, fonts } = useTheme();

  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.label,
          { color: palette.surfaceTextSecondary, fontFamily: fonts.sansSemiBold },
        ]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.listBox,
          {
            borderColor: palette.surfaceBorderGrid,
            backgroundColor: palette.surfaceBgSheet,
          },
        ]}
      >
        {wallets.map((wallet, index) => {
          const isSelected = wallet.id === selectedId;
          const isDisabled = wallet.id === disabledId;
          return (
            <Pressable
              key={wallet.id}
              disabled={isDisabled}
              onPress={() => onSelect(wallet.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled: isDisabled }}
              style={[
                styles.row,
                index > 0 && { borderTopWidth: 1, borderTopColor: palette.surfaceBorderGrid },
                isSelected && { backgroundColor: palette.feedbackPositiveBg },
                isDisabled && { opacity: 0.45 },
              ]}
            >
              <View style={styles.left}>
                <Ionicons
                  name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={isSelected ? palette.accentPrimaryBg : palette.surfaceTextMuted}
                />
                <Text
                  style={[
                    styles.walletName,
                    {
                      color: palette.surfaceTextPrimary,
                      fontFamily: isSelected ? fonts.sansSemiBold : fonts.sansRegular,
                    },
                  ]}
                >
                  {wallet.name}
                </Text>
              </View>
              <Text
                style={[
                  styles.balance,
                  {
                    color: palette.surfaceTextSecondary,
                    fontFamily: fonts.monoMedium,
                  },
                ]}
              >
                {formatIdr(wallet.derived_balance)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  label: { fontSize: 13 },
  listBox: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  row: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  walletName: {
    fontSize: 15,
    flexShrink: 1,
  },
  balance: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
});
