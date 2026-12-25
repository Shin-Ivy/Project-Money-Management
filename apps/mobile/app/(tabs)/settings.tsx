import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatCountdownMmSs } from '@/lib/format-input';
import { useTheme, type ThemePreference } from '@/lib/theme';

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const { token, email, signOut } = useAuth();
  const { preference, setPreference, palette, fonts } = useTheme();
  const [pairing, setPairing] = useState<{
    code: string;
    expiresAtMs: number;
    deepLink: string;
  } | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!pairing) return;
    const tick = () => {
      setRemainingMs(Math.max(0, pairing.expiresAtMs - Date.now()));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [pairing]);

  async function handleGenerateCode() {
    if (!token) return;
    setGenerating(true);
    try {
      const res = await mobileApi.generateTelegramPairCode(token);
      const expiresAtMs = new Date(res.expires_at).getTime();
      setPairing({
        code: res.code,
        expiresAtMs,
        deepLink: res.deep_link,
      });
      setRemainingMs(Math.max(0, expiresAtMs - Date.now()));
    } catch (err) {
      Alert.alert(
        'Telegram Pairing Failed',
        err instanceof Error ? err.message : 'Could not generate pairing code.',
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleOpenTelegram() {
    if (!pairing || remainingMs <= 0) return;
    await Linking.openURL(pairing.deepLink);
  }

  const isExpired = Boolean(pairing && remainingMs <= 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.surfaceBgCanvas }}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text
          style={[
            styles.sectionTitle,
            { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
          ]}
        >
          Telegram Bot Linking
        </Text>
        <Text
          style={{
            fontSize: 13,
            color: palette.surfaceTextSecondary,
            fontFamily: fonts.sansRegular,
            lineHeight: 19,
          }}
        >
          Generate a 6-digit code valid for 5 minutes, then tap Open Telegram Bot to log proof
          photos directly from chat.
        </Text>

        {pairing ? (
          <View
            style={[
              styles.codeBox,
              {
                backgroundColor: palette.surfaceBgSubtle,
                borderColor: isExpired
                  ? palette.feedbackWarningBorder
                  : palette.surfaceBorderGrid,
              },
            ]}
          >
            <Text
              style={[
                styles.codeText,
                {
                  color: isExpired ? palette.surfaceTextMuted : palette.surfaceTextPrimary,
                  fontFamily: fonts.monoSemiBold,
                },
              ]}
            >
              {pairing.code}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: isExpired ? palette.feedbackWarningText : palette.surfaceTextSecondary,
                fontFamily: fonts.monoMedium,
                fontVariant: ['tabular-nums'],
              }}
            >
              {isExpired
                ? 'Code expired - generate a new code'
                : `Expires in ${formatCountdownMmSs(remainingMs)}`}
            </Text>
            <Pressable
              disabled={isExpired}
              onPress={() => void handleOpenTelegram()}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: isExpired
                    ? palette.surfaceBorderControl
                    : palette.accentPrimaryBg,
                  marginTop: 8,
                },
              ]}
            >
              <Text
                style={{
                  color: palette.accentPrimaryText,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: 15,
                }}
              >
                Open Telegram Bot
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          disabled={generating}
          onPress={() => void handleGenerateCode()}
          style={[
            styles.secondaryBtn,
            {
              borderColor: palette.surfaceBorderControl,
              backgroundColor: palette.surfaceBgSheet,
            },
          ]}
        >
          <Text
            style={{
              color: palette.surfaceTextPrimary,
              fontFamily: fonts.sansSemiBold,
              fontSize: 15,
            }}
          >
            {generating ? 'Generating code...' : 'Generate 6-Digit Pairing Code'}
          </Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text
          style={[
            styles.sectionTitle,
            { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
          ]}
        >
          Appearance
        </Text>
        <View style={styles.segmentRow}>
          {THEME_OPTIONS.map((opt) => {
            const active = preference === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setPreference(opt.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentBtn,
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
                    fontSize: 14,
                    color: active ? palette.accentPrimaryText : palette.surfaceTextPrimary,
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text
          style={[
            styles.sectionTitle,
            { color: palette.surfaceTextPrimary, fontFamily: fonts.sansBold },
          ]}
        >
          Account
        </Text>
        <Text
          style={{
            fontSize: 14,
            color: palette.surfaceTextSecondary,
            fontFamily: fonts.sansRegular,
          }}
        >
          {email ?? '-'}
        </Text>
        <Pressable
          onPress={() => void signOut()}
          style={[
            styles.secondaryBtn,
            {
              borderColor: palette.feedbackNegativeBorder,
              backgroundColor: palette.feedbackNegativeBg,
            },
          ]}
        >
          <Text
            style={{
              color: palette.feedbackNegativeText,
              fontFamily: fonts.sansSemiBold,
              fontSize: 15,
            }}
          >
            Sign Out
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  card: { borderWidth: 1, borderRadius: 10, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 16 },
  codeBox: { borderWidth: 1, borderRadius: 8, padding: 14, alignItems: 'center', gap: 6 },
  codeText: { fontSize: 32, letterSpacing: 6, fontVariant: ['tabular-nums'] },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
