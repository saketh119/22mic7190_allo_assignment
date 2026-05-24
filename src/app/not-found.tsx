import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
      <div className="text-8xl font-bold text-gradient">404</div>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-foreground">Page not found</h2>
        <p className="text-muted-foreground max-w-sm">
          The reservation or page you&apos;re looking for doesn&apos;t exist or may have expired.
        </p>
      </div>
      <Link href="/">
        <Button className="shadow-lg shadow-primary/25">
          Back to products
        </Button>
      </Link>
    </div>
  );
}
