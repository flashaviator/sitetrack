import { cookies } from "next/headers";

export type Theme = "ambient" | "dark";

export async function getTheme(): Promise<Theme> {
  return (await cookies()).get("theme")?.value === "dark" ? "dark" : "ambient";
}
