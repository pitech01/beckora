import { OG_ALT, OG_SIZE, renderMarketImage } from "@/lib/og/marketImage";

export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return renderMarketImage((await params).id);
}
