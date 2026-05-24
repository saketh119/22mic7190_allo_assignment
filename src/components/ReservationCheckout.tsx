"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Reservation } from "@/lib/schemas";

interface Props {
  reservationId: string;
  initialData: Reservation;
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Awaiting Payment",
  CONFIRMED: "Confirmed",
  RELEASED: "Released",
};

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  CONFIRMED: "bg-green-500/15 text-green-400 border-green-500/20",
  RELEASED: "bg-muted text-muted-foreground border-border/40",
};

export function ReservationCheckout({ reservationId, initialData }: Props) {
  const router = useRouter();
  const [reservation, setReservation] = useState<Reservation>(initialData);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Countdown timer ────────────────────────────────────────────────────────
  useEffect(() => {
    function tick() {
      const remaining = Math.max(
        0,
        Math.floor((new Date(reservation.expiresAt).getTime() - Date.now()) / 1000)
      );
      setTimeLeft(remaining);
    }

    tick(); // immediate first tick
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [reservation.expiresAt]);

  // ── Background poll (every 10s) ────────────────────────────────────────────
  // This keeps the UI fresh if the reservation is updated server-side (e.g. by cron)
  const poll = useCallback(async () => {
    try {
      const res = await fetch(`/api/reservations/${reservationId}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data: Reservation = await res.json();
        setReservation(data);
        if (data.status !== "PENDING") {
          if (pollRef.current) clearInterval(pollRef.current);
        }
      }
    } catch {
      /* ignore network errors on background poll */
    }
  }, [reservationId]);

  useEffect(() => {
    if (reservation.status !== "PENDING") return;
    pollRef.current = setInterval(poll, 10_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [reservation.status, poll]);

  // ── Actions ────────────────────────────────────────────────────────────────
  async function handleConfirm() {
    setConfirming(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/confirm`, {
        method: "POST",
      });
      const data = await res.json();

      if (res.status === 410) {
        toast.error("Reservation expired", {
          description: "This reservation expired before payment was completed. Your stock has been released.",
        });
        setReservation((prev) => ({ ...prev, status: "RELEASED" }));
        return;
      }

      if (!res.ok) {
        toast.error("Could not confirm", { description: data.error });
        return;
      }

      setReservation(data);
      toast.success("Purchase confirmed! 🎉", {
        description: `Your ${reservation.product.name} is on its way.`,
      });
    } catch {
      toast.error("Network error", { description: "Please try again." });
    } finally {
      setConfirming(false);
    }
  }

  async function handleCancel() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/release`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Could not cancel", { description: data.error });
        return;
      }

      setReservation(data);
      toast.info("Reservation cancelled", {
        description: "Your hold has been released. Stock is available again.",
      });

      setTimeout(() => router.push("/"), 2000);
    } catch {
      toast.error("Network error", { description: "Please try again." });
    } finally {
      setCancelling(false);
    }
  }

  // ── Countdown formatting ───────────────────────────────────────────────────
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const countdownStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const isUrgent = timeLeft <= 60 && timeLeft > 0;
  const isExpired = reservation.status === "PENDING" && timeLeft === 0;

  const isPending = reservation.status === "PENDING" && !isExpired;
  const isConfirmed = reservation.status === "CONFIRMED";
  const isReleased = reservation.status === "RELEASED" || isExpired;

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-muted-foreground font-mono mb-1">
            Reservation #{reservationId.slice(-8).toUpperCase()}
          </p>
          <h1 className="text-2xl font-bold text-foreground">
            {isConfirmed ? "Order Confirmed!" : "Complete Your Purchase"}
          </h1>
        </div>
        <Badge className={STATUS_STYLES[reservation.status]}>
          {isExpired ? "Expired" : STATUS_LABELS[reservation.status]}
        </Badge>
      </div>

      {/* Main card */}
      <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">

        {/* Product info */}
        <div className="flex gap-4 p-6 border-b border-border/40">
          {reservation.product.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={reservation.product.imageUrl}
              alt={reservation.product.name}
              className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
            />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground font-mono">{reservation.product.sku}</p>
            <h2 className="font-semibold text-foreground truncate">{reservation.product.name}</h2>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span>Qty: <strong className="text-foreground">{reservation.quantity}</strong></span>
              <span>From: <strong className="text-foreground">{reservation.warehouse.name}</strong></span>
              <span>
                Total:{" "}
                <strong className="text-primary text-base">
                  ₹{(reservation.product.price * reservation.quantity).toLocaleString("en-IN")}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Countdown / Status section */}
        <div className="p-6 space-y-6">
          {isPending && (
            <div className="text-center space-y-3">
              <p className="text-sm text-muted-foreground">Time remaining to complete payment</p>
              <div
                id="countdown-timer"
                className={`text-6xl font-mono font-bold tracking-tight tabular-nums transition-colors ${
                  isUrgent ? "text-red-400 animate-pulse" : "text-foreground"
                }`}
                aria-label={`${minutes} minutes and ${seconds} seconds remaining`}
                aria-live="polite"
              >
                {countdownStr}
              </div>
              {isUrgent && (
                <p className="text-sm text-red-400 font-medium animate-pulse">
                  ⚠️ Less than a minute left — confirm now!
                </p>
              )}
            </div>
          )}

          {isExpired && (
            <div className="text-center py-4 space-y-2">
              <div className="text-5xl">⏰</div>
              <p className="text-lg font-semibold text-muted-foreground">Reservation Expired</p>
              <p className="text-sm text-muted-foreground">
                The 10-minute hold has passed. The stock has been returned to inventory.
              </p>
              <Button
                onClick={() => router.push("/")}
                className="mt-4 shadow-md shadow-primary/20"
              >
                Browse products again
              </Button>
            </div>
          )}

          {isConfirmed && (
            <div className="text-center py-4 space-y-2">
              <div className="text-5xl">🎉</div>
              <p className="text-lg font-semibold text-green-400">Purchase Confirmed</p>
              <p className="text-sm text-muted-foreground">
                Your order has been placed. Confirmed at{" "}
                {reservation.confirmedAt
                  ? new Date(reservation.confirmedAt).toLocaleString()
                  : "—"}
              </p>
              <Button
                onClick={() => router.push("/")}
                variant="outline"
                className="mt-4 border-border/60"
              >
                Continue shopping
              </Button>
            </div>
          )}

          {isReleased && !isExpired && (
            <div className="text-center py-4 space-y-2">
              <div className="text-5xl">↩️</div>
              <p className="text-lg font-semibold text-muted-foreground">Reservation Released</p>
              <p className="text-sm text-muted-foreground">
                Stock has been returned to inventory.
              </p>
              <Button
                onClick={() => router.push("/")}
                className="mt-4 shadow-md shadow-primary/20"
              >
                Browse products again
              </Button>
            </div>
          )}

          {/* Action buttons — only shown while PENDING and not expired */}
          {isPending && (
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                id="confirm-purchase"
                className="flex-1 h-12 text-base shadow-lg shadow-primary/25 transition-transform hover:scale-[1.02] active:scale-[0.98]"
                disabled={confirming || cancelling}
                onClick={handleConfirm}
              >
                {confirming ? (
                  <span className="flex items-center gap-2">
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Confirming…
                  </span>
                ) : (
                  "✓ Confirm Purchase"
                )}
              </Button>
              <Button
                id="cancel-reservation"
                variant="outline"
                className="flex-1 h-12 text-base border-border/60 hover:text-destructive hover:border-destructive/40"
                disabled={confirming || cancelling}
                onClick={handleCancel}
              >
                {cancelling ? "Cancelling…" : "Cancel"}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Reservation details footer */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Reserved at", value: new Date(reservation.createdAt).toLocaleTimeString() },
          { label: "Expires at", value: new Date(reservation.expiresAt).toLocaleTimeString() },
          { label: "Warehouse", value: reservation.warehouse.location },
          { label: "Units held", value: String(reservation.quantity) },
        ].map(({ label, value }) => (
          <div key={label} className="p-3 rounded-xl bg-card border border-border/40 text-center">
            <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
            <p className="text-sm font-medium text-foreground">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
