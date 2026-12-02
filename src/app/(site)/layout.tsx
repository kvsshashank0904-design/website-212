import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { SmoothScroll } from "@/components/site/smooth-scroll";
import { AmbientBackground, ScrollProgress } from "@/components/site/motion";
import { CartProvider } from "@/components/site/cart";
import { Toaster } from "@/components/forms";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

// Public pages read live data so owner edits appear immediately.
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [s, user, categories] = await Promise.all([
    getSettings(),
    getCurrentUser(),
    db.menuCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
  ]);
  return (
    <CartProvider>
      <SmoothScroll />
      <AmbientBackground />
      <ScrollProgress />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-ivory">
        Skip to content
      </a>
      <Header phone={s.phonePrimary} user={user ? { name: user.name, role: user.role } : null} bookingEnabled={s.bookingEnabled} />
      <main id="main" className="overflow-x-clip">{children}</main>
      <Footer s={s} categories={categories} />
      <Toaster />
    </CartProvider>
  );
}
