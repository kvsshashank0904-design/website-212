import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/site/auth-forms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect("/account");
  return (
    <section className="mx-auto grid min-h-[80vh] max-w-lg place-items-center px-4 pb-16 pt-28">
      <div className="w-full rounded-[2rem] border border-line bg-paper p-7 shadow-soft sm:p-9">
        <Image src="/brand/logo.webp" alt="" width={56} height={56} className="mx-auto" />
        <h1 className="display mt-4 text-center text-5xl">Join BK&rsquo;s</h1>
        <p className="mb-7 mt-2 text-center text-[14px] text-muted">Order online, track your food and reserve tables.</p>
        <RegisterForm next={next} />
        <p className="mt-6 text-center text-[14px] text-muted">
          Already have an account?{" "}
          <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-terracotta hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </section>
  );
}
