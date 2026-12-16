import "server-only";
import { Resend } from "resend";

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Plain, readable email layout: no images, works in every client. */
function layout(title: string, bodyHtml: string, cta?: { label: string; path: string }) {
  const button = cta
    ? `<p style="margin:28px 0 0"><a href="${siteUrl()}${cta.path}" style="background:#123c3a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:4px;display:inline-block;font-weight:600">${esc(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d1b17">
  <div style="max-width:600px;margin:0 auto;padding:32px 20px">
    <div style="font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#7a6e5a;margin-bottom:16px">SiteTrack</div>
    <div style="background:#ffffff;border:1px solid #e3ddd0;border-radius:6px;padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px;color:#123c3a">${esc(title)}</h1>
      ${bodyHtml}${button}
    </div>
    <p style="font-size:12px;color:#7a6e5a;margin-top:16px">You get these emails because notifications are on in your SiteTrack account.</p>
  </div></body></html>`;
}

export async function sendEmail(to: string[], subject: string, title: string, bodyHtml: string, cta?: { label: string; path: string }) {
  const recipients = [...new Set(to.filter(Boolean))];
  if (!recipients.length) return;
  if (!process.env.RESEND_API_KEY) {
    console.warn(`[email] RESEND_API_KEY not set; skipped "${subject}" to ${recipients.length} recipient(s)`);
    return;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.EMAIL_FROM ?? "SiteTrack <onboarding@resend.dev>";
  // One email per recipient, so addresses are never exposed to each other.
  const results = await resend.batch.send(
    recipients.map((email) => ({ from, to: [email], subject, html: layout(title, bodyHtml, cta) })),
  );
  if (results.error) console.error("[email] send failed", results.error);
}

export function table(headers: string[], rows: (string | number)[][]) {
  const th = headers
    .map((h, i) => `<th style="text-align:${i === 0 ? "left" : "right"};padding:8px 6px;border-bottom:2px solid #123c3a;font-size:12px;text-transform:uppercase;color:#7a6e5a">${esc(h)}</th>`)
    .join("");
  const trs = rows
    .map(
      (r) =>
        `<tr>${r.map((c, i) => `<td style="text-align:${i === 0 ? "left" : "right"};padding:8px 6px;border-bottom:1px solid #eee8dc;font-size:14px">${esc(String(c))}</td>`).join("")}</tr>`,
    )
    .join("");
  return `<table style="width:100%;border-collapse:collapse;margin-top:12px">${th ? `<tr>${th}</tr>` : ""}${trs}</table>`;
}

export { esc };
