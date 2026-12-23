import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'cashjournal_auth_token';
const EMAIL_KEY = 'cashjournal_auth_email';

export interface StoredSession {
  token: string;
  email: string;
}

export async function saveStoredSession(session: StoredSession): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(TOKEN_KEY, session.token),
    SecureStore.setItemAsync(EMAIL_KEY, session.email),
  ]);
}

export async function loadStoredSession(): Promise<StoredSession | null> {
  const [token, email] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(EMAIL_KEY),
  ]);
  if (!token || !email) return null;
  return { token, email };
}

export async function clearStoredSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(EMAIL_KEY),
  ]);
}
