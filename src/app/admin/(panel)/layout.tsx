import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/shell";
import { Toaster } from "@/components/forms";
import { requireStaff } from "@/lib/auth";
import { navBadges } from "@/lib/admin-data";
import { logoutAction } from "@/app/(site)/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · BK's Dashboard" }, robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  // Server-side guard for every dashboard page. Each server action re-checks too.
  const user = await requireStaff();
  const badges = await navBadges(user.role === "ADMIN");
  return (
    <AdminShell user={{ name: user.name, role: user.role }} badges={badges} logout={logoutAction}>
      {children}
      <Toaster />
    </AdminShell>
  );
}
