import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErrorHandler } from "@/lib/errors";

/**
 * GET /api/warehouses
 * Returns all warehouses.
 */
export const GET = withErrorHandler(async () => {
  const warehouses = await prisma.warehouse.findMany({
    orderBy: { name: "asc" },
  });

  return NextResponse.json(warehouses);
});
