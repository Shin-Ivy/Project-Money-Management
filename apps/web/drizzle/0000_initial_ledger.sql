CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS telegram_links (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  telegram_user_id BIGINT UNIQUE NOT NULL,
  telegram_username TEXT,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS telegram_pairing_codes (
  code CHAR(6) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  initial_balance BIGINT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
  UNIQUE (user_id, name, type)
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER')),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  to_wallet_id UUID REFERENCES wallets(id),
  category_id UUID REFERENCES categories(id),

  amount BIGINT NOT NULL CHECK (amount > 0),
  merchant_or_title TEXT NOT NULL,
  notes TEXT,

  purchase_date DATE NOT NULL,
  payment_date DATE,
  status TEXT NOT NULL CHECK (status IN ('PAID', 'UNPAID', 'VOID')),

  proof_type TEXT CHECK (proof_type IN ('RECEIPT', 'ITEM', 'CONTEXT')),
  proof_object_key TEXT,
  source TEXT NOT NULL CHECK (source IN ('MOBILE', 'TELEGRAM')),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_expense_proof CHECK (
    type <> 'EXPENSE' OR (proof_type IS NOT NULL AND proof_object_key IS NOT NULL)
  ),
  CONSTRAINT chk_transfer_wallets CHECK (
    (type = 'TRANSFER' AND to_wallet_id IS NOT NULL AND to_wallet_id <> wallet_id)
    OR (type <> 'TRANSFER' AND to_wallet_id IS NULL)
  ),
  CONSTRAINT chk_payment_status CHECK (
    (status = 'PAID' AND payment_date IS NOT NULL)
    OR (status = 'UNPAID' AND payment_date IS NULL)
    OR (status = 'VOID')
  )
);

CREATE TABLE IF NOT EXISTS ai_usage_daily (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  scan_count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);

CREATE TABLE IF NOT EXISTS telegram_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  telegram_chat_id BIGINT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER')),
  wallet_id UUID NOT NULL REFERENCES wallets(id),
  to_wallet_id UUID REFERENCES wallets(id),
  category_id UUID REFERENCES categories(id),
  amount BIGINT CHECK (amount IS NULL OR amount > 0),
  merchant_or_title TEXT,
  purchase_date DATE NOT NULL,
  proof_type TEXT CHECK (proof_type IS NULL OR proof_type IN ('RECEIPT', 'ITEM', 'CONTEXT')),
  proof_object_key TEXT,
  awaiting_text_reply BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_purchase_date ON transactions(user_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_payment_date ON transactions(user_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_wallet ON transactions(user_id, wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_status ON transactions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_telegram_drafts_chat_expires ON telegram_drafts(telegram_chat_id, expires_at);
