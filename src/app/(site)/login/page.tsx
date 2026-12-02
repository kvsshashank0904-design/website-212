import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/site/auth-forms";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(user.role === "CUSTOMER" ? "/account" : "/admin");
  return (
    <section className="mx-auto grid min-h-[80vh] max-w-md place-items-center px-4 pb-16 pt-28">
      <div className="w-full rounded-[2rem] border border-line bg-paper p-7 shadow-soft sm:p-9">
        <Image src="/brand/logo.webp" alt="" width={56} height={56} className="mx-auto" />
        <h1 className="display mt-4 text-center text-5xl">Welcome back</h1>
        <p className="mb-7 mt-2 text-center text-[14px] text-muted">Sign in to order online, track orders and manage bookings.</p>
        <LoginForm next={next} />
        <p className="mt-6 text-center text-[14px] text-muted">
          New here?{" "}
          <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-terracotta hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </section>
  );
}
