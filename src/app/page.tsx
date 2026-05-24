import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { ProductGrid } from "@/components/ProductGrid";
import { Decimal } from "@prisma/client/runtime/library";

export const metadata: Metadata = {
  title: "Products",
  description: "Browse our inventory and reserve products for instant checkout.",
};

// Opt out of static generation — this page requires a live DB connection
export const dynamic = "force-dynamic";

async function getProducts() {
  const now = new Date();

  const products = await prisma.product.findMany({
    orderBy: { name: "asc" },
    include: {
      stockLevels: {
        include: { warehouse: true },
      },
    },
  });

  const expiredCounts = await prisma.reservation.groupBy({
    by: ["productId", "warehouseId"],
    where: { status: "PENDING", expiresAt: { lt: now } },
    _sum: { quantity: true },
  });

  const expiredMap = new Map<string, number>();
  for (const row of expiredCounts) {
    expiredMap.set(`${row.productId}|${row.warehouseId}`, row._sum.quantity ?? 0);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (products as any[]).map((product) => ({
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
}

export default async function HomePage() {
  const products = await getProducts();
  const totalProducts = products.length;
  const totalAvailableUnits = products
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .flatMap((p: any) => p.stockLevels)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .reduce((sum: number, sl: any) => sum + sl.availableUnits, 0);

  return (
    <div className="space-y-10">
      {/* Hero section */}
      <section className="text-center space-y-4 pb-4">
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
          <span className="text-gradient">Live Inventory</span>
        </h1>
        <p className="text-muted-foreground text-lg max-w-xl mx-auto">
          Reserve any product for 10 minutes while you complete your purchase.
          Stock is guaranteed — no disappointments at checkout.
        </p>

        <div className="flex items-center justify-center gap-8 pt-2">
          <div className="text-center">
            <p className="text-2xl font-bold text-foreground">{totalProducts}</p>
            <p className="text-xs text-muted-foreground">Products</p>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="text-center">
            <p className="text-2xl font-bold text-foreground">3</p>
            <p className="text-xs text-muted-foreground">Warehouses</p>
          </div>
          <div className="w-px h-8 bg-border" />
          <div className="text-center">
            <p className="text-2xl font-bold text-foreground">{totalAvailableUnits}</p>
            <p className="text-xs text-muted-foreground">Units available</p>
          </div>
        </div>
      </section>

      <ProductGrid initialProducts={products} />
    </div>
  );
}
