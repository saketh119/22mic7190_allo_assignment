import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ReservationCheckout } from "@/components/ReservationCheckout";
import type { Reservation } from "@/lib/schemas";

// Each reservation is unique and must be fetched at request time
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Reservation ${id.slice(-8).toUpperCase()}`,
    description: "Complete your purchase before the reservation expires.",
  };
}

async function getReservation(id: string): Promise<Reservation | null> {
  try {
    const r = await prisma.reservation.findUnique({
      where: { id },
      include: { product: true, warehouse: true },
    });

    if (!r) return null;

    return {
      ...r,
      product: { ...r.product, price: r.product.price.toNumber() },
      expiresAt: r.expiresAt.toISOString(),
      confirmedAt: r.confirmedAt?.toISOString() ?? null,
      releasedAt: r.releasedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    } as Reservation;
  } catch {
    return null;
  }
}

export default async function ReservationPage({ params }: Props) {
  const { id } = await params;
  const reservation = await getReservation(id);

  if (!reservation) notFound();

  return <ReservationCheckout reservationId={id} initialData={reservation} />;
}
