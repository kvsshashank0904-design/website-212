"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { Leaf, MessageCircle } from "lucide-react";
import { SplitWords } from "../reveal";
import { Kolam } from "../motion";
import { buttonClass, cx } from "@/components/ui";

type Img = { url: string; alt: string | null } | null;

export function Hero({
  headline,
  subtext,
  promise,
  status,
  images,
  whatsapp,
  bookingEnabled,
  founded,
}: {
  headline: string;
  subtext: string;
  promise: string | null;
  status: { open: boolean; label: string } | null;
  images: [Img, Img, Img];
  whatsapp: string | null;
  bookingEnabled: boolean;
  founded: number | null;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yMain = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);
  const ySmall = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -90]);
  const yCard = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -40]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0.2]);
  const kolamRotate = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 50]);

  // Last word of the headline in italic terracotta
  const words = headline.trim().split(" ");
  const last = words.pop() ?? "";
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section ref={ref} className="relative overflow-hidden pb-20 pt-28 sm:pt-32 lg:min-h-[100svh] lg:pb-24">
      <Kolam size={360} className="absolute -bottom-24 -left-24 text-saffron/30" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:px-8">
        <motion.div style={{ opacity: fade }}>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }} className="flex flex-wrap items-center gap-2">
            {status ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/80 px-3 py-1.5 text-[12.5px] font-semibold text-ink-soft backdrop-blur">
                <span className={cx("relative size-2 rounded-full", status.open ? "bg-leaf" : "bg-muted")}>
                  {status.open ? <span className="absolute inset-0 animate-ping rounded-full bg-leaf/60" /> : null}
                </span>
                {status.label}
              </span>
            ) : null}
            {founded ? <span className="rounded-full bg-cream px-3 py-1.5 text-[12.5px] font-semibold text-ink-soft">Since {founded}</span> : null}
          </motion.div>

          <h1 className="display mt-6 text-[clamp(3.1rem,7.6vw,6.9rem)] text-ink">
            <SplitWords text={words.join(" ")} delay={0.1} />{" "}
            <span className="inline-block overflow-hidden pb-[0.08em] align-bottom">
              <motion.em className="inline-block text-terracotta" initial={reduce ? false : { y: "110%" }} animate={{ y: 0 }} transition={{ duration: 1, delay: 0.1 + words.length * 0.06, ease }}>
                {last}
              </motion.em>
            </span>
          </h1>

          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.55, ease }} className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-soft sm:text-lg">
            {subtext}
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.7, ease }} className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/menu" className={buttonClass("primary", "lg")}>
              Order online
            </Link>
            {bookingEnabled ? (
              <Link href="/reserve" className={buttonClass("secondary", "lg")}>
                Reserve a table
              </Link>
            ) : null}
            {whatsapp ? (
              <a href={`https://wa.me/91${whatsapp}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-2 text-[14px] font-semibold text-ink-soft underline-offset-4 hover:text-leaf hover:underline">
                <MessageCircle className="size-4" /> WhatsApp us
              </a>
            ) : null}
          </motion.div>

          {promise ? (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.95 }} className="mt-9 inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-leaf">
              <Leaf className="size-4" /> {promise}
            </motion.p>
          ) : null}
        </motion.div>

        {/* Image composition */}
        <div className="relative mx-auto h-[440px] w-full max-w-[560px] sm:h-[560px] lg:h-[640px]">
          {/* Sunrise disc + rings behind the food */}
          <motion.div aria-hidden initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.6, ease }} className="absolute -right-[8%] top-[4%] aspect-square w-[96%]">
            <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#f9d58c_0%,#f0a54e_45%,#d9703a_80%,#c0542a_100%)] opacity-35" />
            <div className="absolute -inset-[8%] rounded-full border border-terracotta/20" />
            <div className="absolute -inset-[17%] rounded-full border border-dashed border-terracotta/15" />
          </motion.div>
          <motion.div aria-hidden style={{ rotate: kolamRotate, x: "-50%", y: "-50%" }} className="absolute left-[38%] top-[62%] text-terracotta/30">
            <Kolam size={560} className="h-auto w-[115%] max-w-none" />
          </motion.div>
          <motion.div
            style={{ y: yMain }}
            initial={{ opacity: 0, scale: 1.06, clipPath: "inset(18% 10% 0% 10% round 999px 999px 32px 32px)" }}
            animate={{ opacity: 1, scale: 1, clipPath: "inset(0% 0% 0% 0% round 999px 999px 32px 32px)" }}
            transition={{ duration: 1.5, ease }}
            className="absolute right-0 top-0 h-[88%] w-[74%] overflow-hidden rounded-t-full rounded-b-[2rem] bg-cream shadow-lift"
          >
            {images[0] ? <Image src={images[0].url} alt={images[0].alt ?? "Signature dish"} fill priority sizes="(min-width:1024px) 34vw, 70vw" className="object-cover" /> : null}
          </motion.div>

          <motion.div
            style={{ y: ySmall }}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, delay: 0.35, ease }}
            className="absolute left-0 top-[10%] size-[42%] overflow-hidden rounded-full border-[6px] border-ivory bg-cream shadow-lift"
          >
            {images[1] ? <Image src={images[1].url} alt={images[1].alt ?? "Dish"} fill sizes="240px" className="object-cover" /> : null}
          </motion.div>

          <motion.div
            style={{ y: yCard }}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.2, delay: 0.55, ease }}
            className="absolute bottom-0 left-[6%] w-[46%] overflow-hidden rounded-[1.6rem] border-[6px] border-ivory bg-cream shadow-lift"
          >
            <div className="relative aspect-[5/4]">{images[2] ? <Image src={images[2].url} alt={images[2].alt ?? "Dish"} fill sizes="260px" className="object-cover" /> : null}</div>
          </motion.div>

          {/* Rotating seal around the real logo */}
          <motion.div initial={{ opacity: 0, rotate: -40 }} animate={{ opacity: 1, rotate: 0 }} transition={{ duration: 1.4, delay: 0.8, ease }} className="absolute bottom-[14%] right-[2%] size-28 sm:size-32">
            <svg viewBox="0 0 120 120" className="absolute inset-0 size-full animate-[spin_26s_linear_infinite] motion-reduce:animate-none" aria-hidden>
              <defs>
                <path id="seal" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
              </defs>
              <circle cx="60" cy="60" r="58" fill="#fffdf9" />
              <text fontSize="9.6" fontWeight="700" letterSpacing="2.1" fill="#2b2118">
                <textPath href="#seal" textLength="284" lengthAdjust="spacing">BK&apos;S KITCHEN · DHARWAD · SINCE 1993 · </textPath>
              </text>
            </svg>
            <Image src="/brand/logo.webp" alt="" width={72} height={72} className="absolute left-1/2 top-1/2 size-[56%] -translate-x-1/2 -translate-y-1/2" />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
