import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth";
import { addDays } from "@/lib/constants";
import { loadSiteDays } from "@/lib/siteday";
import { siteDaysPdf, siteDaysXlsx } from "@/lib/export";

export const runtime = "nodejs";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const fail = (msg: string, status: number) => new NextResponse(msg, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/** GET /api/export?site=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD&format=pdf|xlsx. Uses the caller's own permissions. */
export async function GET(req: NextRequest) {
  const { supabase, profile } = await getSessionProfile();
  if (!profile?.active) return fail("Sign in first.", 401);

  const sp = req.nextUrl.searchParams;
  const site = sp.get("site") ?? "";
  const from = sp.get("from") ?? "";
  const to = sp.get("to") || from;
  const format = sp.get("format") === "xlsx" ? "xlsx" : "pdf";
  if (!site || !DAY.test(from) || !DAY.test(to) || to < from) return fail("Choose a site and a date range.", 400);
  if (addDays(from, 92) < to) return fail("Export up to 3 months at a time.", 400);

  const days = await loadSiteDays(supabase, site, from, to, true);
  if (!days) return fail("Site not found.", 404);
  if (!days.length) return fail("No reports in this range.", 404);

  const code = days[0].site.code.replace(/[^A-Za-z0-9-]/g, "");
  const name = `SiteTrack-${code}-${from}${to !== from ? `_to_${to}` : ""}.${format}`;
  const body = format === "pdf" ? siteDaysPdf(days) : await siteDaysXlsx(days);
  return new NextResponse(body, {
    headers: {
      "content-type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
