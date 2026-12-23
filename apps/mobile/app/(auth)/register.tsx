import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const { palette } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await signUp(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: palette.surfaceBgCanvas }]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: palette.surfaceBgSheet,
            borderColor: palette.surfaceBorderGrid,
          },
        ]}
      >
        <Text style={[styles.title, { color: palette.surfaceTextPrimary }]}>Create Account</Text>
        <Text style={[styles.subtitle, { color: palette.surfaceTextSecondary }]}>
          Seeds your default Cash wallet and standard income/expense categories.
        </Text>

        {error ? (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: palette.feedbackNegativeBg,
                borderColor: palette.feedbackNegativeBorder,
              },
            ]}
          >
            <Text style={{ color: palette.feedbackNegativeText, fontSize: 14 }}>{error}</Text>
          </View>
        ) : null}

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="name@example.com"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            {
              color: palette.surfaceTextPrimary,
              borderColor: palette.surfaceBorderControl,
              backgroundColor: palette.surfaceBgSheet,
            },
          ]}
        />

        <Text style={[styles.label, { color: palette.surfaceTextSecondary }]}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Minimum 8 characters"
          placeholderTextColor={palette.surfaceTextMuted}
          style={[
            styles.input,
            {
              color: palette.surfaceTextPrimary,
              borderColor: palette.surfaceBorderControl,
              backgroundColor: palette.surfaceBgSheet,
            },
          ]}
        />

        <Pressable
          onPress={handleSubmit}
          disabled={submitting}
          style={[styles.primaryBtn, { backgroundColor: palette.accentPrimaryBg }]}
        >
          <Text style={[styles.primaryBtnText, { color: palette.accentPrimaryText }]}>
            {submitting ? 'Creating account...' : 'Create Account'}
          </Text>
        </Pressable>

        <Link href="/(auth)/login" asChild>
          <Pressable style={styles.secondaryLink}>
            <Text style={{ color: palette.accentPrimaryBg, fontSize: 15, fontWeight: '600' }}>
              Already have an account? Sign in
            </Text>
          </Pressable>
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { borderWidth: 1, borderRadius: 12, padding: 20, gap: 10 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, marginBottom: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '600' },
  secondaryLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  errorBox: { borderWidth: 1, borderRadius: 8, padding: 10 },
});
