'use client';

import {
  formatCalendarDate,
  formatIdr,
  type TransactionItem,
} from '@cash-journal/shared';
import { useEffect, useRef, useState } from 'react';

interface ProofLightboxDialogProps {
  transaction: TransactionItem | null;
  onClose: () => void;
}

export function ProofLightboxDialog({ transaction, onClose }: ProofLightboxDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  // Open/close native <dialog> via showModal() + Safari light-dismiss fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (transaction) {
      setZoom(1);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [transaction]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Fallback for browsers without native closedby="any" support (e.g. Safari)
    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  useEffect(() => {
    if (!transaction?.proof_object_key) {
      setImageUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setImageUrl(null);

    fetch(`/api/uploads/view?key=${encodeURIComponent(transaction.proof_object_key)}`)
      .then(async (res) => {
        const data = (await res.json()) as { view_url?: string; error?: string };
        if (!res.ok || !data.view_url) {
          throw new Error(data.error ?? 'Could not load presigned proof image.');
        }
        if (!cancelled) {
          setImageUrl(data.view_url);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load proof image.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [transaction]);

  return (
    <dialog
      ref={dialogRef}
      className="proof-dialog"
      aria-labelledby="proof-dialog-title"
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      {transaction ? (
        <div className="dialog-split">
          <div className="dialog-media-pane">
            <div className="dialog-media-controls">
              <span className="kpi-label">
                Proof: {transaction.proof_type ?? 'ATTACHMENT'}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                >
                  Zoom Out
                </button>
                <button type="button" className="btn" onClick={() => setZoom(1)}>
                  Reset ({Math.round(zoom * 100)}%)
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                >
                  Zoom In
                </button>
                {imageUrl ? (
                  <a
                    href={imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                    style={{ textDecoration: 'none' }}
                  >
                    Open Original
                  </a>
                ) : null}
              </div>
            </div>

            <div className="dialog-image-stage">
              {loading ? (
                <p className="state-description">Loading proof image via temporary signed link...</p>
              ) : error ? (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              ) : imageUrl ? (
                <img
                  src={imageUrl}
                  alt={`Visual proof (${transaction.proof_type ?? 'attachment'}) for ${transaction.merchant_or_title}`}
                  className="dialog-image"
                  style={{ transform: `scale(${zoom})` }}
                />
              ) : null}
            </div>
          </div>

          <div className="dialog-meta-pane">
            <div className="dialog-meta-header">
              <div>
                <h1 id="proof-dialog-title" className="dialog-title">
                  {transaction.merchant_or_title}
                </h1>
                <p className="kpi-sub">Read-only proof audit record</p>
              </div>
              <form method="dialog">
                <button type="submit" className="btn" autoFocus>
                  Close
                </button>
              </form>
            </div>

            <dl className="meta-list">
              <div className="meta-row">
                <dt>Amount</dt>
                <dd className="tabular-num">{formatIdr(transaction.amount)}</dd>
              </div>
              <div className="meta-row">
                <dt>Status</dt>
                <dd>{transaction.status}</dd>
              </div>
              <div className="meta-row">
                <dt>Type</dt>
                <dd>{transaction.type}</dd>
              </div>
              <div className="meta-row">
                <dt>Wallet</dt>
                <dd>
                  {transaction.type === 'TRANSFER' && transaction.to_wallet_name
                    ? `${transaction.wallet_name} -> ${transaction.to_wallet_name}`
                    : transaction.wallet_name}
                </dd>
              </div>
              <div className="meta-row">
                <dt>Category</dt>
                <dd>{transaction.category_name ?? '-'}</dd>
              </div>
              <div className="meta-row">
                <dt>Purchase Date</dt>
                <dd className="tabular-num">{formatCalendarDate(transaction.purchase_date)}</dd>
              </div>
              <div className="meta-row">
                <dt>Payment Date</dt>
                <dd className="tabular-num">{formatCalendarDate(transaction.payment_date)}</dd>
              </div>
              <div className="meta-row">
                <dt>Source</dt>
                <dd>{transaction.source}</dd>
              </div>
              <div className="meta-row">
                <dt>Notes</dt>
                <dd>{transaction.notes ?? '-'}</dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
