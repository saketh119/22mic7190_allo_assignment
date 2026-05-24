import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Allo Inventory",
    template: "%s | Allo Inventory",
  },
  description:
    "Real-time inventory and reservation management for multi-warehouse retail. Reserve products with guaranteed availability.",
  keywords: ["inventory", "reservations", "stock management", "e-commerce"],
  openGraph: {
    title: "Allo Inventory",
    description: "Real-time inventory reservation platform",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen bg-background`}
      >
        {/* Ambient background mesh */}
        <div className="fixed inset-0 bg-mesh pointer-events-none" aria-hidden />

        {/* Top nav */}
        <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <a href="/" className="flex items-center gap-3 group">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/30 transition-transform group-hover:scale-105">
                <svg
                  className="w-4 h-4 text-primary-foreground"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20 7l-8-4-8 4m16 0-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                  />
                </svg>
              </div>
              <span className="font-semibold text-lg tracking-tight text-foreground">
                allo<span className="text-primary">.</span>
              </span>
            </a>

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span>Live inventory</span>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          {children}
        </main>

        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: "oklch(0.16 0.015 265)",
              border: "1px solid oklch(1 0 0 / 10%)",
              color: "oklch(0.97 0.005 265)",
            },
          }}
        />
      </body>
    </html>
  );
}
