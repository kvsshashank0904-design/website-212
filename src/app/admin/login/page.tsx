import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/site/auth-forms";
import { Toaster } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Owner sign in", robots: { index: false, follow: false } };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const user = await getCurrentUser();
  if (user && user.role !== "CUSTOMER") redirect("/admin");
  return (
    <div className="grid min-h-dvh place-items-center bg-cream/60 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="rounded-[2rem] border border-line bg-paper p-8 shadow-soft">
          <Image src="/brand/logo.webp" alt="BK's Kitchen" width={60} height={60} className="mx-auto" />
          <h1 className="mt-4 text-center text-2xl font-extrabold tracking-tight">Owner dashboard</h1>
          <p className="mb-6 mt-1 flex items-center justify-center gap-1.5 text-[13px] text-muted">
            <ShieldCheck className="size-4 text-leaf" /> Staff &amp; owner accounts only
          </p>
          {denied || (user && user.role === "CUSTOMER") ? (
            <p className="mb-4 rounded-xl bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger">That account doesn&rsquo;t have dashboard access.</p>
          ) : null}
          <LoginForm admin />
        </div>
        <p className="mt-5 text-center text-[13px] text-muted">
          <Link href="/" className="hover:text-ink">
            ← Back to website
          </Link>
        </p>
      </div>
      <Toaster />
    </div>
  );
}
