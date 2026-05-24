import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

type ExpiredRow = {
  id: string;
  productId: string;
  warehouseId: string;
  quantity: number;
};

/**
 * GET /api/cron/release-expired
 *
 * Finds all PENDING reservations past their expiresAt and releases them,
 * returning the held units to available stock.
 *
 * Called by Vercel Cron every minute (vercel.json).
 * Protected by CRON_SECRET.
 */
export const GET = async (req: Request) => {
  const authHeader = req.headers.get("Authorization");
  const expectedSecret = process.env.CRON_SECRET;

  if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();

  try {
    const expired: ExpiredRow[] = await prisma.reservation.findMany({
      where: {
        status: "PENDING",
        expiresAt: { lt: now },
      },
      select: {
        id: true,
        productId: true,
        warehouseId: true,
        quantity: true,
      },
    });

    if (expired.length === 0) {
      return NextResponse.json({
        message: "No expired reservations to release.",
        released: 0,
        timestamp: now.toISOString(),
      });
    }

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      for (const r of expired) {
        await tx.$executeRaw`
          UPDATE "StockLevel"
          SET reserved_units = GREATEST(0, reserved_units - ${r.quantity}),
              updated_at     = NOW()
          WHERE product_id   = ${r.productId}
            AND warehouse_id = ${r.warehouseId}
        `;
      }

      const ids = expired.map((r: ExpiredRow) => r.id);
      await tx.$executeRaw`
        UPDATE "Reservation"
        SET status      = 'RELEASED',
            released_at = NOW(),
            updated_at  = NOW()
        WHERE id        = ANY(${ids}::text[])
          AND status    = 'PENDING'
      `;
    });

    console.log(`[cron] Released ${expired.length} expired reservations at ${now.toISOString()}`);

    return NextResponse.json({
      message: `Released ${expired.length} expired reservation(s).`,
      released: expired.length,
      ids: expired.map((r: ExpiredRow) => r.id),
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[cron] Failed to release expired reservations:", error);
    return NextResponse.json(
      { error: "Internal server error during expiry cleanup" },
      { status: 500 }
    );
  }
};
