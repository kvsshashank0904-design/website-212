import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings, parseHours } from "@/lib/settings";
import { fmtDateTime, toNum } from "@/lib/format";
import { PageHeader, Tabs } from "@/components/admin/parts";
import { SettingsForms } from "./settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireAdmin();
  const { tab = "business" } = await searchParams;
  const s = await getSettings();
  const accounts = tab === "accounts" ? await db.user.findMany({ where: { role: { in: ["ADMIN", "STAFF"] } }, orderBy: [{ role: "asc" }, { name: "asc" }] }) : [];
  const customers = tab === "accounts" ? await db.user.count({ where: { role: "CUSTOMER" } }) : 0;
  const tabs = [
    ["business", "Business"],
    ["contact", "Contact & location"],
    ["hours", "Hours & service"],
    ["content", "Website text"],
    ["payroll", "Staff & payroll"],
    ["operations", "Orders & stock"],
    ["terms", "Mess & PG terms"],
    ["accounts", "Accounts"],
  ];
  return (
    <>
      <PageHeader title="Settings" description="Everything here updates the website and dashboard straight away — no code changes needed." />
      <Tabs active={tab} tabs={tabs.map(([k, l]) => ({ key: k, label: l, href: `/admin/settings?tab=${k}` }))} />
      <SettingsForms
        tab={tab}
        meId={me.id}
        s={{
          ...s,
          payrollHalfDayFactor: toNum(s.payrollHalfDayFactor),
          overtimeRateMultiplier: toNum(s.overtimeRateMultiplier),
          standardShiftHours: toNum(s.standardShiftHours),
          taxPercent: toNum(s.taxPercent),
          openingHours: parseHours(s.openingHours),
          updatedAt: undefined,
        }}
        customers={customers}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name, email: a.email, role: a.role, isActive: a.isActive, lastLogin: a.lastLoginAt ? fmtDateTime(a.lastLoginAt) : "never" }))}
      />
    </>
  );
}
