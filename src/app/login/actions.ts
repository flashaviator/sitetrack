"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; message?: string };

export async function signIn(_: LoginState, formData: FormData): Promise<LoginState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) {
    if (error.code === "invalid_credentials") return { error: "Email or password is incorrect." };
    if (error.code === "email_not_confirmed") return { error: "This email is not confirmed yet. Use the link in your invitation email." };
    console.error("[auth] sign-in failed", error);
    return { error: `Sign-in failed: ${error.message}` };
  }
  redirect("/");
}

export async function sendReset(_: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter your email first." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/account`,
  });
  return { message: "If that email has an account, a reset link is on its way." };
}
