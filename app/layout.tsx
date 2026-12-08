import type { Metadata } from "next";
import { Geist, Geist_Mono, Unbounded } from "next/font/google";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/nav";
import { Providers } from "@/components/providers";
import { publicVars } from "@/lib/env";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Absolute URLs for share images (og:image) on every page.
  metadataBase: new URL(publicVars("NEXT_PUBLIC_APP_URL").NEXT_PUBLIC_APP_URL),
  title: "Beckora: hedge downtime",
  description:
    "Prediction markets on infrastructure outages, resolved by verifiable evidence and settled on Solana devnet.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${unbounded.variable} dark h-full antialiased`}
      // Browser extensions (e.g. screen recorders) add attributes to <html> before hydration.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <Nav />
          <main className="flex flex-1 flex-col">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
