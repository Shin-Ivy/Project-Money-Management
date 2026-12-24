CREATE TABLE "ai_usage_daily" (
	"user_id" uuid NOT NULL,
	"usage_date" date NOT NULL,
	"scan_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_daily_user_id_usage_date_pk" PRIMARY KEY("user_id","usage_date")
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	CONSTRAINT "categories_user_name_type_unique" UNIQUE("user_id","name","type"),
	CONSTRAINT "chk_category_type" CHECK ("categories"."type" IN ('INCOME', 'EXPENSE'))
);
--> statement-breakpoint
CREATE TABLE "telegram_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"telegram_chat_id" bigint NOT NULL,
	"type" text NOT NULL,
	"wallet_id" uuid NOT NULL,
	"to_wallet_id" uuid,
	"category_id" uuid,
	"amount" bigint,
	"merchant_or_title" text,
	"purchase_date" date NOT NULL,
	"proof_type" text,
	"proof_object_key" text,
	"awaiting_text_reply" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telegram_links" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"telegram_user_id" bigint NOT NULL,
	"telegram_username" text,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_links_telegram_user_id_unique" UNIQUE("telegram_user_id")
);
--> statement-breakpoint
CREATE TABLE "telegram_pairing_codes" (
	"code" char(6) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"wallet_id" uuid NOT NULL,
	"to_wallet_id" uuid,
	"category_id" uuid,
	"amount" bigint NOT NULL,
	"merchant_or_title" text NOT NULL,
	"notes" text,
	"purchase_date" date NOT NULL,
	"payment_date" date,
	"status" text NOT NULL,
	"proof_type" text,
	"proof_object_key" text,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_transaction_type" CHECK ("transactions"."type" IN ('INCOME', 'EXPENSE', 'TRANSFER')),
	CONSTRAINT "chk_transaction_amount" CHECK ("transactions"."amount" > 0),
	CONSTRAINT "chk_transaction_status" CHECK ("transactions"."status" IN ('PAID', 'UNPAID', 'VOID')),
	CONSTRAINT "chk_transaction_proof_type" CHECK ("transactions"."proof_type" IS NULL OR "transactions"."proof_type" IN ('RECEIPT', 'ITEM', 'CONTEXT')),
	CONSTRAINT "chk_transaction_source" CHECK ("transactions"."source" IN ('MOBILE', 'TELEGRAM')),
	CONSTRAINT "chk_expense_proof" CHECK ("transactions"."type" <> 'EXPENSE' OR ("transactions"."proof_type" IS NOT NULL AND "transactions"."proof_object_key" IS NOT NULL)),
	CONSTRAINT "chk_transfer_wallets" CHECK (("transactions"."type" = 'TRANSFER' AND "transactions"."to_wallet_id" IS NOT NULL AND "transactions"."to_wallet_id" <> "transactions"."wallet_id") OR ("transactions"."type" <> 'TRANSFER' AND "transactions"."to_wallet_id" IS NULL)),
	CONSTRAINT "chk_payment_status" CHECK (("transactions"."status" = 'PAID' AND "transactions"."payment_date" IS NOT NULL) OR ("transactions"."status" = 'UNPAID' AND "transactions"."payment_date" IS NULL) OR ("transactions"."status" = 'VOID'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"initial_balance" bigint DEFAULT 0 NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_usage_daily" ADD CONSTRAINT "ai_usage_daily_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_drafts" ADD CONSTRAINT "telegram_drafts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_drafts" ADD CONSTRAINT "telegram_drafts_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_drafts" ADD CONSTRAINT "telegram_drafts_to_wallet_id_wallets_id_fk" FOREIGN KEY ("to_wallet_id") REFERENCES "public"."wallets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_drafts" ADD CONSTRAINT "telegram_drafts_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_pairing_codes" ADD CONSTRAINT "telegram_pairing_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_to_wallet_id_wallets_id_fk" FOREIGN KEY ("to_wallet_id") REFERENCES "public"."wallets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_telegram_drafts_chat_expires" ON "telegram_drafts" USING btree ("telegram_chat_id","expires_at");--> statement-breakpoint
CREATE INDEX "idx_transactions_user_purchase_date" ON "transactions" USING btree ("user_id","purchase_date");--> statement-breakpoint
CREATE INDEX "idx_transactions_user_payment_date" ON "transactions" USING btree ("user_id","payment_date");--> statement-breakpoint
CREATE INDEX "idx_transactions_user_wallet" ON "transactions" USING btree ("user_id","wallet_id");--> statement-breakpoint
CREATE INDEX "idx_transactions_user_status" ON "transactions" USING btree ("user_id","status");