"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ProductWithStock, StockLevel } from "@/lib/schemas";
import { useRouter } from "next/navigation";

interface Props {
  product: ProductWithStock;
  onStockUpdate?: () => void;
}

export function ProductCard({ product, onStockUpdate }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selectedWarehouse, setSelectedWarehouse] = useState<StockLevel | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);

  const totalAvailable = product.stockLevels.reduce(
    (sum, sl) => sum + sl.availableUnits,
    0
  );

  const stockBadgeVariant =
    totalAvailable === 0
      ? "destructive"
      : totalAvailable <= 3
      ? "secondary"
      : "default";

  const stockLabel =
    totalAvailable === 0
      ? "Out of stock"
      : totalAvailable <= 3
      ? `Only ${totalAvailable} left`
      : `${totalAvailable} available`;

  async function handleReserve() {
    if (!selectedWarehouse) return;
    setLoading(true);

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          warehouseId: selectedWarehouse.warehouseId,
          quantity,
        }),
      });

      const data = await res.json();

      if (res.status === 409) {
        toast.error("Not enough stock", {
          description: data.error ?? "Someone else just reserved the last unit. Try another warehouse.",
        });
        return;
      }

      if (!res.ok) {
        toast.error("Reservation failed", { description: data.error });
        return;
      }

      toast.success("Reserved!", {
        description: `${quantity} × ${product.name} held for 10 minutes.`,
      });

      setOpen(false);
      onStockUpdate?.();
      router.push(`/reservations/${data.id}`);
    } catch {
      toast.error("Network error", { description: "Please try again." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <article
        className="group relative flex flex-col rounded-2xl overflow-hidden border border-border/60 bg-card transition-all duration-300 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5"
        aria-label={`Product: ${product.name}`}
      >
        {/* Product Image */}
        <div className="relative h-52 overflow-hidden bg-muted">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
              <svg className="w-16 h-16 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M20 7l-8-4-8 4m16 0-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card/80 via-transparent to-transparent" />

          {/* Stock badge */}
          <div className="absolute top-3 right-3">
            <Badge
              variant={stockBadgeVariant}
              className={
                totalAvailable > 3
                  ? "bg-green-500/15 text-green-400 border-green-500/20"
                  : totalAvailable > 0
                  ? "bg-amber-500/15 text-amber-400 border-amber-500/20"
                  : ""
              }
            >
              {stockLabel}
            </Badge>
          </div>
        </div>

        {/* Product Details */}
        <div className="flex flex-col flex-1 p-5 gap-3">
          <div>
            <p className="text-xs text-muted-foreground font-mono mb-1">{product.sku}</p>
            <h2 className="font-semibold text-base leading-snug text-foreground group-hover:text-primary transition-colors">
              {product.name}
            </h2>
            {product.description && (
              <p className="mt-1.5 text-sm text-muted-foreground line-clamp-2">
                {product.description}
              </p>
            )}
          </div>

          {/* Warehouse stock breakdown */}
          <div className="space-y-1.5">
            {product.stockLevels.map((sl) => (
              <div key={sl.id} className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground truncate max-w-[60%]">
                  {sl.warehouse.name}
                </span>
                <span
                  className={
                    sl.availableUnits === 0
                      ? "stock-empty font-medium"
                      : sl.availableUnits <= 3
                      ? "stock-low font-medium"
                      : "stock-healthy font-medium"
                  }
                >
                  {sl.availableUnits === 0 ? "–" : `${sl.availableUnits} units`}
                </span>
              </div>
            ))}
          </div>

          {/* Price + CTA */}
          <div className="mt-auto pt-3 flex items-center justify-between border-t border-border/50">
            <span className="text-lg font-bold text-foreground">
              ₹{product.price.toLocaleString("en-IN")}
            </span>
            <Button
              id={`reserve-${product.id}`}
              size="sm"
              disabled={totalAvailable === 0}
              onClick={() => {
                setSelectedWarehouse(
                  product.stockLevels.find((sl) => sl.availableUnits > 0) ?? null
                );
                setQuantity(1);
                setOpen(true);
              }}
              className="rounded-xl shadow-md shadow-primary/20 transition-transform hover:scale-105 active:scale-95"
            >
              {totalAvailable === 0 ? "Out of Stock" : "Reserve"}
            </Button>
          </div>
        </div>
      </article>

      {/* Reserve Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md bg-card border-border/60" id={`reserve-modal-${product.id}`}>
          <DialogHeader>
            <DialogTitle className="text-foreground">Reserve Product</DialogTitle>
            <DialogDescription>
              Units are held for 10 minutes while you complete payment.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Product summary */}
            <div className="flex gap-3 p-3 rounded-xl bg-muted/50 border border-border/40">
              {product.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt=""
                  className="w-14 h-14 rounded-lg object-cover"
                />
              )}
              <div>
                <p className="font-medium text-sm text-foreground">{product.name}</p>
                <p className="text-xs text-muted-foreground font-mono">{product.sku}</p>
                <p className="text-sm font-bold text-primary mt-0.5">
                  ₹{product.price.toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {/* Warehouse selector */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Fulfil from warehouse
              </label>
              <div className="space-y-2">
                {product.stockLevels.map((sl) => (
                  <button
                    key={sl.id}
                    id={`warehouse-${sl.warehouseId}`}
                    disabled={sl.availableUnits === 0}
                    onClick={() => {
                      setSelectedWarehouse(sl);
                      setQuantity(1);
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-sm transition-all ${
                      selectedWarehouse?.id === sl.id
                        ? "border-primary bg-accent text-foreground"
                        : sl.availableUnits === 0
                        ? "border-border/30 opacity-40 cursor-not-allowed"
                        : "border-border/50 hover:border-primary/40 hover:bg-accent/50 text-foreground"
                    }`}
                  >
                    <div className="text-left">
                      <p className="font-medium">{sl.warehouse.name}</p>
                      <p className="text-xs text-muted-foreground">{sl.warehouse.location}</p>
                    </div>
                    <span
                      className={
                        sl.availableUnits === 0
                          ? "stock-empty text-xs"
                          : sl.availableUnits <= 3
                          ? "stock-low text-xs font-medium"
                          : "stock-healthy text-xs font-medium"
                      }
                    >
                      {sl.availableUnits === 0 ? "Out of stock" : `${sl.availableUnits} available`}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity selector */}
            {selectedWarehouse && (
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Quantity
                </label>
                <div className="flex items-center gap-3">
                  <button
                    id="qty-decrease"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 rounded-lg border border-border/60 flex items-center justify-center text-foreground hover:bg-accent transition-colors"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-mono font-medium text-foreground">
                    {quantity}
                  </span>
                  <button
                    id="qty-increase"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(Math.min(selectedWarehouse.availableUnits, 10), q + 1)
                      )
                    }
                    className="w-9 h-9 rounded-lg border border-border/60 flex items-center justify-center text-foreground hover:bg-accent transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              className="border-border/60"
            >
              Cancel
            </Button>
            <Button
              id="confirm-reserve"
              disabled={!selectedWarehouse || loading}
              onClick={handleReserve}
              className="shadow-md shadow-primary/20"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Reserving…
                </span>
              ) : (
                "Hold for 10 min"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
