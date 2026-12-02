"use client";

import { useRef, type ReactNode } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  wrap,
} from "motion/react";
import { cx } from "@/components/ui";

/* ───────────────────────── Ambient page background ─────────────────────────
   A fixed, GPU-cheap layer behind every public page:
   - base colour drifts with scroll: morning cream → golden afternoon → warm sunset
   - three softly drifting light pools (saffron, terracotta, leaf)
   - fine paper grain (SVG noise) so large areas never look flat */
export function AmbientBackground() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const base = useTransform(scrollYProgress, [0, 0.35, 0.7, 1], ["#fbf7f0", "#fcf3e3", "#fbeee6", "#f8ece2"]);
  const warmth = useTransform(scrollYProgress, [0, 0.5, 1], [0.55, 0.85, 1]);
  const sunY = useTransform(scrollYProgress, [0, 1], ["-10%", "55%"]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <motion.div className="absolute inset-0" style={{ backgroundColor: base }} />
      <motion.div className="absolute inset-0" style={{ opacity: warmth }}>
        {/* "sun" that sinks as the day goes on */}
        <motion.div
          style={{ top: reduce ? "-10%" : sunY }}
          className="absolute -right-[18%] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(circle_at_center,rgb(232_160_58/0.42),rgb(232_160_58/0.12)_45%,transparent_70%)]"
        />
        <div className="ambient-blob absolute -left-[15%] top-[30%] h-[55vmax] w-[55vmax] rounded-full bg-[radial-gradient(circle_at_center,rgb(192_84_42/0.2),transparent_65%)]" />
        <div className="ambient-blob ambient-blob--slow absolute bottom-[-20%] left-[25%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(circle_at_center,rgb(78_107_58/0.16),transparent_65%)]" />
      </motion.div>
      <div className="paper-grain absolute inset-0" />
    </div>
  );
}

/* Thin progress bar under the header */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return <motion.div aria-hidden style={{ scaleX }} className="fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-saffron via-terracotta to-terracotta-deep" />;
}

/* Marquee whose speed and direction follow how fast you scroll */
export function VelocityMarquee({ children, baseVelocity = -2.2, className }: { children: ReactNode; baseVelocity?: number; className?: string }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 400 });
  const factor = useTransform(velocity, [0, 1000], [0, 5], { clamp: false });
  const dir = useRef(1);
  const pos = useTransform(x, (v) => `${wrap(-50, 0, v)}%`);

  useAnimationFrame((_, delta) => {
    if (reduce) return;
    let move = dir.current * baseVelocity * (delta / 1000);
    const f = factor.get();
    if (f < 0) dir.current = -1;
    else if (f > 0) dir.current = 1;
    move += dir.current * move * f;
    x.set(x.get() + move);
  });

  return (
    <div className={cx("overflow-hidden", className)} aria-hidden>
      <motion.div className="flex w-max whitespace-nowrap" style={{ x: pos }}>
        {children}
        {children}
      </motion.div>
    </div>
  );
}

/* Image (or anything) that drifts inside its frame while scrolling */
export function Parallax({ children, amount = 12, className }: { children: ReactNode; amount?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`-${amount}%`, `${amount}%`]);
  return (
    <div ref={ref} className={cx("relative overflow-hidden", className)}>
      <motion.div className="absolute inset-[-14%_0]" style={{ y: reduce ? 0 : y }}>
        {children}
      </motion.div>
    </div>
  );
}

/* Section that grows into place (scale + rounded corners open up) as it enters */
export function ScaleIn({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.35"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.88, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [72, 36]);
  const opacity = useTransform(scrollYProgress, [0, 0.4], [0.4, 1]);
  return (
    <motion.div ref={ref} className={cx("overflow-hidden will-change-transform", className)} style={reduce ? undefined : { scale, borderRadius: radius, opacity }}>
      {children}
    </motion.div>
  );
}

/* Headline that slides in from the side as you scroll past it */
export function DriftText({ children, from = -6, className }: { children: ReactNode; from?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x = useTransform(scrollYProgress, [0, 1], [`${from}%`, `${-from}%`]);
  return (
    <div ref={ref} className={cx("overflow-hidden", className)}>
      <motion.div style={{ x: reduce ? 0 : x }}>{children}</motion.div>
    </div>
  );
}

/* Kolam — traditional South Indian dot-and-loop floor art, used as faint line decoration */
export function Kolam({ className, size = 220 }: { className?: string; size?: number }) {
  const dots = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) dots.push(<circle key={`${r}${c}`} cx={20 + c * 45} cy={20 + r * 45} r="2.6" />);
  return (
    <svg aria-hidden viewBox="0 0 220 220" width={size} height={size} className={cx("pointer-events-none", className)} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <g fill="currentColor" stroke="none">{dots}</g>
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`rotate(${i * 90} 110 110)`}>
          <path d="M110 20 C 140 20, 155 42, 155 65 S 140 110, 110 110 S 65 95, 65 65 S 80 20, 110 20Z" />
          <path d="M110 42 C 125 42, 133 55, 133 65 S 125 88, 110 88 S 87 78, 87 65 S 95 42, 110 42Z" />
        </g>
      ))}
      <circle cx="110" cy="110" r="22" />
      <circle cx="110" cy="110" r="96" strokeDasharray="2 7" />
    </svg>
  );
}
