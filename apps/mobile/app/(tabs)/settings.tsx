import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { mobileApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme';

export default function SettingsScreen() {
  const { token, email, signOut } = useAuth();
  const { mode, palette, toggleTheme } = useTheme();
  const [pairing, setPairing] = useState<{
    code: string;
    expires_at: string;
    deep_link: string;
  } | null>(null);
  const [generating, setGenerating] = useState(false);

  async function handleGenerateCode() {
    if (!token) return;
    setGenerating(true);
    try {
      const res = await mobileApi.generateTelegramPairCode(token);
      setPairing(res);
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
    if (!pairing) return;
    await Linking.openURL(pairing.deep_link);
  }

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
        <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>
          Telegram Bot Linking
        </Text>
        <Text style={{ fontSize: 13, color: palette.surfaceTextSecondary }}>
          Generate a 6-digit code valid for 5 minutes, then tap Open Telegram to link your account.
        </Text>

        {pairing ? (
          <View
            style={[
              styles.codeBox,
              {
                backgroundColor: palette.surfaceBgSubtle,
                borderColor: palette.surfaceBorderGrid,
              },
            ]}
          >
            <Text style={[styles.codeText, { color: palette.surfaceTextPrimary }]}>
              {pairing.code}
            </Text>
            <Text style={{ fontSize: 12, color: palette.surfaceTextMuted }}>
              Expires at {new Date(pairing.expires_at).toLocaleTimeString()}
            </Text>
            <Pressable
              onPress={() => void handleOpenTelegram()}
              style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg, marginTop: 8 }]}
            >
              <Text style={{ color: palette.accentPrimaryText, fontWeight: '600', fontSize: 15 }}>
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
          <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600', fontSize: 15 }}>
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
        <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>Appearance</Text>
        <Pressable
          onPress={toggleTheme}
          style={[
            styles.secondaryBtn,
            {
              borderColor: palette.surfaceBorderControl,
              backgroundColor: palette.surfaceBgSheet,
            },
          ]}
        >
          <Text style={{ color: palette.surfaceTextPrimary, fontWeight: '600', fontSize: 15 }}>
            Current Theme: {mode === 'dark' ? 'Dark' : 'Light'} (Tap to switch)
          </Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceBgSheet, borderColor: palette.surfaceBorderGrid },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: palette.surfaceTextPrimary }]}>Account</Text>
        <Text style={{ fontSize: 14, color: palette.surfaceTextSecondary }}>{email ?? '-'}</Text>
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
          <Text style={{ color: palette.feedbackNegativeText, fontWeight: '600', fontSize: 15 }}>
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
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  codeBox: { borderWidth: 1, borderRadius: 8, padding: 14, alignItems: 'center', gap: 4 },
  codeText: { fontSize: 32, fontWeight: '700', letterSpacing: 6, fontVariant: ['tabular-nums'] },
  primaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
