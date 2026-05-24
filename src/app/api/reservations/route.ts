import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  withErrorHandler,
  insufficientStock,
  notFound,
} from "@/lib/errors";
import { CreateReservationSchema } from "@/lib/schemas";
import { getIdempotencyRecord, setIdempotencyRecord } from "@/lib/redis";

const EXPIRY_MINUTES = Number(process.env.RESERVATION_EXPIRY_MINUTES ?? 10);

/**
 * POST /api/reservations
 *
 * Creates a new PENDING reservation for a product/warehouse combination.
 *
 * ─── Concurrency Guarantee ──────────────────────────────────────────────────
 * We use a PostgreSQL row-level lock (SELECT ... FOR UPDATE) inside a
 * serializable Prisma transaction. When two requests race for the last unit:
 *
 *   Request A: BEGIN → SELECT stock FOR UPDATE → reads (total=1, reserved=0)
 *   Request B: BEGIN → SELECT stock FOR UPDATE → **BLOCKS** on A's lock
 *   Request A: UPDATE reserved=1 → COMMIT → releases lock
 *   Request B: unblocks → re-reads (total=1, reserved=1) → returns 409
 *
 * This guarantees exactly-once stock decrement under any concurrency level.
 * ────────────────────────────────────────────────────────────────────────────
 *
 * ─── Idempotency (Bonus) ────────────────────────────────────────────────────
 * Supports the `Idempotency-Key` header. If the same key is replayed within
 * 24 hours, the original response is returned without re-running the tx.
 * ────────────────────────────────────────────────────────────────────────────
 */
export const POST = withErrorHandler(async (req: Request) => {
  // ── 1. Idempotency check ─────────────────────────────────────────────────
  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (idempotencyKey) {
    const cached = await getIdempotencyRecord(idempotencyKey);
    if (cached) {
      return NextResponse.json(cached.body, { status: cached.statusCode });
    }
  }

  // ── 2. Validate request body ──────────────────────────────────────────────
  const body = await req.json();
  const input = CreateReservationSchema.parse(body);

  // ── 3. Execute reservation inside a serializable transaction ─────────────
  const reservation = await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      // Lock the stock level row for this product+warehouse.
      // Any concurrent transaction attempting the same lock will block here
      // until this transaction commits or rolls back.
      const stockRows = await tx.$queryRaw<
        Array<{
          id: string;
          total_units: number;
          reserved_units: number;
        }>
      >`
        SELECT id, total_units, reserved_units
        FROM "StockLevel"
        WHERE product_id = ${input.productId}
          AND warehouse_id = ${input.warehouseId}
        FOR UPDATE
      `;

      if (stockRows.length === 0) {
        throw notFound(
          `No stock record found for product ${input.productId} in warehouse ${input.warehouseId}`
        );
      }

      const stock = stockRows[0];
      const available = stock.total_units - stock.reserved_units;

      if (available < input.quantity) {
        throw insufficientStock();
      }

      // Increment reserved_units atomically
      await tx.$executeRaw`
        UPDATE "StockLevel"
        SET reserved_units = reserved_units + ${input.quantity},
            updated_at     = NOW()
        WHERE id = ${stock.id}
      `;

      // Create the reservation record
      const expiresAt = new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000);

      const created = await tx.reservation.create({
        data: {
          productId: input.productId,
          warehouseId: input.warehouseId,
          quantity: input.quantity,
          status: "PENDING",
          expiresAt,
        },
        include: {
          product: true,
          warehouse: true,
        },
      });

      return created;
    },
    {
      // SERIALIZABLE is the strongest isolation level. Combined with FOR UPDATE,
      // this prevents phantom reads and write skew across all edge cases.
      isolationLevel: "Serializable",
      timeout: 10_000,
    }
  );

  const responseBody = serializeReservation(reservation);

  // ── 4. Store idempotency record ───────────────────────────────────────────
  if (idempotencyKey) {
    await setIdempotencyRecord(idempotencyKey, {
      statusCode: 201,
      body: responseBody,
    });
  }

  return NextResponse.json(responseBody, { status: 201 });
});

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeReservation(r: any) {
  return {
    ...r,
    product: {
      ...r.product,
      price: r.product.price.toNumber(),
    },
    expiresAt: r.expiresAt.toISOString(),
    confirmedAt: r.confirmedAt?.toISOString() ?? null,
    releasedAt: r.releasedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/**
 * GET /api/reservations/:id is handled in the [id] route folder.
 * This export satisfies the named export requirement for GET on this path
 * in case the frontend needs to list reservations (not in scope, kept minimal).
 */
export const GET = withErrorHandler(async () => {
  return NextResponse.json({ message: "Use GET /api/reservations/:id" });
});
