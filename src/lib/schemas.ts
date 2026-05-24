import { z } from "zod";

// ─────────────────────────────────────────────
// Products
// ─────────────────────────────────────────────

export const ProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  sku: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  price: z.number(),
});

export type Product = z.infer<typeof ProductSchema>;

// ─────────────────────────────────────────────
// Warehouses
// ─────────────────────────────────────────────

export const WarehouseSchema = z.object({
  id: z.string(),
  name: z.string(),
  location: z.string(),
});

export type Warehouse = z.infer<typeof WarehouseSchema>;

// ─────────────────────────────────────────────
// Stock Levels
// ─────────────────────────────────────────────

export const StockLevelSchema = z.object({
  id: z.string(),
  productId: z.string(),
  warehouseId: z.string(),
  totalUnits: z.number().int(),
  reservedUnits: z.number().int(),
  availableUnits: z.number().int(), // computed: totalUnits - reservedUnits
  warehouse: WarehouseSchema,
});

export type StockLevel = z.infer<typeof StockLevelSchema>;

// ─────────────────────────────────────────────
// Product with stock (response shape for GET /api/products)
// ─────────────────────────────────────────────

export const ProductWithStockSchema = ProductSchema.extend({
  stockLevels: z.array(StockLevelSchema),
});

export type ProductWithStock = z.infer<typeof ProductWithStockSchema>;

// ─────────────────────────────────────────────
// Reservations
// ─────────────────────────────────────────────

export const ReservationStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "RELEASED",
]);
export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;

export const ReservationSchema = z.object({
  id: z.string(),
  productId: z.string(),
  warehouseId: z.string(),
  quantity: z.number().int(),
  status: ReservationStatusSchema,
  expiresAt: z.string(), // ISO 8601
  confirmedAt: z.string().nullable(),
  releasedAt: z.string().nullable(),
  createdAt: z.string(),
  product: ProductSchema,
  warehouse: WarehouseSchema,
});

export type Reservation = z.infer<typeof ReservationSchema>;

// ─────────────────────────────────────────────
// API Request Schemas
// ─────────────────────────────────────────────

const MAX_QUANTITY = Number(process.env.MAX_RESERVATION_QUANTITY ?? 10);

export const CreateReservationSchema = z.object({
  productId: z.string().min(1, "Product ID is required"),
  warehouseId: z.string().min(1, "Warehouse ID is required"),
  quantity: z
    .number()
    .int()
    .min(1, "Quantity must be at least 1")
    .max(MAX_QUANTITY, `Quantity cannot exceed ${MAX_QUANTITY} units`),
});

export type CreateReservationInput = z.infer<typeof CreateReservationSchema>;

// ─────────────────────────────────────────────
// API Error Shapes
// ─────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
