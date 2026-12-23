'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from './theme-toggle';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Sign in failed. Verify your email and password.');
        setSubmitting(false);
        return;
      }

      router.replace('/');
      router.refresh();
    } catch {
      setErrorMessage('Network error while contacting server. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div>
            <h1 className="auth-title">CashJournal</h1>
            <p className="auth-subtitle">Sign in to open the read-only desktop spreadsheet.</p>
          </div>
          <ThemeToggle />
        </div>

        {errorMessage ? (
          <div className="error-banner" role="alert">
            {errorMessage}
          </div>
        ) : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field-control">
            <label htmlFor="login-email" className="field-label">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              className="auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field-control">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter password"
              className="auth-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Open Read-Only Ledger'}
          </button>
        </form>

        <p className="kpi-sub">
          Accounts and daily transactions are created in the CashJournal mobile app or linked Telegram bot.
        </p>
      </div>
    </main>
  );
}
