import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/errors";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * GET /api/products
 *
 * Returns all products with their stock levels per warehouse.
 * The `availableUnits` field is computed as `totalUnits - reservedUnits`,
 * with lazy cleanup of expired-but-not-yet-released reservations.
 */
export const GET = withErrorHandler(async () => {
  const now = new Date();

  const products = await prisma.product.findMany({
    orderBy: { name: "asc" },
    include: {
      stockLevels: {
        include: { warehouse: true },
      },
    },
  });

  // Lazy expiry: compute how much of reservedUnits is from expired PENDING holds
  const expiredReservedCounts = await prisma.reservation.groupBy({
    by: ["productId", "warehouseId"],
    where: {
      status: "PENDING",
      expiresAt: { lt: now },
    },
    _sum: { quantity: true },
  });

  const expiredMap = new Map<string, number>();
  for (const row of expiredReservedCounts) {
    expiredMap.set(`${row.productId}|${row.warehouseId}`, row._sum.quantity ?? 0);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const serialized = (products as any[]).map((product) => ({
    ...product,
    price: (product.price as Decimal).toNumber(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    stockLevels: product.stockLevels.map((sl: any) => {
      const expiredQty = expiredMap.get(`${sl.productId}|${sl.warehouseId}`) ?? 0;
      const effectiveReserved = Math.max(0, sl.reservedUnits - expiredQty);
      return {
        ...sl,
        reservedUnits: effectiveReserved,
        availableUnits: Math.max(0, sl.totalUnits - effectiveReserved),
      };
    }),
  }));

  return NextResponse.json(serialized);
});
