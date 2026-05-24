import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  withErrorHandler,
  notFound,
  reservationExpired,
  invalidState,
} from "@/lib/errors";
import { serializeReservation } from "../route";
import { getIdempotencyRecord, setIdempotencyRecord } from "@/lib/redis";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/reservations/:id/confirm
 *
 * Confirms a PENDING reservation (payment succeeded).
 * - Returns 410 if the reservation has expired.
 * - Returns 422 if the reservation is already CONFIRMED or RELEASED.
 *
 * Stock conversion on confirm:
 *   reservedUnits -= quantity   (release the hold)
 *   totalUnits    -= quantity   (permanently deduct from inventory)
 */
export const POST = withErrorHandler(async (req: Request, ctx: unknown) => {
  const { id } = await (ctx as Params).params;

  // ── 1. Idempotency check ──────────────────────────────────────────────────
  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    const cached = await getIdempotencyRecord(idempotencyKey);
    if (cached) {
      return NextResponse.json(cached.body, { status: cached.statusCode });
    }
  }

  // ── 2. Execute confirm inside a transaction ───────────────────────────────
  const confirmed = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Lock the reservation row to prevent concurrent confirms/releases
    const rows = await tx.$queryRaw<Array<{
      id: string;
      status: string;
      expires_at: Date;
      quantity: number;
      product_id: string;
      warehouse_id: string;
    }>>`
      SELECT id, status, expires_at, quantity, product_id, warehouse_id
      FROM "Reservation"
      WHERE id = ${id}
      FOR UPDATE
    `;

    if (rows.length === 0) throw notFound(`Reservation ${id} not found`);

    const row = rows[0];

    if (row.status === "CONFIRMED") {
      throw invalidState("This reservation has already been confirmed.");
    }
    if (row.status === "RELEASED") {
      throw invalidState("This reservation has already been released and cannot be confirmed.");
    }

    // Check expiry
    if (new Date() > row.expires_at) {
      // Release the held stock as a side effect before throwing 410
      await tx.$executeRaw`
        UPDATE "StockLevel"
        SET reserved_units = GREATEST(0, reserved_units - ${row.quantity}),
            updated_at     = NOW()
        WHERE product_id   = ${row.product_id}
          AND warehouse_id = ${row.warehouse_id}
      `;
      await tx.$executeRaw`
        UPDATE "Reservation"
        SET status      = 'RELEASED',
            released_at = NOW(),
            updated_at  = NOW()
        WHERE id = ${row.id}
      `;
      throw reservationExpired();
    }

    // Confirm: convert the reservation hold into a permanent deduction.
    await tx.$executeRaw`
      UPDATE "StockLevel"
      SET reserved_units = GREATEST(0, reserved_units - ${row.quantity}),
          total_units    = GREATEST(0, total_units    - ${row.quantity}),
          updated_at     = NOW()
      WHERE product_id   = ${row.product_id}
        AND warehouse_id = ${row.warehouse_id}
    `;

    await tx.$executeRaw`
      UPDATE "Reservation"
      SET status       = 'CONFIRMED',
          confirmed_at = NOW(),
          updated_at   = NOW()
      WHERE id = ${row.id}
    `;

    return tx.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: { product: true, warehouse: true },
    });
  });

  const responseBody = serializeReservation(confirmed);

  // ── 3. Store idempotency record ───────────────────────────────────────────
  if (idempotencyKey) {
    await setIdempotencyRecord(idempotencyKey, { statusCode: 200, body: responseBody });
  }

  return NextResponse.json(responseBody);
});
