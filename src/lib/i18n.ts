import { cookies } from "next/headers";

const en = {
  appName: "SiteTrack",
  tagline: "Facade & glazing site materials",
  dashboard: "Dashboard",
  dailyReport: "Daily report",
  reports: "Reports",
  materials: "Materials",
  sites: "Sites",
  chat: "Messages",
  users: "Users",
  account: "My account",
  signOut: "Sign out",
  signIn: "Sign in",
  email: "Email",
  password: "Password",
  received: "Received",
  consumed: "Consumed",
  required: "Required",
  onSite: "On site",
  submit: "Submit report",
  save: "Save",
  role_admin: "Administrator",
  role_pm: "Project manager",
  role_site_engineer: "Site engineer",
  role_foreman: "Foreman",
  language: "العربية",
  themeDark: "Switch to dark mode",
  themeAmbient: "Switch to ambient light mode",
  organization: "Organization",
  siteReport: "Site report",
};

const ar: Partial<typeof en> = {
  appName: "سايت تراك",
  tagline: "مواد مواقع الواجهات والزجاج",
  dashboard: "لوحة المتابعة",
  dailyReport: "التقرير اليومي",
  reports: "التقارير",
  materials: "المواد",
  sites: "المواقع",
  chat: "الرسائل",
  users: "المستخدمون",
  account: "حسابي",
  signOut: "تسجيل الخروج",
  signIn: "تسجيل الدخول",
  email: "البريد الإلكتروني",
  password: "كلمة المرور",
  received: "المستلم",
  consumed: "المستهلك",
  required: "المطلوب",
  onSite: "في الموقع",
  submit: "إرسال التقرير",
  save: "حفظ",
  role_admin: "مدير النظام",
  role_pm: "مدير المشروع",
  role_site_engineer: "مهندس الموقع",
  role_foreman: "مشرف العمال",
  language: "English",
  themeDark: "الوضع الداكن",
  themeAmbient: "الوضع الفاتح الهادئ",
  organization: "الهيكل التنظيمي",
  siteReport: "تقرير الموقع",
};

export type Dict = typeof en;
export type Locale = "en" | "ar";

export async function getLocale(): Promise<Locale> {
  const c = await cookies();
  return c.get("lang")?.value === "ar" ? "ar" : "en";
}

export async function getDict(): Promise<Dict> {
  const locale = await getLocale();
  return locale === "ar" ? { ...en, ...ar } : en;
}
