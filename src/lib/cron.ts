import "server-only";
import { createHash } from "node:crypto";

/** Key the scheduled function sends; derived from the Supabase secret so no extra setting is needed. */
export function cronKey() {
  return createHash("sha256").update(`sitetrack-digest:${process.env.SUPABASE_SECRET_KEY ?? ""}`).digest("hex");
}
