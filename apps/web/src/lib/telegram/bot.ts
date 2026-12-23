import { formatIdr, getTodayWibIsoDate } from '@cash-journal/shared';
import { eq } from 'drizzle-orm';
import { Bot, InlineKeyboard } from 'grammy';
import { getDb } from '@/db';
import { telegramLinks, telegramPairingCodes, transactions } from '@/db/schema';
import { consumeDailyAiScanQuota, parseReceiptImageForUser } from '@/lib/ai-parser';
import { sanitizeProofImageToWebp } from '@/lib/image';
import { getWalletsWithDerivedBalances, listUserCategories } from '@/lib/ledger';
import { buildProofObjectKey, uploadProofBufferToR2 } from '@/lib/r2';
import {
  parseExpenseCaption,
  parseIncomeCommand,
  parseTransferCommand,
} from './caption-parser';
import {
  createTelegramDraft,
  deleteTelegramDraft,
  getActiveTelegramDraft,
  getLatestAwaitingReplyDraft,
  updateTelegramDraft,
} from './drafts';

export interface TelegramBotDependencies {
  token?: string;
  downloadFileBuffer?: (fileId: string, bot: Bot) => Promise<Buffer>;
}

async function defaultDownloadFileBuffer(fileId: string, bot: Bot): Promise<Buffer> {
  const file = await bot.api.getFile(fileId);
  if (!file.file_path) {
    throw new Error('Telegram file path missing');
  }
  const url = `https://api.telegram.org/file/bot${bot.token}/${file.file_path}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download Telegram photo (HTTP ${res.status})`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function findLinkedUserId(telegramUserId: number): Promise<string | null> {
  const db = getDb();
  const rows = await db
    .select({ userId: telegramLinks.userId })
    .from(telegramLinks)
    .where(eq(telegramLinks.telegramUserId, telegramUserId))
    .limit(1);
  return rows[0]?.userId ?? null;
}

function buildExpenseKeyboard(draftId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text('Save Paid', `dp:${draftId}`)
    .text('Save Unpaid', `du:${draftId}`)
    .row()
    .text('Switch Wallet', `dw:${draftId}`)
    .text('Cancel', `dc:${draftId}`);
}

function buildConfirmKeyboard(draftId: string): InlineKeyboard {
  return new InlineKeyboard()
    .text('Confirm', `dp:${draftId}`)
    .text('Cancel', `dc:${draftId}`);
}

function formatDraftCard(params: {
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: number;
  title: string;
  walletName: string;
  toWalletName?: string | null;
  categoryName?: string | null;
  purchaseDate: string;
  proofType?: string | null;
}): string {
  const lines = [
    `Draft ${params.type}`,
    `Title: ${params.title}`,
    `Amount: ${formatIdr(params.amount)}`,
    params.type === 'TRANSFER' && params.toWalletName
      ? `Wallet: ${params.walletName} -> ${params.toWalletName}`
      : `Wallet: ${params.walletName}`,
    `Purchase Date: ${params.purchaseDate}`,
  ];
  if (params.categoryName) lines.push(`Category: ${params.categoryName}`);
  if (params.proofType) lines.push(`Proof: ${params.proofType}`);
  return lines.join('\n');
}

export function createTelegramBot(deps: TelegramBotDependencies = {}): Bot {
  const token = deps.token ?? process.env.TELEGRAM_BOT_TOKEN ?? '000000:placeholder-token';
  const downloadFileBuffer = deps.downloadFileBuffer ?? defaultDownloadFileBuffer;
  const bot = new Bot(token);

  bot.command('start', async (ctx) => {
    const code = ctx.match?.trim();
    const telegramUser = ctx.from;
    if (!telegramUser) return;

    if (!code || !/^\d{6}$/.test(code)) {
      await ctx.reply(
        'Welcome to CashJournal. Open the mobile app to generate a 6-digit pairing code and send /start <code>.',
      );
      return;
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(telegramPairingCodes)
      .where(eq(telegramPairingCodes.code, code))
      .limit(1);

    const pairing = rows[0];
    if (!pairing || pairing.expiresAt.getTime() <= Date.now()) {
      await ctx.reply(
        'Pairing code is invalid or expired. Generate a new 6-digit code in the mobile app.',
      );
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .insert(telegramLinks)
        .values({
          userId: pairing.userId,
          telegramUserId: telegramUser.id,
          telegramUsername: telegramUser.username ?? null,
        })
        .onConflictDoUpdate({
          target: telegramLinks.userId,
          set: {
            telegramUserId: telegramUser.id,
            telegramUsername: telegramUser.username ?? null,
            linkedAt: new Date(),
          },
        });

      await tx.delete(telegramPairingCodes).where(eq(telegramPairingCodes.code, code));
    });

    await ctx.reply(
      'Account linked successfully. Send a photo of a receipt, item, or context to log an expense, or use /income and /transfer.',
    );
  });

  bot.command('income', async (ctx) => {
    const telegramUser = ctx.from;
    if (!telegramUser || !ctx.chat) return;

    const userId = await findLinkedUserId(telegramUser.id);
    if (!userId) {
      await ctx.reply('Your Telegram account is not linked. Send /start <6-digit-code> first.');
      return;
    }

    const wallets = await getWalletsWithDerivedBalances(userId);
    const defaultWallet = wallets[0];
    if (!defaultWallet) {
      await ctx.reply('No active wallet found. Create a wallet in the mobile app first.');
      return;
    }

    const parsed = parseIncomeCommand(ctx.match ?? '', wallets);
    if (!parsed) {
      await ctx.reply('Usage: /income <amount> <title> [wallet]\nExample: /income 5000000 Salary Cash');
      return;
    }

    const wallet = wallets.find((w) => w.id === parsed.walletId) ?? defaultWallet;
    const todayWib = getTodayWibIsoDate();

    const draft = await createTelegramDraft({
      userId,
      telegramChatId: ctx.chat.id,
      type: 'INCOME',
      walletId: wallet.id,
      amount: parsed.amount,
      merchantOrTitle: parsed.title,
      purchaseDate: todayWib,
    });

    await ctx.reply(
      formatDraftCard({
        type: 'INCOME',
        amount: parsed.amount,
        title: parsed.title,
        walletName: wallet.name,
        purchaseDate: todayWib,
      }),
      { reply_markup: buildConfirmKeyboard(draft.id) },
    );
  });

  bot.command('transfer', async (ctx) => {
    const telegramUser = ctx.from;
    if (!telegramUser || !ctx.chat) return;

    const userId = await findLinkedUserId(telegramUser.id);
    if (!userId) {
      await ctx.reply('Your Telegram account is not linked. Send /start <6-digit-code> first.');
      return;
    }

    const wallets = await getWalletsWithDerivedBalances(userId);
    const parsed = parseTransferCommand(ctx.match ?? '', wallets);
    if (!parsed) {
      await ctx.reply(
        'Usage: /transfer <amount> <from_wallet> <to_wallet>\nWallet names must match two distinct active wallets.',
      );
      return;
    }

    const fromWallet = wallets.find((w) => w.id === parsed.fromWalletId)!;
    const toWallet = wallets.find((w) => w.id === parsed.toWalletId)!;
    const todayWib = getTodayWibIsoDate();
    const title = `Transfer ${fromWallet.name} to ${toWallet.name}`;

    const draft = await createTelegramDraft({
      userId,
      telegramChatId: ctx.chat.id,
      type: 'TRANSFER',
      walletId: fromWallet.id,
      toWalletId: toWallet.id,
      amount: parsed.amount,
      merchantOrTitle: title,
      purchaseDate: todayWib,
    });

    await ctx.reply(
      formatDraftCard({
        type: 'TRANSFER',
        amount: parsed.amount,
        title,
        walletName: fromWallet.name,
        toWalletName: toWallet.name,
        purchaseDate: todayWib,
      }),
      { reply_markup: buildConfirmKeyboard(draft.id) },
    );
  });

  bot.on('message:photo', async (ctx) => {
    const telegramUser = ctx.from;
    if (!telegramUser || !ctx.chat) return;

    const userId = await findLinkedUserId(telegramUser.id);
    if (!userId) {
      await ctx.reply('Your Telegram account is not linked. Send /start <6-digit-code> first.');
      return;
    }

    const [wallets, userCategories] = await Promise.all([
      getWalletsWithDerivedBalances(userId),
      listUserCategories(userId),
    ]);
    const defaultWallet = wallets[0];
    if (!defaultWallet) {
      await ctx.reply('No active wallet found. Create a wallet in the mobile app first.');
      return;
    }

    const photos = ctx.message.photo;
    const largestPhoto = photos[photos.length - 1];
    if (!largestPhoto) return;

    const rawBuffer = await downloadFileBuffer(largestPhoto.file_id, bot);
    const sanitized = await sanitizeProofImageToWebp(rawBuffer);
    const proofKey = buildProofObjectKey(userId, 'image/webp');
    await uploadProofBufferToR2({
      key: proofKey,
      body: sanitized.buffer,
      contentType: 'image/webp',
    });

    const todayWib = getTodayWibIsoDate();

    // Cost-Saving Gate 1: deterministic caption shortcut skips LLM completely
    const captionParsed = parseExpenseCaption(ctx.message.caption, wallets);
    if (captionParsed) {
      const targetWallet = wallets.find((w) => w.id === captionParsed.walletId) ?? defaultWallet;
      const draft = await createTelegramDraft({
        userId,
        telegramChatId: ctx.chat.id,
        type: 'EXPENSE',
        walletId: targetWallet.id,
        amount: captionParsed.amount,
        merchantOrTitle: captionParsed.merchantOrTitle,
        purchaseDate: todayWib,
        proofType: 'CONTEXT',
        proofObjectKey: proofKey,
      });

      await ctx.reply(
        formatDraftCard({
          type: 'EXPENSE',
          amount: captionParsed.amount,
          title: captionParsed.merchantOrTitle,
          walletName: targetWallet.name,
          purchaseDate: todayWib,
          proofType: 'CONTEXT',
        }),
        { reply_markup: buildExpenseKeyboard(draft.id) },
      );
      return;
    }

    // Cost-Saving Gate 2: empty/amountless caption -> check AI quota, then Vision LLM
    const quota = await consumeDailyAiScanQuota(userId);
    if (!quota.allowed) {
      await createTelegramDraft({
        userId,
        telegramChatId: ctx.chat.id,
        type: 'EXPENSE',
        walletId: defaultWallet.id,
        purchaseDate: todayWib,
        proofType: 'ITEM',
        proofObjectKey: proofKey,
        awaitingTextReply: true,
      });

      await ctx.reply(
        'Daily AI scan limit reached (40/day). Proof photo saved. Reply with <amount> <title> (for example: 25000 Coffee) to complete this expense.',
      );
      return;
    }

    const visionResult = await parseReceiptImageForUser({
      imageBuffer: sanitized.buffer,
      mimeType: 'image/webp',
      categories: userCategories,
      todayIsoDate: todayWib,
    });

    if (!visionResult.is_receipt || visionResult.amount === null) {
      await createTelegramDraft({
        userId,
        telegramChatId: ctx.chat.id,
        type: 'EXPENSE',
        walletId: defaultWallet.id,
        purchaseDate: todayWib,
        proofType: 'ITEM',
        proofObjectKey: proofKey,
        awaitingTextReply: true,
      });

      await ctx.reply(
        'Proof photo saved (non-receipt). Reply with <amount> <title> (for example: 25000 Coffee) to complete this draft.',
      );
      return;
    }

    const categoryName = visionResult.category_id
      ? (userCategories.find((c) => c.id === visionResult.category_id)?.name ?? null)
      : null;

    const draft = await createTelegramDraft({
      userId,
      telegramChatId: ctx.chat.id,
      type: 'EXPENSE',
      walletId: defaultWallet.id,
      categoryId: visionResult.category_id,
      amount: visionResult.amount,
      merchantOrTitle: visionResult.merchant_or_title,
      purchaseDate: visionResult.purchase_date,
      proofType: 'RECEIPT',
      proofObjectKey: proofKey,
    });

    await ctx.reply(
      formatDraftCard({
        type: 'EXPENSE',
        amount: visionResult.amount,
        title: visionResult.merchant_or_title,
        walletName: defaultWallet.name,
        categoryName,
        purchaseDate: visionResult.purchase_date,
        proofType: 'RECEIPT',
      }),
      { reply_markup: buildExpenseKeyboard(draft.id) },
    );
  });

  bot.on('message:text', async (ctx) => {
    const telegramUser = ctx.from;
    if (!telegramUser || !ctx.chat) return;
    if (ctx.message.text.startsWith('/')) return;

    const userId = await findLinkedUserId(telegramUser.id);
    if (!userId) {
      await ctx.reply('Your Telegram account is not linked. Send /start <6-digit-code> first.');
      return;
    }

    const pendingDraft = await getLatestAwaitingReplyDraft(userId, ctx.chat.id);
    if (pendingDraft) {
      const wallets = await getWalletsWithDerivedBalances(userId);
      const parsedReply = parseExpenseCaption(ctx.message.text, wallets);
      if (!parsedReply) {
        await ctx.reply('Could not detect an amount. Reply with <amount> <title> (example: 25000 Coffee).');
        return;
      }

      const walletId = parsedReply.walletId ?? pendingDraft.walletId;
      const updated = await updateTelegramDraft(pendingDraft.id, userId, {
        walletId,
        amount: parsedReply.amount,
        merchantOrTitle: parsedReply.merchantOrTitle,
        awaitingTextReply: false,
      });

      if (updated) {
        const walletName = wallets.find((w) => w.id === updated.walletId)?.name ?? 'Wallet';
        await ctx.reply(
          formatDraftCard({
            type: 'EXPENSE',
            amount: parsedReply.amount,
            title: parsedReply.merchantOrTitle,
            walletName,
            purchaseDate: updated.purchaseDate,
            proofType: updated.proofType,
          }),
          { reply_markup: buildExpenseKeyboard(updated.id) },
        );
      }
      return;
    }

    // Strict PRD requirement: reject text-only expense messages with photo guidance
    await ctx.reply(
      'Expenses require visual proof. Send a photo of the receipt, item, or current context (optionally with a caption like "coffee 25000"), or use /income or /transfer.',
    );
  });

  bot.on('callback_query:data', async (ctx) => {
    const telegramUser = ctx.from;
    const rawData = ctx.callbackQuery.data;
    if (!telegramUser) return;

    const userId = await findLinkedUserId(telegramUser.id);
    if (!userId) {
      await ctx.answerCallbackQuery({ text: 'Account not linked.' });
      return;
    }

    const colonIdx = rawData.indexOf(':');
    if (colonIdx === -1) {
      await ctx.answerCallbackQuery({ text: 'Invalid action.' });
      return;
    }
    const action = rawData.slice(0, colonIdx);
    const draftId = rawData.slice(colonIdx + 1);

    const draft = await getActiveTelegramDraft(draftId, userId);
    if (!draft) {
      await ctx.answerCallbackQuery({ text: 'Draft expired or already processed.' });
      return;
    }

    if (action === 'dc') {
      await deleteTelegramDraft(draft.id, userId);
      await ctx.answerCallbackQuery({ text: 'Cancelled.' });
      await ctx.editMessageText('Draft cancelled.');
      return;
    }

    if (action === 'dw') {
      const wallets = await getWalletsWithDerivedBalances(userId);
      if (wallets.length < 2) {
        await ctx.answerCallbackQuery({ text: 'Only one active wallet available.' });
        return;
      }
      const currentIdx = wallets.findIndex((w) => w.id === draft.walletId);
      const nextWallet = wallets[(currentIdx + 1) % wallets.length]!;
      await updateTelegramDraft(draft.id, userId, { walletId: nextWallet.id });

      const userCategories = await listUserCategories(userId);
      const categoryName = draft.categoryId
        ? (userCategories.find((c) => c.id === draft.categoryId)?.name ?? null)
        : null;

      await ctx.answerCallbackQuery({ text: `Switched wallet to ${nextWallet.name}` });
      await ctx.editMessageText(
        formatDraftCard({
          type: draft.type,
          amount: draft.amount ?? 0,
          title: draft.merchantOrTitle ?? 'Expense',
          walletName: nextWallet.name,
          categoryName,
          purchaseDate: draft.purchaseDate,
          proofType: draft.proofType,
        }),
        { reply_markup: buildExpenseKeyboard(draft.id) },
      );
      return;
    }

    if (action === 'dp' || action === 'du') {
      if (!draft.amount || !draft.merchantOrTitle) {
        await ctx.answerCallbackQuery({ text: 'Draft is incomplete.' });
        return;
      }

      const status = action === 'du' && draft.type === 'EXPENSE' ? 'UNPAID' : 'PAID';
      const paymentDate = status === 'PAID' ? draft.purchaseDate : null;

      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.insert(transactions).values({
          userId,
          type: draft.type,
          walletId: draft.walletId,
          toWalletId: draft.toWalletId,
          categoryId: draft.categoryId,
          amount: draft.amount!,
          merchantOrTitle: draft.merchantOrTitle!,
          purchaseDate: draft.purchaseDate,
          paymentDate,
          status,
          proofType: draft.proofType,
          proofObjectKey: draft.proofObjectKey,
          source: 'TELEGRAM',
        });
      });

      await deleteTelegramDraft(draft.id, userId);
      await ctx.answerCallbackQuery({ text: `Saved as ${status}.` });
      await ctx.editMessageText(
        `Saved (${status}): ${draft.merchantOrTitle} - ${formatIdr(draft.amount)}`,
      );
      return;
    }

    await ctx.answerCallbackQuery({ text: 'Unsupported action.' });
  });

  return bot;
}
