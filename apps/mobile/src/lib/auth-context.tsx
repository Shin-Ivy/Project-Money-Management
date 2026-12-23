import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { mobileApi } from './api';
import { clearStoredSession, loadStoredSession, saveStoredSession } from './auth-storage';

interface AuthContextValue {
  token: string | null;
  email: string | null;
  initializing: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    loadStoredSession()
      .then((stored) => {
        if (stored) {
          setToken(stored.token);
          setEmail(stored.email);
        }
      })
      .finally(() => setInitializing(false));
  }, []);

  const signIn = useCallback(async (inputEmail: string, password: string) => {
    const res = await mobileApi.login(inputEmail, password);
    await saveStoredSession({ token: res.token, email: res.user.email });
    setToken(res.token);
    setEmail(res.user.email);
  }, []);

  const signUp = useCallback(async (inputEmail: string, password: string) => {
    const res = await mobileApi.register(inputEmail, password);
    await saveStoredSession({ token: res.token, email: res.user.email });
    setToken(res.token);
    setEmail(res.user.email);
  }, []);

  const signOut = useCallback(async () => {
    await clearStoredSession();
    setToken(null);
    setEmail(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ token, email, initializing, signIn, signUp, signOut }),
    [token, email, initializing, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
