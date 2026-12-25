import type {
  AllowedProofMime,
  CategoryItem,
  CategoryType,
  LedgerResponse,
  ProofType,
  ReceiptDraft,
  TransactionType,
  WalletWithBalance,
} from '@cash-journal/shared';

const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);

export class ApiError extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(message: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (options.token) {
    headers.authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string' ? data.error : `Request failed (HTTP ${res.status})`;
    throw new ApiError(
      message,
      res.status,
      typeof data.details === 'object' && data.details !== null
        ? (data.details as Record<string, unknown>)
        : undefined,
    );
  }

  return data as T;
}

export const mobileApi = {
  register(email: string, password: string) {
    return apiRequest<{ user: { id: string; email: string }; token: string }>('/api/auth/register', {
      method: 'POST',
      body: { email, password },
    });
  },

  login(email: string, password: string) {
    return apiRequest<{ user: { id: string; email: string }; token: string }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  },

  getWallets(token: string, includeArchived = false) {
    return apiRequest<{ wallets: WalletWithBalance[] }>(
      `/api/wallets${includeArchived ? '?include_archived=true' : ''}`,
      { token },
    );
  },

  createWallet(token: string, payload: { name: string; initial_balance: number }) {
    return apiRequest<{ wallet: WalletWithBalance }>('/api/wallets', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateWallet(token: string, id: string, payload: { name?: string; is_archived?: boolean }) {
    return apiRequest<{ wallet: WalletWithBalance }>(`/api/wallets/${id}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  getCategories(token: string) {
    return apiRequest<{ categories: CategoryItem[] }>('/api/categories', { token });
  },

  createCategory(token: string, payload: { name: string; type: CategoryType }) {
    return apiRequest<{ category: CategoryItem }>('/api/categories', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  getLedger(token: string, queryString = '') {
    return apiRequest<LedgerResponse>(`/api/transactions${queryString ? `?${queryString}` : ''}`, {
      token,
    });
  },

  createTransaction(
    token: string,
    payload: {
      type: TransactionType;
      wallet_id: string;
      to_wallet_id?: string | null;
      category_id?: string | null;
      amount: number;
      merchant_or_title: string;
      notes?: string | null;
      purchase_date: string;
      payment_date?: string | null;
      status: 'PAID' | 'UNPAID';
      proof_type?: ProofType | null;
      proof_object_key?: string | null;
      source?: 'MOBILE';
    },
  ) {
    return apiRequest<{ transaction: { id: string } }>('/api/transactions', {
      method: 'POST',
      token,
      body: { ...payload, source: 'MOBILE' },
    });
  },

  payTransaction(token: string, id: string, payment_date: string) {
    return apiRequest<{ transaction: { id: string; status: string } }>(
      `/api/transactions/${id}/pay`,
      {
        method: 'PATCH',
        token,
        body: { payment_date },
      },
    );
  },

  voidTransaction(token: string, id: string) {
    return apiRequest<{ transaction: { id: string; status: string } }>(
      `/api/transactions/${id}/void`,
      {
        method: 'PATCH',
        token,
      },
    );
  },

  presignUpload(token: string, payload: { mime_type: AllowedProofMime; file_size: number }) {
    return apiRequest<{
      proof_object_key: string;
      upload_url: string;
      expires_in_seconds: number;
    }>('/api/uploads/presign', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  getProofViewUrl(token: string, proofObjectKey: string) {
    return apiRequest<{
      proof_object_key: string;
      view_url: string;
      expires_in_seconds: number;
    }>(`/api/uploads/view?key=${encodeURIComponent(proofObjectKey)}`, {
      token,
    });
  },

  parseReceiptText(token: string, raw_text: string) {
    return apiRequest<{ draft: ReceiptDraft; quota: { used: number; limit: number } }>(
      '/api/ai/parse-receipt-text',
      {
        method: 'POST',
        token,
        body: { raw_text },
      },
    );
  },

  generateTelegramPairCode(token: string) {
    return apiRequest<{ code: string; expires_at: string; deep_link: string }>(
      '/api/telegram/pair-code',
      {
        method: 'POST',
        token,
      },
    );
  },
};
