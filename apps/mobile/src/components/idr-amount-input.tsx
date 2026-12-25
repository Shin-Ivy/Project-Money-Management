import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatDigitsAsIdr, sanitizeIdrDigits } from '@/lib/format-input';
import { useTheme } from '@/lib/theme';

interface IdrAmountInputProps {
  /** Raw numeric digit string (e.g. "25000") */
  digits: string;
  onChangeDigits: (nextDigits: string) => void;
  tone?: 'neutral' | 'positive';
  label?: string;
  accessibilityLabel?: string;
}

export function IdrAmountInput({
  digits,
  onChangeDigits,
  tone = 'neutral',
  label = 'Amount (IDR)',
  accessibilityLabel = 'Amount in Indonesian Rupiah',
}: IdrAmountInputProps) {
  const { palette, fonts } = useTheme();
  const formatted = formatDigitsAsIdr(digits);
  const textColor =
    tone === 'positive' ? palette.feedbackPositiveText : palette.surfaceTextPrimary;

  return (
    <View style={styles.wrapper}>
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
          styles.field,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderColor: palette.surfaceBorderControl,
          },
        ]}
      >
        <Text
          style={[
            styles.prefix,
            { color: palette.surfaceTextMuted, fontFamily: fonts.monoMedium },
          ]}
        >
          Rp
        </Text>
        <TextInput
          value={formatted}
          onChangeText={(next) => onChangeDigits(sanitizeIdrDigits(next))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={palette.surfaceTextMuted}
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.input,
            {
              color: textColor,
              fontFamily: fonts.monoSemiBold,
            },
          ]}
        />
        {digits.length > 0 ? (
          <Pressable
            onPress={() => onChangeDigits('')}
            accessibilityRole="button"
            accessibilityLabel="Clear amount"
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={20} color={palette.surfaceTextMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  label: { fontSize: 13 },
  field: {
    minHeight: 66,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  prefix: {
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  input: {
    flex: 1,
    fontSize: 34,
    paddingVertical: 4,
    fontVariant: ['tabular-nums'],
  },
  clearBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
});
