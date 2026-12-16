import "server-only";
import { createClient } from "@supabase/supabase-js";

// Service-role client. Bypasses row level security: use only in server code,
// only after checking the caller's role.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
