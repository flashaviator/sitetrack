import { requireProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n";
import { PageHeader } from "@/components/PageHeader";
import { AccountForms } from "./AccountForms";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { profile } = await requireProfile();
  const t = await getDict();
  const { welcome } = await searchParams;
  return (
    <>
      <PageHeader eyebrow={t[`role_${profile.role}`]} title={t.account} />
      <AccountForms profile={profile} welcome={!!welcome} />
    </>
  );
}
