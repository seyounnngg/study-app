import { renderAppIcon } from "@/lib/appIcon";

const SIZES = new Set([192, 512]);

// Fixed URLs (/app-icon/192, /app-icon/512) for the web manifest, which needs
// stable icon paths rather than the hashed ones the icon file convention emits.
export async function GET(_request: Request, ctx: RouteContext<"/app-icon/[size]">) {
  const size = Number((await ctx.params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  return renderAppIcon(size);
}
