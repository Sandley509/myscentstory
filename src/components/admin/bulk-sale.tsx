'use client';

import { Badge, Banner, Button, Card, Field, TextInput } from '@/components/admin/ui';
import { applyBulkSale, endBulkSale, type BulkSale } from '@/lib/admin/actions/sale';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

/**
 * Store-wide sale pricing. Every active product drops by the same percentage,
 * with the old price struck through on the storefront.
 *
 * Safe to experiment with: the original prices are kept and "End the sale"
 * restores them exactly, including any product that was already discounted.
 */
export function BulkSalePanel({ sale }: { sale: BulkSale }) {
  const router = useRouter();
  const [percent, setPercent] = useState(sale ? String(sale.percent) : '20');
  const [label, setLabel] = useState(sale?.label ?? 'Christmas sale');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone(await fn());
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      const n = Number(percent);
      const r = await applyBulkSale(n, label);
      return `${n}% off is live on ${r.products} product${r.products === 1 ? '' : 's'}.`;
    });

  const stop = () =>
    run(async () => {
      const r = await endBulkSale();
      return `Sale ended. ${r.variants} price${r.variants === 1 ? '' : 's'} put back as they were.`;
    });

  return (
    <Card title="Store-wide sale">
      <div className="flex flex-col gap-4">
        {error && <Banner tone="critical">{error}</Banner>}
        {done && <Banner tone="success">{done}</Banner>}

        {sale ? (
          <>
            <p className="text-admin-subdued">
              <Badge tone="success">{sale.percent}% off</Badge>{' '}
              {sale.label ? `“${sale.label}” is ` : ''}running since{' '}
              {new Date(sale.startedAt).toLocaleDateString('en-CA', { day: 'numeric', month: 'long' })}. Every active
              product shows its old price struck through.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Change to" htmlFor="sale-pct">
                <TextInput
                  id="sale-pct"
                  inputMode="numeric"
                  className="w-24"
                  value={percent}
                  onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ''))}
                />
              </Field>
              <Button onClick={start} disabled={busy}>
                {busy ? 'Working…' : 'Update the discount'}
              </Button>
              <Button onClick={stop} disabled={busy} variant="critical">
                End the sale
              </Button>
            </div>
            <p className="text-[13px] text-admin-subdued">
              Changing the percentage re-prices from the original, so it never compounds. Ending the sale restores
              every price exactly.
            </p>
          </>
        ) : (
          <>
            <p className="text-admin-subdued">
              Take a percentage off every active product at once. The old price shows struck through, which is what
              makes a sale work. Originals are saved, so you can put everything back with one click.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Discount" htmlFor="sale-pct">
                <div className="flex items-center gap-2">
                  <TextInput
                    id="sale-pct"
                    inputMode="numeric"
                    className="w-24"
                    value={percent}
                    onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ''))}
                  />
                  <span className="text-admin-subdued">%</span>
                </div>
              </Field>
              <Field label="Name it (for your own reference)" htmlFor="sale-label">
                <TextInput id="sale-label" value={label} onChange={(e) => setLabel(e.target.value)} />
              </Field>
              <Button onClick={start} disabled={busy} variant="primary">
                {busy ? 'Applying…' : 'Start the sale'}
              </Button>
            </div>
            <p className="text-[13px] text-admin-subdued">
              Draft and archived products are left alone. A product already marked down is discounted from the price
              it was actually selling at, not its original ticket price.
            </p>
          </>
        )}
      </div>
    </Card>
  );
}
