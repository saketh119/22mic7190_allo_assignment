import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, notFound } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/reservations/:id
 * Fetches a single reservation by ID with product and warehouse details.
 */
export const GET = withErrorHandler(async (_req: Request, ctx: unknown) => {
  const { id } = await (ctx as Ctx).params;

  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: { product: true, warehouse: true },
  });

  if (!reservation) throw notFound(`Reservation ${id} not found`);

  return NextResponse.json(serializeReservation(reservation));
});

// ─────────────────────────────────────────────────────────────────────────────
// Shared serializer — imported by confirm and release sub-routes
// ─────────────────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serializeReservation(r: any) {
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
