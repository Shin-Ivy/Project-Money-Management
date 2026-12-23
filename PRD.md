# Product Requirements Document (PRD): Proof-Based Personal Cash Management App

- **Document Version:** 1.0 (MVP Locked)
- **Target IDE / Workflow:** Google Antigravity IDE (Monorepo)
- **Engineering Principles:** Karpathy Guidelines (Think Before Coding, Simplicity First, Surgical Changes, Goal-Driven Execution)

---

## 1. Product Overview

A public, B2C **proof-based personal cash journal** designed for speed, auditability, and clean desktop reporting.

### Core Value Proposition
1. **Mandatory Visual Proof for Expenses:** Every expense logged—via Mobile or Telegram—must attach visual proof (`RECEIPT`, `ITEM`, or `CONTEXT` photo such as location/current situation).
2. **Multi-Channel Input:** Fast daily logging via a **React Native** mobile app or an account-linked **Telegram Bot** with 1-tap inline confirmation.
3. **Desktop Read-Only Spreadsheet View:** A browser-based **Next.js** companion displaying an Excel-like read-only ledger grid with filters, proof previews, and `.xlsx` / `.csv` export.
4. **Low-Cost Hybrid Receipt Scanning:** On-device **Google ML Kit** OCR on Mobile ($0 server OCR cost) paired with a low-cost LLM API to structure raw receipt text into a summary draft.

---

## 2. Locked Tech Stack & Monorepo Structure

All business rules, balance calculations, and proof validations live strictly in the **Next.js Backend API** (Single Source of Truth). Mobile, Web, and Telegram act as thin clients.

```text
cash-journal/
├── apps/
│   ├── mobile/          # React Native (Expo Dev Build) + Google ML Kit OCR
│   └── web/             # Next.js (App Router) — Backend API, Telegram Webhook, Read-Only Spreadsheet UI
├── packages/
│   └── shared/          # Shared TypeScript types, Zod validation schemas, currency/date utilities
└── docs/
    └── PRD.md           # This specification
```

| Layer | Locked Technology | Implementation Notes |
| :--- | :--- | :--- |
| **Mobile App** | React Native (Expo Development Build) | Requires native build (`expo prebuild`) for ML Kit; will **not** work in Expo Go. Supports Camera + Photo Gallery. |
| **Mobile OCR** | Google ML Kit Text Recognition | Runs 100% on-device (offline, zero server cost). Sends extracted raw text only to Backend API. |
| **Web & API** | Next.js (App Router, TypeScript) | Single backend serving REST APIs, Telegram Webhook, and Read-Only Spreadsheet UI. |
| **Telegram Bot** | `grammY` (`webhookCallback(bot, 'std/http')`) | Mounted at `/api/webhooks/telegram`; verified via `X-Telegram-Bot-Api-Secret-Token`. |
| **Database** | PostgreSQL (Drizzle ORM or Prisma) | Monetary values stored strictly as `BIGINT` (integer smallest unit, e.g., IDR). No `FLOAT`/`DOUBLE`. |
| **Object Storage** | Cloudflare R2 (Private S3-compatible bucket) | Zero egress cost. Strip EXIF metadata and compress to WebP (`max-width: 1280px`) before storing. Serve via short-lived presigned URLs. |
| **AI Structurer** | Low-cost LLM API (e.g., Gemini 3.1 Flash-Lite) | Text-only mode for Mobile OCR text; Vision mode for Telegram photos only when no caption amount is provided. |

---

## 3. Strict Non-Goals (Simplicity First / YAGNI)

Do **not** implement any of the following in v1:
- **No Web Mutations:** Desktop Web is strictly read-only. No add, edit, or delete transaction controls on Web.
- **No Line-Item Parsing:** Extract receipt **summary only** (`purchase_date`, `merchant_or_title`, `amount`, `category_id`). Do not split individual line items, taxes, or discounts.
- **No Partial Payments / Installments:** Settlement is strictly binary (`PAID` or `UNPAID` full single settlement).
- **No Python / PaddleOCR Microservice:** Keep backend 100% TypeScript inside Next.js.
- **No Native Desktop Wrapper (Electron/Tauri):** Desktop experience is Web browser only.
- **No Two-Way Google Sheets Sync:** One-way `.xlsx` and `.csv` export only.

---

## 4. Domain Rules & Accounting Invariants

Enforce all invariants at both the API validation layer (Zod) and PostgreSQL constraint level:

1. **Mandatory Expense Proof:**
   - If `type === 'EXPENSE'`, both `proof_type` (`RECEIPT | ITEM | CONTEXT`) and `proof_object_key` are required. Missing either returns `HTTP 400`.
   - `INCOME` and `TRANSFER` do not require proof photos.
2. **Separated Purchase Date vs. Payment Date:**
   - `purchase_date` (`DATE`, required): Date the purchase or income occurred.
   - `payment_date` (`DATE`, nullable): Date cash actually moved in/out of the wallet.
   - `status === 'PAID'` requires `payment_date` (defaults to `purchase_date` if paid immediately).
   - `status === 'UNPAID'` requires `payment_date === NULL`.
3. **Ledger-Derived Wallet Balance (No Manual Balance Drift):**
   - Never overwrite a stored balance column manually. Derive each wallet balance from the ledger:

```text
WalletBalance(w) =
  initial_balance(w)
  + SUM(amount WHERE type = 'INCOME'   AND status = 'PAID' AND wallet_id = w)
  + SUM(amount WHERE type = 'TRANSFER' AND status = 'PAID' AND to_wallet_id = w)
  - SUM(amount WHERE type = 'EXPENSE'  AND status = 'PAID' AND wallet_id = w)
  - SUM(amount WHERE type = 'TRANSFER' AND status = 'PAID' AND wallet_id = w)
```

   - `UNPAID` expenses appear in spending views (by `purchase_date`) and unpaid liability totals, but **do not** deduct wallet cash until marked `PAID`.
   - `VOID` entries are never hard-deleted (audit trail preserved) and are excluded from all balance and summary totals.
4. **Internal Wallet Transfers:**
   - `type === 'TRANSFER'` requires `wallet_id` (source) and `to_wallet_id` (destination) where `wallet_id !== to_wallet_id`.
   - Transfers move balances between wallets without inflating `INCOME` or `EXPENSE` totals.
5. **Human-in-the-Loop AI:**
   - AI scan outputs only populate a draft. Records commit to `transactions` only after explicit user confirmation on Mobile or via Telegram inline buttons.

---

## 5. Database Schema (PostgreSQL)

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE telegram_links (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  telegram_user_id BIGINT UNIQUE NOT NULL,
  telegram_username TEXT,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE telegram_pairing_codes (
  code CHAR(6) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  initial_balance BIGINT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
  UNIQUE (user_id, name, type)
);

CREATE TABLE transactions (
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

CREATE TABLE ai_usage_daily (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  scan_count INT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);

CREATE INDEX idx_transactions_user_purchase_date ON transactions(user_id, purchase_date DESC);
CREATE INDEX idx_transactions_user_payment_date ON transactions(user_id, payment_date DESC);
CREATE INDEX idx_transactions_user_wallet ON transactions(user_id, wallet_id);
CREATE INDEX idx_transactions_user_status ON transactions(user_id, status);
```

---

## 6. Functional Specifications

### 6.1 Mobile App (React Native — Primary Client)
- **Auth & Seeding:** Email/password signup & login (token stored in `expo-secure-store`). On signup, seed default wallet (`Cash`) and default categories (`Food & Drink`, `Transport`, `Bills`, `Shopping`, `Salary`, `Other`).
- **Wallets & Categories:** Create/archive wallets, view derived balances per wallet, view total unpaid obligations, manage custom categories.
- **Expense Entry Flow (Camera + Gallery + ML Kit):**
  1. User picks image via **Camera** or **Photo Gallery** and selects `proof_type` (`RECEIPT`, `ITEM`, or `CONTEXT`).
  2. Client resizes/compresses image (`max-width: 1280px`, WebP/JPEG, EXIF stripped).
  3. If `proof_type === 'RECEIPT'`:
     - Run on-device **Google ML Kit Text Recognition**.
     - Gate: If extracted text has `>= 15` characters and contains at least one numeric digit, call `POST /api/ai/parse-receipt-text` with `{ raw_text }` to auto-fill draft fields (`purchase_date`, `merchant_or_title`, `amount`, `category_id`).
     - Otherwise, skip AI call and open manual form with proof attached.
  4. Request presigned PUT URL (`POST /api/uploads/presign`), upload directly to Cloudflare R2, and submit `POST /api/transactions` after user reviews and taps Save.
- **Income & Transfer Entry:** Standard forms without photo requirement.
- **Unpaid Settlement & Void:** Dedicated `UNPAID` list with 1-tap **"Mark as Paid"** (`PATCH /api/transactions/:id/pay` with `payment_date`) and **"Void"** (`PATCH /api/transactions/:id/void`).
- **Telegram Linking:** Generate 6-digit code (`POST /api/telegram/pair-code`, 5-minute TTL) with tap-to-open link `https://t.me/<BOT_USERNAME>?start=<CODE>`.

### 6.2 Telegram Bot (`grammY` Webhook in Next.js)
- **Linking:** `/start <6-digit-code>` links `telegram_user_id` to `user_id` and deletes the used pairing code.
- **Expense Logging (Mandatory Photo):**
  - Text-only expense attempts are rejected with guidance to send a photo of the receipt, item, or current location/context.
  - On receiving a **photo**:
    1. Download image from Telegram File API, strip EXIF and compress to WebP (`sharp`), upload to R2 under `proofs/{user_id}/{uuid}.webp`.
    2. **Cost-Saving Gate:**
       - If caption contains an explicit amount (e.g., `"coffee 25000 BCA"`) -> parse caption deterministically, skip LLM call.
       - If caption is empty -> call low-cost Vision LLM to detect if image is a receipt and extract `{ purchase_date, merchant_or_title, amount, category_id }`. If non-receipt (`ITEM` / `CONTEXT`), prompt user to reply with `<amount> <title>`.
    3. Reply with draft summary and inline keyboard: **`[Save Paid]`**, **`[Save Unpaid]`**, **`[Switch Wallet]`**, **`[Cancel]`**.
- **Income & Transfer Commands (No Photo Required):**
  - `/income <amount> <title> [wallet]`
  - `/transfer <amount> <from_wallet> <to_wallet>`
  - Both respond with a summary card + **`[Confirm]`** / **`[Cancel]`** inline buttons.

### 6.3 Desktop Web App ("View in Spreadsheet")
- **Auth:** Shared email/password login with HTTP-only session cookie.
- **KPI Summary Header:** Total Income (Paid), Total Expense (Paid), Total Unpaid, and Per-Wallet Balances matching current active filters.
- **Read-Only Excel-Style Grid:**
  - High-density tabular layout: sticky header, visible cell gridlines, tabular monospace numerals, column sorting.
  - **Columns:**
    1. `Purchase Date`
    2. `Payment Date` (`-` when `UNPAID`)
    3. `Status` (`Paid` / `Unpaid` / `Void`)
    4. `Type` (`Income` / `Expense` / `Transfer`)
    5. `Wallet` (shows `Source -> Destination` for transfers)
    6. `Category`
    7. `Merchant / Title`
    8. `Notes`
    9. `Inflow` (numeric integer)
    10. `Outflow` (numeric integer)
    11. `Proof` (clickable badge opening lightbox modal via 5-minute R2 presigned GET URL)
  - **Filters:** Date range (toggleable by `purchase_date` or `payment_date`), Wallet, Category, Type, Status, keyword search.
  - **Zero Mutation Controls:** No create, inline edit, or delete buttons exist in the Web UI.
- **Export Engine:**
  - **Export `.xlsx` (SheetJS):** Generates a 2-sheet workbook (`Ledger` with true integer columns so `=SUM()` works natively, plus `Wallet Summary`).
  - **Export `.csv`:** UTF-8 CSV reflecting active table filters.

---

## 7. API Contracts & Security Guardrails

### Core REST Endpoints (`/api/...`)
| Method & Path | Purpose |
| :--- | :--- |
| `POST /api/auth/register`, `/login`, `/logout` | User authentication & default wallet/category seeding |
| `GET /api/wallets`, `POST /api/wallets`, `PATCH /api/wallets/:id` | Wallet CRUD + dynamically derived balances |
| `GET /api/categories`, `POST /api/categories` | Category listing & creation |
| `GET /api/transactions` | Filtered, paginated ledger query (Mobile + Web Spreadsheet) |
| `POST /api/transactions` | Create `INCOME`, `EXPENSE` (proof required), or `TRANSFER` |
| `PATCH /api/transactions/:id/pay` | Transition `UNPAID` -> `PAID` with `payment_date` |
| `PATCH /api/transactions/:id/void` | Transition `PAID` / `UNPAID` -> `VOID` |
| `POST /api/uploads/presign` | Return 5-minute R2 PUT URL (MIME: `image/webp` or `image/jpeg`, max 1 MB) |
| `GET /api/uploads/view?key=...` | Verify key ownership (`proofs/{auth.userId}/...`), return 5-minute R2 GET URL |
| `POST /api/ai/parse-receipt-text` | Structure ML Kit raw text into `{ purchase_date, merchant_or_title, amount, category_id }` |
| `POST /api/telegram/pair-code` | Issue 6-digit pairing code (TTL 5 min) |
| `POST /api/webhooks/telegram` | `grammY` webhook handler |

### Mandatory Public Guardrails
- **AI Scan Rate Limit:** Enforce max **40 AI scans/user/day** via `ai_usage_daily`. Return `HTTP 429` with graceful fallback to manual entry when reached; manual entry with photo remains unlimited.
- **Strict Object Ownership:** R2 keys must follow `proofs/{user_id}/{uuid}.webp`. `/api/uploads/view` must reject mismatched prefixes with `HTTP 403`.
- **EXIF Privacy Scrubbing:** Strip all EXIF/GPS metadata on client (Mobile) and server (Telegram webhook via `sharp`) before uploading to R2.

### Environment Variables (`.env.example`)
```env
DATABASE_URL="postgresql://user:pass@localhost:5432/cash_journal"
JWT_SECRET="replace-with-32-char-secret"

R2_ACCOUNT_ID=""
R2_ACCESS_KEY_ID=""
R2_SECRET_ACCESS_KEY=""
R2_BUCKET_NAME="cash-journal-proofs"

LLM_API_KEY=""
LLM_MODEL="gemini-3.1-flash-lite"

TELEGRAM_BOT_TOKEN=""
TELEGRAM_WEBHOOK_SECRET=""
```

---

## 8. Goal-Driven Execution Milestones (Antigravity Plan)

Execute sequentially. Do not start the next milestone until every verification check passes.

### Milestone 1: Monorepo, Shared Schemas & PostgreSQL Ledger
- **Build:** Scaffold `apps/web`, `apps/mobile`, and `packages/shared`; apply PostgreSQL migrations; implement auth, wallets, categories, and transaction API routes.
- **Verify:** Automated integration tests pass for:
  1. `EXPENSE` without `proof_object_key` or `proof_type` returns `HTTP 400`.
  2. `UNPAID` expense leaves derived wallet balance unchanged until `/pay` is called.
  3. `TRANSFER` moves funds between wallets while keeping total combined balance unchanged.
  4. `VOID` removes transaction impact from derived wallet balance with zero drift.

### Milestone 2: Cloudflare R2 Storage & Hybrid AI Parser
- **Build:** Presigned R2 upload/view endpoints, `sharp` EXIF-strip/WebP utility, LLM receipt text parser, and `ai_usage_daily` rate limiter.
- **Verify:**
  1. Uploading a 5 MB JPEG with GPS EXIF produces a `< 300 KB` EXIF-free WebP object in R2.
  2. Requesting another user's `proof_object_key` returns `HTTP 403`.
  3. Sample Indonesian thermal receipt text parses into valid Zod-checked JSON in `< 2s`.
  4. Request #41 in one day returns `HTTP 429`.

### Milestone 3: Telegram Bot Integration
- **Build:** 6-digit pairing endpoint and `grammY` webhook supporting photo expenses (caption shortcut + Vision fallback), `/income`, `/transfer`, and inline button callbacks.
- **Verify:**
  1. Expired pairing code is rejected.
  2. Text-only expense message is rejected with prompt to send a photo.
  3. Photo with caption `"kopi 25000"` creates draft without invoking LLM.
  4. Photo without caption produces draft card whose `[Save Paid]` and `[Save Unpaid]` callbacks commit cleanly to PostgreSQL.

### Milestone 4: Desktop Web Read-Only Spreadsheet & Export
- **Build:** Login screen, KPI summary bar, read-only Excel-style data grid, filters, proof image lightbox modal, and `.xlsx` / `.csv` exports.
- **Verify:**
  1. Web UI contains zero mutation endpoints or edit/delete buttons.
  2. Filters by date range (`purchase_date` and `payment_date`), wallet, category, and status return accurate rows and KPIs.
  3. Exported `.xlsx` opens in Excel/Google Sheets with numeric `Inflow` and `Outflow` cells compatible with `=SUM()`.

### Milestone 5: React Native Mobile App (Expo Dev Build)
- **Build:** Auth screens, wallet dashboard, Camera + Gallery expense flow, on-device Google ML Kit OCR integration, draft confirmation screen, `UNPAID` settlement list, and Telegram pairing UI.
- **Verify:**
  1. On a physical Android/iOS Expo Dev Build, photographing a receipt runs ML Kit offline and pre-fills the draft form via `/api/ai/parse-receipt-text`.
  2. Selecting a transfer screenshot or item photo from Gallery creates a valid `EXPENSE` without calling the AI parser.
  3. Marking an `UNPAID` entry as `PAID` updates wallet balance immediately on both Mobile and Web Spreadsheet.

---

## 9. Agent Coding Guidelines (Antigravity Rules)
- **No silent assumptions:** If any schema field, UI state, or auth flow is ambiguous, stop and ask before generating speculative code.
- **Keep it minimal:** Avoid unnecessary abstractions, state libraries, or premature caching layers not required by the milestones above.
- **Surgical diffs:** Touch only files directly scoped to the active milestone.
- **Verify before advancing:** Run tests/typechecks (`tsc --noEmit`) at the end of every milestone before moving on.