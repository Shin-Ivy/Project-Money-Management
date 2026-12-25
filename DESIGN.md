# CashJournal Design System (`DESIGN.md`)

Original visual direction and Figma-ready token specification for **CashJournal**, a proof-based personal cash management application spanning a **React Native (Expo)** fast-capture mobile app and a strictly **read-only Next.js** desktop spreadsheet companion.

---

## 1. Brand Identity & Design Dials

- **Product Name / Wordmark:** `CashJournal` (rendered as a clean typographic wordmark in `IBM Plex Sans` SemiBold, no fabricated logo mark).
- **UI Language:** Pure English across Mobile and Desktop Web.
- **Currency & Locale:** IDR integer smallest unit (`Rp 25.000`), zero fractional digits; default calendar fallback `Asia/Jakarta` (WIB / UTC+7).
- **Personality:** Calm, audit-grade personal ledger. Warm neutral paper surfaces for sustained desktop reading paired with high-contrast forest pine and emerald signals for verified cash flow.
- **Anti-Slop Dials:** `ENERGY 1` (restrained institutional calm), `RHYTHM 2` (clear hierarchy between KPI strip, filter toolbar, and dense spreadsheet grid), `MOTION 1` (functional transitions only: hover, dialog open, focus ring; zero decorative loops).

### Decision Rationale (`antislop` R-31)
- **Why Warm Paper + Deep Audit Pine instead of generic blue/purple or clone palettes:** Personal cash ledgers are read in long desktop sessions; warm stone surfaces (`#F6F5F1`) reduce white-screen glare while deep pine (`#14533C`) signals financial verification without copying Mercury's cool monochrome, Wise's neon lime, or Ramp's volt yellow.
- **Why neutral ink for ordinary expenses (`Outflow`) instead of red:** Everyday spending is normal ledger activity, not an error. Reserving crimson (`#B42318`) strictly for system/validation errors prevents alarm fatigue while letting emerald (`Inflow` / `Paid`) and amber (`Unpaid` liability) communicate state immediately.
- **Why `IBM Plex Sans` + `IBM Plex Mono`:** Engineered specifically for high-legibility financial tables and numerals (`0` vs `O`, `1` vs `l`) with native tabular digits (`font-variant-numeric: tabular-nums`), avoiding generic AI default font pairings.
- **Why two distinct platform layouts (Web Spreadsheet vs Mobile Lists):** A dense 11-column ledger cannot be squeezed onto a phone screen; Desktop optimizes audit scanning and Excel export, while Mobile optimizes 3-second proof capture and 1-tap unpaid settlement.
- **Why Light + Dark Mode toggle:** Users log expenses at night (Mobile) and reconcile spreadsheets during daytime or evening (Desktop). Both modes are first-class tokens with verified WCAG 2.1 AA contrast (`>= 4.5:1` text, `>= 3:1` non-text).

---

## 2. Figma-Ready 3-Tier Variable Architecture (`figma-use` / `figcraft-use`)

Tokens are structured into three Figma Variable Collections with explicit scopes (never `ALL_SCOPES`) and code syntax bindings (`packages/shared/src/tokens.ts` for React Native and `apps/web/src/app/globals.css` for Web):

### Collection 1: `Primitives` (Single Mode: `Default`)

| Variable Name | Value | Figma Scope |
| :--- | :--- | :--- |
| `color/paper/50` | `#FFFFFF` | `FRAME_FILL`, `SHAPE_FILL` |
| `color/paper/100` | `#F6F5F1` | `FRAME_FILL` |
| `color/paper/200` | `#EFECE6` | `FRAME_FILL` |
| `color/paper/300` | `#D8D4CA` | `STROKE_COLOR` |
| `color/paper/500` | `#8A877D` | `STROKE_COLOR` |
| `color/ink/500` | `#636159` | `TEXT_FILL` |
| `color/ink/700` | `#4B4A44` | `TEXT_FILL` |
| `color/ink/950` | `#191916` | `TEXT_FILL`, `FRAME_FILL` |
| `color/slate/950` | `#121311` | `FRAME_FILL` |
| `color/slate/900` | `#1A1B18` | `FRAME_FILL` |
| `color/slate/800` | `#222420` | `FRAME_FILL` |
| `color/slate/700` | `#2E302A` | `STROKE_COLOR` |
| `color/pine/700` | `#14533C` | `FRAME_FILL`, `TEXT_FILL` |
| `color/pine/800` | `#0E3D2C` | `FRAME_FILL` |
| `color/pine/400` | `#34A87B` | `FRAME_FILL`, `TEXT_FILL` |
| `color/emerald/700` | `#0F5C3F` | `TEXT_FILL` |
| `color/emerald/300` | `#6EE0B0` | `TEXT_FILL` |
| `color/amber/700` | `#8A4500` | `TEXT_FILL` |
| `color/amber/300` | `#F6B868` | `TEXT_FILL` |
| `color/crimson/700` | `#B42318` | `TEXT_FILL` |
| `color/crimson/300` | `#F88D86` | `TEXT_FILL` |
| `space/1` .. `space/12` | `4, 8, 12, 16, 20, 24, 32, 40, 48` px | `GAP`, `WIDTH_HEIGHT` |
| `radius/xs`, `sm`, `md`, `lg`, `pill` | `4, 6, 10, 14, 9999` px | `CORNER_RADIUS` |
| `zIndex/header`, `sticky`, `overlay`, `modal`, `toast` | `300, 350, 400, 500, 800` | None (code-only) |

### Collection 2: `Semantic` (Modes: `Light`, `Dark`)

| Semantic Variable | Light Mode | Dark Mode | CSS Variable | Figma Scope |
| :--- | :--- | :--- | :--- | :--- |
| `surface/bg/canvas` | `#F6F5F1` | `#121311` | `--surface-bg-canvas` | `FRAME_FILL` |
| `surface/bg/sheet` | `#FFFFFF` | `#1A1B18` | `--surface-bg-sheet` | `FRAME_FILL` |
| `surface/bg/subtle` | `#EFECE6` | `#222420` | `--surface-bg-subtle` | `FRAME_FILL` |
| `surface/bg/hover` | `#F5F3EE` | `#242621` | `--surface-bg-hover` | `FRAME_FILL` |
| `surface/border/grid` | `#D8D4CA` | `#2E302A` | `--surface-border-grid` | `STROKE_COLOR` |
| `surface/border/control` | `#8A877D` | `#737168` | `--surface-border-control` | `STROKE_COLOR` |
| `surface/text/primary` | `#191916` | `#F2F1EC` | `--surface-text-primary` | `TEXT_FILL` |
| `surface/text/secondary` | `#4B4A44` | `#C4C2B8` | `--surface-text-secondary` | `TEXT_FILL` |
| `surface/text/muted` | `#636159` | `#9C9A90` | `--surface-text-muted` | `TEXT_FILL` |
| `accent/primary/bg` | `#14533C` | `#34A87B` | `--accent-primary-bg` | `FRAME_FILL` |
| `accent/primary/hover` | `#0E3D2C` | `#4BC092` | `--accent-primary-hover` | `FRAME_FILL` |
| `accent/primary/text` | `#FFFFFF` | `#0B1A13` | `--accent-primary-text` | `TEXT_FILL` |
| `feedback/positive/bg` | `rgba(15, 92, 63, 0.09)` | `rgba(110, 224, 176, 0.12)` | `--feedback-positive-bg` | `FRAME_FILL` |
| `feedback/positive/border` | `rgba(15, 92, 63, 0.22)` | `rgba(110, 224, 176, 0.26)` | `--feedback-positive-border` | `STROKE_COLOR` |
| `feedback/positive/text` | `#0F5C3F` | `#6EE0B0` | `--feedback-positive-text` | `TEXT_FILL` |
| `feedback/warning/bg` | `rgba(180, 83, 9, 0.09)` | `rgba(246, 184, 104, 0.12)` | `--feedback-warning-bg` | `FRAME_FILL` |
| `feedback/warning/border` | `rgba(180, 83, 9, 0.24)` | `rgba(246, 184, 104, 0.28)` | `--feedback-warning-border` | `STROKE_COLOR` |
| `feedback/warning/text` | `#8A4500` | `#F6B868` | `--feedback-warning-text` | `TEXT_FILL` |
| `feedback/negative/bg` | `rgba(180, 35, 24, 0.09)` | `rgba(248, 141, 134, 0.12)` | `--feedback-negative-bg` | `FRAME_FILL` |
| `feedback/negative/border` | `rgba(180, 35, 24, 0.22)` | `rgba(248, 141, 134, 0.28)` | `--feedback-negative-border` | `STROKE_COLOR` |
| `feedback/negative/text` | `#B42318` | `#F88D86` | `--feedback-negative-text` | `TEXT_FILL` |
| `feedback/neutral/bg` | `rgba(75, 74, 68, 0.09)` | `rgba(184, 182, 172, 0.12)` | `--feedback-neutral-bg` | `FRAME_FILL` |
| `feedback/neutral/border` | `rgba(75, 74, 68, 0.20)` | `rgba(184, 182, 172, 0.24)` | `--feedback-neutral-border` | `STROKE_COLOR` |
| `feedback/neutral/text` | `#4B4A44` | `#B8B6AC` | `--feedback-neutral-text` | `TEXT_FILL` |

### Collection 3: `Platform` (Modes: `Desktop-Compact`, `Mobile-Touch`)

| Variable | `Desktop-Compact` | `Mobile-Touch` | Figma Scope |
| :--- | :--- | :--- | :--- |
| `control/minHeight` | `34px` | `48px` | `WIDTH_HEIGHT` |
| `input/fontSize` | `13px` | `16px` (prevents iOS zoom) | `FONT_SIZE` |
| `table/headerHeight` | `36px` | N/A | `WIDTH_HEIGHT` |
| `table/rowHeightCompact` | `36px` | N/A | `WIDTH_HEIGHT` |
| `table/rowHeightNormal` | `44px` | N/A | `WIDTH_HEIGHT` |
| `amount/displaySize` | `22px` | `40px` | `FONT_SIZE` |

---

## 3. Typography & Numeric Conventions

- **UI Sans:** `"IBM Plex Sans", system-ui, -apple-system, sans-serif`
- **Financial Numerals / Spreadsheet Cells:** `"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace` paired with `font-variant-numeric: tabular-nums` and `font-feature-settings: "tnum"`.
- **Alignment:** All currency and date columns are right-aligned (`text-align: end`) in Desktop tables and Mobile feed rows so thousands separators line up vertically.
- **Empty Values:** Render `-` for null `Payment Date`, empty `Inflow`/`Outflow` cells, and transfer `Category`.
- **VOID Entries:** Display muted neutral badge (`Void`) and strike through numeric amount (`text-decoration: line-through`) to visually exclude them while preserving audit trail.
- **Accessibility:** Never rely on color alone (WCAG 1.4.1). Every status badge carries explicit text (`Paid`, `Unpaid`, `Void`), and `Inflow` / `Outflow` live in distinct columns on Desktop and carry explicit `+` / `-` sign prefixes on Mobile.

---

## 4. Platform Component Specifications

### 4.1 Desktop Web Companion (Strictly Read-Only)
- **Layout:** Zero sidebar chrome and zero decorative charts. Vertical flow:
  1. Compact top bar: `CashJournal` wordmark, read-only session label, Light/Dark theme toggle, signed-in user email, `Sign out`.
  2. **KPI Summary Strip:** Two clean bands:
     - **Filtered Period Metrics:** `Income (Paid)` (emerald), `Expense (Paid)` (neutral primary ink), `Unpaid Liabilities` (amber), `Entries` count.
     - **Current Derived Wallet Balances (All-Time Paid):** Compact horizontal wallet pills showing real ledger-derived balance per active wallet.
  3. **Filter & Export Toolbar:** Single wrapping row with date basis toggle (`Purchase Date` / `Payment Date`), From/To date inputs, Wallet, Category, Type, Status selects, keyword search, density toggle (`Compact` / `Normal`), conditional `Clear filters` button (visible only when filters are active), and `Export .xlsx` / `Export .csv` controls.
  4. **High-Density Excel-Style Ledger (`<table>`):**
     - Wrapped in keyboard-scrollable `<div tabindex="0" role="region" aria-labelledby="ledger-heading">`.
     - `border-collapse: separate; border-spacing: 0` with sticky `<thead>` (`inset-block-start: 0`).
     - Sortable columns use `<button type="button">` inside `<th scope="col">` with `aria-sort` on the active column only and a visually hidden `role="status"` live region announcing sort changes.
     - Exact 11 columns: `Purchase Date`, `Payment Date`, `Status`, `Type`, `Wallet`, `Category`, `Merchant / Title`, `Notes`, `Inflow`, `Outflow`, `Proof`.
     - **Zero create, edit, or delete buttons anywhere in the Web UI.**
  5. **Proof Lightbox Modal (`<dialog>`):**
     - Native `<dialog>` opened with `showModal()`, `closedby="any"` plus Safari pointer-bounds fallback, `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`.
     - Split-pane layout (`max-width: 960px`): Left pane renders zoomable proof image (`Zoom In`, `Zoom Out`, `Reset`, `Open Original`); Right pane displays read-only immutable audit metadata (Merchant, Amount, Type, Status, Wallet, Category, Purchase Date, Payment Date, Proof Type, Notes, Close button).
- **Mandatory UI States (`antislop` R-27):**
  - First-run empty state: explains that transactions are recorded via the Mobile app or Telegram bot and will appear here automatically.
  - Filtered empty state: explains no rows match active filters with a direct `Clear filters` button.
  - Loading state: explicit "Loading ledger entries..." indicator.
  - Error state: names failure cause with a working `Retry` button.

### 4.2 Mobile App (React Native / Expo Dev Build)
- **Navigation (4 Tabs + Stack Entry Routes):** `Overview`, `Unpaid` (displays amber numeric badge when `> 0`), `Wallets`, and `Settings`, plus stack routes for `Add Expense` (Proof-First + Scan Gemini), `Add Income`, and `Transfer`.
- **Overview First-Impression Screen:**
  - Compact top header with `CashJournal` wordmark and a privacy balance eye toggle (`Rp •••••••`).
  - Hero Derived Liquidity Card (`40px` `IBM Plex Mono` `tabular-nums`, zero-decimal IDR) paired with 2 compact sub-metrics (`Income (Paid)` emerald and tappable `Unpaid Liabilities` amber).
  - 3-button thumb-zone Action Strip: primary Deep Pine `Scan / Expense`, secondary `Income`, and secondary `Transfer`.
  - Horizontal active Wallet cards with live derived balances, followed by a **date-grouped** transaction feed (`Today`, `Yesterday`, calendar date) using neutral ink for ordinary expenses, proof type badges, and tap-to-open **Transaction Detail & Proof Viewer** modal (supports R2 proof inspection and append-only `Void` for both `PAID` and `UNPAID` entries).
- **Proof-First Expense & Hybrid ML Kit + Gemini Scan Flow:**
  - **Step 1 (Capture Viewfinder):** Full-bleed live `expo-camera` viewfinder (with automatic `expo-image-picker` fallback), top 3-segment `Proof Type` switcher (`RECEIPT (Scan)` | `ITEM` | `CONTEXT`), upfront policy caption (`Visual proof is required for every expense`), and safe-area-padded 3-control bottom thumb bar (`Gallery | 72px Deep Pine Shutter | Flash`).
  - **Step 2 (Human-in-the-Loop Draft Review):** Compresses (`<= 1280px`) and strips EXIF immediately; runs offline Google ML Kit OCR only when `RECEIPT`, calling `POST /api/ai/parse-receipt-text` (Gemini 3.1 Flash-Lite) if `>= 15 chars & >= 1 digit`. Displays non-blocking extraction status, an `AI Draft: Verify before saving` provenance pill when auto-filled, and graceful manual fallback on non-receipt, short OCR, or `HTTP 429` (40/day quota).
  - **Entry Form Ergonomics:** Oversized `40px` live dot-grouped IDR input (`Rp 25.000`), inline Wallet picker showing each wallet's **live derived balance**, binary `Paid Now` vs `Unpaid (Pay Later)` toggle with amber guidance, and safe-area-padded sticky `Save Expense` CTA.
- **Unpaid Settlement Tab:** Dedicated `UNPAID` queue with tap-to-inspect proof modal and two explicit `>= 48px` buttons: `Mark as Paid` (opens editable WIB `payment_date` confirmation sheet) and `Void`.
- **Settings Tab:** Live `MM:SS` 5-minute countdown for Telegram 6-digit pairing codes with tap-to-open deep link, plus persisted `System | Light | Dark` theme selector.
- **Touch, Typography & OS Scale Guarantees:** `IBM Plex Sans` + `IBM Plex Mono` (`tabular-nums`), `minHeight: 48` on primary actions (`>= 44px` on chips/icons) rather than rigid clipping heights so OS Dynamic Type scaling stays legible, minimum `16px` text inside inputs, safe-area insets on sticky bars, and explicit `accessibilityLabel` on icon-only controls.

---

## 5. Figma Component Sets & Screen Frames Mapping

When syncing this system into Figma via `figma-use` / `figcraft-use`, construct these publishable `COMPONENT_SET`s (attaching usage guidance to `componentSet.description` only):
- `StatusBadge` (`Status=Paid|Unpaid|Void`, `Theme=Light|Dark`)
- `ProofBadge` (`ProofType=Receipt|Item|Context`, `State=Default|Hover`)
- `KpiMetricCard` (`Emphasis=Neutral|Positive|Warning`)
- `WalletBalancePill` (`State=Active|Archived`)
- `FilterControl` (`Kind=Select|Date|Search|Toggle`, `Active=True|False`)
- `LedgerCell` (`Kind=Text|Numeric|Date|Badge|Proof`, `Density=Compact|Normal`)
- `ProofLightboxModal` (`State=Loading|Loaded|Error`)
- `AmountInput` (`Kind=Expense|Income|Transfer`, `Theme=Light|Dark`)
- `WalletBalanceRow` (`Selected=True|False`, `Theme=Light|Dark`)
- `ProofCaptureViewfinder` (`ProofType=Receipt|Item|Context`, `Mode=Camera|Fallback`)
- `MobileProofSheet` (`State=Loading|Loaded|Error`, `Status=Paid|Unpaid|Void`)

**Canonical Mobile Figma Frames (`390x844`, `Platform=Mobile-Touch`):**
1. `Mobile / Auth (Sign In & Register)`
2. `Mobile / Overview (Hero Liquidity + Quick Actions + Date-Grouped Feed)`
3. `Mobile / Expense Step 1 (Proof Capture Viewfinder)`
4. `Mobile / Expense Step 2 (AI Draft Verification & Save)`
5. `Mobile / Income & Transfer (Inline Live Wallet Balances)`
6. `Mobile / Unpaid Queue & Settle Date Sheet`
7. `Mobile / Transaction Detail & Proof Viewer Modal`
8. `Mobile / Wallets & Settings (Telegram Pairing Countdown)`
