import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  withErrorHandler,
  notFound,
  invalidState,
} from "@/lib/errors";
import { serializeReservation } from "../route";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/reservations/:id/release
 *
 * Releases a PENDING reservation early (payment failed or user cancelled).
 * Returns the hold units back to available stock.
 */
export const POST = withErrorHandler(async (_req: Request, ctx: unknown) => {
  const { id } = await (ctx as Params).params;

  const released = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const rows = await tx.$queryRaw<Array<{
      id: string;
      status: string;
      quantity: number;
      product_id: string;
      warehouse_id: string;
    }>>`
      SELECT id, status, quantity, product_id, warehouse_id
      FROM "Reservation"
      WHERE id = ${id}
      FOR UPDATE
    `;

    if (rows.length === 0) throw notFound(`Reservation ${id} not found`);

    const row = rows[0];

    if (row.status === "RELEASED") {
      throw invalidState("This reservation has already been released.");
    }
    if (row.status === "CONFIRMED") {
      throw invalidState("Cannot release a confirmed reservation — the purchase is complete.");
    }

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

    return tx.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: { product: true, warehouse: true },
    });
  });

  return NextResponse.json(serializeReservation(released));
});
