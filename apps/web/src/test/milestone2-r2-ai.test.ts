import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { GET as categoriesGetHandler } from '@/app/api/categories/route';
import { POST as presignHandler } from '@/app/api/uploads/presign/route';
import { GET as viewHandler } from '@/app/api/uploads/view/route';
import { POST as parseReceiptHandler } from '@/app/api/ai/parse-receipt-text/route';
import { sanitizeProofImageToWebp } from '@/lib/image';
import { setLlmAdapterOverride } from '@/lib/ai-parser';
import { setR2AdapterOverride } from '@/lib/r2';
import { setupTestDb, type TestDbHandle } from './test-db';

function jsonRequest(url: string, method: string, body?: unknown, token?: string): Request {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Milestone 2: Cloudflare R2 Storage & Hybrid AI Parser', () => {
  let handle: TestDbHandle;
  let userAToken: string;
  let userAId: string;
  let userBToken: string;
  let foodCategoryId: string;

  beforeEach(async () => {
    handle = await setupTestDb();

    setR2AdapterOverride({
      async createPresignedPutUrl({ key }) {
        return `https://r2.test.local/put/${key}?sig=mock`;
      },
      async createPresignedGetUrl(key) {
        return `https://r2.test.local/get/${key}?sig=mock`;
      },
      async uploadBuffer() {
        return;
      },
    });

    const regA = (await (
      await registerHandler(
        jsonRequest('http://localhost/api/auth/register', 'POST', {
          email: 'usera@example.com',
          password: 'password1234',
        }),
      )
    ).json()) as { user: { id: string }; token: string };
    userAToken = regA.token;
    userAId = regA.user.id;

    const regB = (await (
      await registerHandler(
        jsonRequest('http://localhost/api/auth/register', 'POST', {
          email: 'userb@example.com',
          password: 'password1234',
        }),
      )
    ).json()) as { user: { id: string }; token: string };
    userBToken = regB.token;

    const cats = (await (
      await categoriesGetHandler(
        jsonRequest('http://localhost/api/categories', 'GET', undefined, userAToken),
      )
    ).json()) as { categories: Array<{ id: string; name: string; type: string }> };
    foodCategoryId = cats.categories.find((c) => c.name === 'Food & Drink')!.id;

    setLlmAdapterOverride({
      async parseReceiptText({ rawText, categories }) {
        const totalMatch = /TOTAL\s+RP\.?\s*([\d.,]+)/i.exec(rawText);
        const amount = totalMatch ? Number(totalMatch[1]!.replace(/[^\d]/g, '')) : 25000;
        const food = categories.find((c) => c.name === 'Food & Drink') ?? null;
        return {
          purchase_date: '2026-12-23',
          merchant_or_title: rawText.includes('INDOMARET') ? 'Indomaret' : 'Receipt Store',
          amount,
          category_id: food?.id ?? null,
        };
      },
      async parseReceiptImage() {
        return {
          is_receipt: true,
          purchase_date: '2026-12-23',
          merchant_or_title: 'Indomaret',
          amount: 47500,
          category_id: foodCategoryId,
        };
      },
    });
  });

  afterEach(async () => {
    setR2AdapterOverride(null);
    setLlmAdapterOverride(null);
    await handle.close();
  });

  it('1. Strips EXIF metadata and compresses oversized JPEG into < 300 KB WebP', async () => {
    // Generate a 2600x2000 JPEG with embedded EXIF metadata
    const jpegWithExif = await sharp({
      create: {
        width: 2600,
        height: 2000,
        channels: 3,
        background: { r: 240, g: 235, b: 225 },
      },
    })
      .withExif({
        IFD0: { Make: 'TestCamera', Model: 'GPS-Cam-1' },
      })
      .jpeg({ quality: 100 })
      .toBuffer();

    const inputMeta = await sharp(jpegWithExif).metadata();
    expect(inputMeta.exif).toBeDefined();

    const sanitized = await sanitizeProofImageToWebp(jpegWithExif);
    const outMeta = await sharp(sanitized.buffer).metadata();

    expect(outMeta.format).toBe('webp');
    expect(outMeta.width).toBeLessThanOrEqual(1280);
    expect(outMeta.exif).toBeUndefined();
    expect(sanitized.bytes).toBeLessThan(300 * 1024);
  });

  it('2. Rejects cross-user proof_object_key access with HTTP 403 and allows owner', async () => {
    const presignRes = await presignHandler(
      jsonRequest(
        'http://localhost/api/uploads/presign',
        'POST',
        { mime_type: 'image/webp', file_size: 120_000 },
        userAToken,
      ),
    );
    expect(presignRes.status).toBe(200);
    const { proof_object_key } = (await presignRes.json()) as { proof_object_key: string };
    expect(proof_object_key.startsWith(`proofs/${userAId}/`)).toBe(true);

    // User B tries to view User A's proof -> HTTP 403
    const forbiddenRes = await viewHandler(
      jsonRequest(
        `http://localhost/api/uploads/view?key=${encodeURIComponent(proof_object_key)}`,
        'GET',
        undefined,
        userBToken,
      ),
    );
    expect(forbiddenRes.status).toBe(403);

    // Forged key outside prefix -> HTTP 403
    const forgedRes = await viewHandler(
      jsonRequest(
        `http://localhost/api/uploads/view?key=${encodeURIComponent(`proofs/${randomUUID()}/${randomUUID()}.webp`)}`,
        'GET',
        undefined,
        userAToken,
      ),
    );
    expect(forgedRes.status).toBe(403);

    // Owner succeeds -> HTTP 200
    const okRes = await viewHandler(
      jsonRequest(
        `http://localhost/api/uploads/view?key=${encodeURIComponent(proof_object_key)}`,
        'GET',
        undefined,
        userAToken,
      ),
    );
    expect(okRes.status).toBe(200);
    const okData = (await okRes.json()) as { view_url: string };
    expect(okData.view_url).toContain(proof_object_key);
  });

  it('3. Parses Indonesian thermal receipt text into Zod-checked summary JSON in < 2s', async () => {
    const sampleThermalReceipt = [
      'PT INDOMARCO PRISMATAMA',
      'INDOMARET SUDIRMAN 12',
      '23-12-2026 14:22',
      'KOPI SUSU 22.500',
      'ROTI TAWAR 25.000',
      'TOTAL RP 47.500',
      'TUNAI 50.000',
    ].join('\n');

    const startedAt = Date.now();
    const res = await parseReceiptHandler(
      jsonRequest(
        'http://localhost/api/ai/parse-receipt-text',
        'POST',
        { raw_text: sampleThermalReceipt },
        userAToken,
      ),
    );
    const elapsedMs = Date.now() - startedAt;

    expect(res.status).toBe(200);
    expect(elapsedMs).toBeLessThan(2000);
    const data = (await res.json()) as {
      draft: {
        purchase_date: string;
        merchant_or_title: string;
        amount: number;
        category_id: string | null;
      };
      quota: { used: number; limit: number };
    };

    expect(data.draft.purchase_date).toBe('2026-12-23');
    expect(data.draft.merchant_or_title).toBe('Indomaret');
    expect(data.draft.amount).toBe(47500);
    expect(data.draft.category_id).toBe(foodCategoryId);
    expect(data.quota.used).toBe(1);
  });

  it('4. Enforces 40 AI scans/user/day limit and returns HTTP 429 on request #41', async () => {
    const receiptText = 'WARUNG KOPI NUSANTARA\nTOTAL RP 25.000\n23-12-2026';

    for (let i = 1; i <= 40; i++) {
      const res = await parseReceiptHandler(
        jsonRequest(
          'http://localhost/api/ai/parse-receipt-text',
          'POST',
          { raw_text: receiptText },
          userAToken,
        ),
      );
      expect(res.status).toBe(200);
    }

    const res41 = await parseReceiptHandler(
      jsonRequest(
        'http://localhost/api/ai/parse-receipt-text',
        'POST',
        { raw_text: receiptText },
        userAToken,
      ),
    );
    expect(res41.status).toBe(429);
    const body41 = (await res41.json()) as { details?: { fallback?: string } };
    expect(body41.details?.fallback).toBe('MANUAL_ENTRY');
  });
});
