"use client";

import { useState } from "react";
import { LoaderCircle, Plus, ShoppingBag, Trash2 } from "lucide-react";
import {
  formatCatalogPrice,
  purchasePlatformSchema,
  type MediaItem,
  type MediaPurchase,
  type MediaUpdate,
  type PurchasePlatform,
} from "@/lib/media";
import { PURCHASE_PLATFORMS, getPurchasePlatformLabel } from "@/lib/purchases";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function PurchaseManager({
  item,
  onUpdate,
}: {
  item: MediaItem;
  onUpdate: (update: MediaUpdate) => Promise<void>;
}) {
  const [platform, setPlatform] = useState<PurchasePlatform>("steam");
  const [priceInr, setPriceInr] = useState("");
  const [purchasedDate, setPurchasedDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function savePurchases(purchases: MediaPurchase[]) {
    setSaving(true);
    setError(null);
    try {
      await onUpdate({ purchases });
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update purchase history.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addPurchase() {
    const parsedPrice = priceInr.trim() ? Number(priceInr) : null;

    if (
      parsedPrice !== null &&
      (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100_000_000)
    ) {
      setError("Enter a valid purchase price in rupees.");
      return;
    }

    if (item.purchases.length >= 20) {
      setError("This title already has the maximum of 20 purchase records.");
      return;
    }

    const purchase: MediaPurchase = {
      id: crypto.randomUUID(),
      platform,
      priceInr: parsedPrice,
      purchasedAt: purchasedDate
        ? new Date(`${purchasedDate}T00:00:00.000Z`).toISOString()
        : null,
    };

    if (await savePurchases([...item.purchases, purchase])) {
      setPriceInr("");
      setPurchasedDate("");
    }
  }

  async function removePurchase(id: string) {
    await savePurchases(item.purchases.filter((purchase) => purchase.id !== id));
  }

  return (
    <section className="detail-section purchase-manager">
      <div className="purchase-heading">
        <h3><ShoppingBag size={14} /> Purchase history</h3>
        <span>{item.purchases.length} {item.purchases.length === 1 ? "copy" : "copies"}</span>
      </div>
      <p className="purchase-description">
        Record where you own this game. Ownership is separate from your play status.
      </p>

      {item.purchases.length > 0 ? (
        <div className="purchase-list">
          {item.purchases.map((purchase) => (
            <article className="purchase-row" key={purchase.id}>
              <span className="purchase-store-icon"><ShoppingBag size={14} /></span>
              <div className="purchase-row-copy">
                <strong>{getPurchasePlatformLabel(purchase.platform)}</strong>
                <span>
                  {purchase.purchasedAt
                    ? `Purchased ${new Date(purchase.purchasedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
                    : "Purchase date not recorded"}
                </span>
              </div>
              {purchase.priceInr !== null && (
                <strong className="purchase-price">
                  {formatCatalogPrice("INR", Math.round(purchase.priceInr * 100))}
                </strong>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="purchase-remove"
                onClick={() => void removePurchase(purchase.id)}
                disabled={saving}
                aria-label={`Remove ${getPurchasePlatformLabel(purchase.platform)} purchase record`}
              >
                <Trash2 size={14} />
              </Button>
            </article>
          ))}
        </div>
      ) : (
        <p className="purchase-empty">No purchased copies recorded yet.</p>
      )}

      <div className="purchase-form">
        <label>
          <span>Storefront</span>
          <Select
            value={platform}
            onValueChange={(value) => {
              const parsed = purchasePlatformSchema.safeParse(value);
              if (parsed.success) setPlatform(parsed.data);
            }}
          >
            <SelectTrigger aria-label="Purchase storefront" disabled={saving}>
              <SelectValue>{getPurchasePlatformLabel(platform)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PURCHASE_PLATFORMS.map((entry) => (
                <SelectItem key={entry.value} value={entry.value}>{entry.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label>
          <span>Price paid <em>optional · INR</em></span>
          <Input
            type="number"
            value={priceInr}
            onChange={(event) => setPriceInr(event.target.value)}
            disabled={saving}
            min="0"
            max="100000000"
            step="0.01"
            placeholder="₹"
          />
        </label>
        <label>
          <span>Purchase date <em>optional</em></span>
          <Input
            type="date"
            value={purchasedDate}
            onChange={(event) => setPurchasedDate(event.target.value)}
            disabled={saving}
          />
        </label>
        <Button
          type="button"
          className="purchase-add"
          onClick={() => void addPurchase()}
          disabled={saving || item.purchases.length >= 20}
        >
          {saving ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />}
          Record purchase
        </Button>
      </div>
      {error && <p className="card-error" role="alert">{error}</p>}
    </section>
  );
}
