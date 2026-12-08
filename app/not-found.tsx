import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-24 text-center">
      <p className="tabular font-mono text-sm text-muted-foreground">404</p>
      <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight">Nothing here</h1>
      <p className="mt-3 text-muted-foreground">
        This market or service doesn&rsquo;t exist, or the link is wrong. Markets live at their own address, so check you copied all of it.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/markets" className={buttonVariants({ className: "px-4" })}>
          See open markets
        </Link>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "px-4" })}>
          Home
        </Link>
      </div>
    </div>
  );
}
