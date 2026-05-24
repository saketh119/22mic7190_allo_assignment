/**
 * Prisma seed script — populates the database with realistic sample data.
 *
 * Run with:  npx prisma db seed
 * (configured in package.json under "prisma.seed")
 */

import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // ──────────────────────────────────────────────────────────────
  // Warehouses
  // ──────────────────────────────────────────────────────────────
  const [wh_mumbai, wh_delhi, wh_bangalore] = await Promise.all([
    prisma.warehouse.upsert({
      where: { id: "wh_mumbai" },
      update: {},
      create: {
        id: "wh_mumbai",
        name: "Mumbai Central",
        location: "Mumbai, Maharashtra",
      },
    }),
    prisma.warehouse.upsert({
      where: { id: "wh_delhi" },
      update: {},
      create: {
        id: "wh_delhi",
        name: "Delhi NCR Hub",
        location: "Gurugram, Haryana",
      },
    }),
    prisma.warehouse.upsert({
      where: { id: "wh_bangalore" },
      update: {},
      create: {
        id: "wh_bangalore",
        name: "Bangalore South",
        location: "Bangalore, Karnataka",
      },
    }),
  ]);

  console.log(`✅ Warehouses: ${wh_mumbai.name}, ${wh_delhi.name}, ${wh_bangalore.name}`);

  // ──────────────────────────────────────────────────────────────
  // Products
  // ──────────────────────────────────────────────────────────────
  const products: Array<{
    id: string;
    name: string;
    sku: string;
    description: string;
    price: Prisma.Decimal;
    imageUrl: string;
    stock: Record<string, number>; // warehouseId -> totalUnits
  }> = [
    {
      id: "prod_sneaker_x1",
      name: "AirWave Sneaker X1",
      sku: "SNKR-X1-WHT",
      description:
        "Lightweight performance sneaker with responsive foam midsole. Perfect for daily training and casual wear.",
      price: new Prisma.Decimal("4999.00"),
      imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80",
      stock: {
        wh_mumbai: 15,
        wh_delhi: 8,
        wh_bangalore: 3, // intentionally low to demo scarcity
      },
    },
    {
      id: "prod_backpack_pro",
      name: "Urban Trek Backpack Pro",
      sku: "BAG-UTRK-BLK",
      description:
        "35L capacity laptop backpack with anti-theft zipper, USB charging port, and waterproof base.",
      price: new Prisma.Decimal("2799.00"),
      imageUrl: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80",
      stock: {
        wh_mumbai: 22,
        wh_delhi: 18,
        wh_bangalore: 12,
      },
    },
    {
      id: "prod_headphones_elite",
      name: "SoundCore Elite ANC",
      sku: "HDPN-ELITE-BLK",
      description:
        "Active noise cancelling headphones with 40-hour battery, Hi-Res Audio certification, and foldable design.",
      price: new Prisma.Decimal("8499.00"),
      imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
      stock: {
        wh_mumbai: 10,
        wh_delhi: 1, // demo the "last unit" race condition
        wh_bangalore: 6,
      },
    },
    {
      id: "prod_watch_sport",
      name: "ChronoFit Sport Watch",
      sku: "WTCH-SPORT-BLU",
      description:
        "Fitness smartwatch with GPS, heart rate monitoring, sleep tracking, and 7-day battery life.",
      price: new Prisma.Decimal("12999.00"),
      imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
      stock: {
        wh_mumbai: 0, // intentionally out of stock
        wh_delhi: 4,
        wh_bangalore: 2,
      },
    },
    {
      id: "prod_yoga_mat",
      name: "FlexGrip Yoga Mat",
      sku: "YGA-FGRP-PRP",
      description:
        "6mm thick non-slip yoga mat with alignment lines, carrying strap, and eco-friendly TPE material.",
      price: new Prisma.Decimal("1299.00"),
      imageUrl: "https://images.unsplash.com/photo-1601925228604-43e45e6e6db9?w=800&q=80",
      stock: {
        wh_mumbai: 30,
        wh_delhi: 25,
        wh_bangalore: 20,
      },
    },
  ];

  for (const product of products) {
    const { stock, ...productData } = product;

    const created = await prisma.product.upsert({
      where: { id: productData.id },
      update: {
        name: productData.name,
        description: productData.description,
        price: productData.price,
        imageUrl: productData.imageUrl,
      },
      create: productData,
    });

    // Upsert stock levels for each warehouse
    for (const [warehouseId, totalUnits] of Object.entries(stock)) {
      await prisma.stockLevel.upsert({
        where: {
          productId_warehouseId: {
            productId: created.id,
            warehouseId,
          },
        },
        update: { totalUnits },
        create: {
          productId: created.id,
          warehouseId,
          totalUnits,
          reservedUnits: 0,
        },
      });
    }

    console.log(`✅ Product: ${created.name} (${created.sku})`);
  }

  console.log("\n🎉 Seed complete!");
  console.log(`   ${products.length} products across 3 warehouses`);
  console.log("   Note: 'SoundCore Elite ANC' has only 1 unit in Delhi — perfect for testing the concurrency guarantee.");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
