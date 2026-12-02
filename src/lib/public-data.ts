import "server-only";
import { db } from "./db";
import { toNum } from "./format";

// Only public-safe fields leave these functions.

const mediaSel = { select: { url: true, thumbUrl: true, width: true, height: true, alt: true } } as const;

export type PublicDish = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  diet: "VEG" | "EGG" | "NON_VEG";
  availability: "AVAILABLE" | "OUT_OF_STOCK" | "UNAVAILABLE";
  isFeatured: boolean;
  tags: string[];
  image: { url: string; thumbUrl: string | null; alt: string | null } | null;
  category: string;
};

function toDish(i: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: unknown;
  diet: PublicDish["diet"];
  availability: PublicDish["availability"];
  isFeatured: boolean;
  tags: string[];
  image: { url: string; thumbUrl: string | null; alt: string | null } | null;
  category: { name: string };
}): PublicDish {
  return {
    id: i.id,
    name: i.name,
    slug: i.slug,
    description: i.description,
    price: toNum(i.price as never),
    diet: i.diet,
    availability: i.availability,
    isFeatured: i.isFeatured,
    tags: i.tags,
    image: i.image ? { url: i.image.url, thumbUrl: i.image.thumbUrl, alt: i.image.alt } : null,
    category: i.category.name,
  };
}

const dishSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  diet: true,
  availability: true,
  isFeatured: true,
  tags: true,
  image: mediaSel,
  category: { select: { name: true } },
} as const;

export async function getMenu() {
  const cats = await db.menuCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      group: true,
      description: true,
      image: mediaSel,
      items: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: dishSelect },
    },
  });
  return cats
    .filter((c) => c.items.length > 0)
    .map((c) => ({ ...c, items: c.items.map(toDish) }));
}

export async function getFeatured(limit = 8) {
  const items = await db.menuItem.findMany({
    where: { isFeatured: true, category: { isActive: true } },
    orderBy: [{ availability: "asc" }, { sortOrder: "asc" }],
    take: limit,
    select: dishSelect,
  });
  return items.map(toDish);
}

export async function getGroups() {
  const cats = await db.menuCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: {
      name: true,
      slug: true,
      group: true,
      image: mediaSel,
      items: { where: { availability: "AVAILABLE" }, orderBy: { sortOrder: "asc" }, take: 6, select: { name: true, image: mediaSel } },
      _count: { select: { items: true } },
    },
  });
  const groups = new Map<string, { group: string; categories: typeof cats; image: { url: string; alt: string | null } | null; dishes: string[]; count: number }>();
  for (const c of cats) {
    const key = c.group || "More";
    const g = groups.get(key) ?? { group: key, categories: [], image: null, dishes: [], count: 0 };
    g.categories.push(c);
    g.count += c._count.items;
    g.image ??= c.image ?? c.items.find((i) => i.image)?.image ?? null;
    for (const i of c.items) if (g.dishes.length < 7 && !g.dishes.includes(i.name)) g.dishes.push(i.name);
    groups.set(key, g);
  }
  return [...groups.values()];
}

export async function getGallery(opts: { limit?: number; heroOnly?: boolean } = {}) {
  return db.galleryImage.findMany({
    where: { isPublished: true, ...(opts.heroOnly ? { isHero: true } : {}) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: opts.limit,
    select: { id: true, caption: true, category: true, isHero: true, media: mediaSel },
  });
}

export async function getPublicTeam() {
  return db.worker.findMany({
    where: { isPublic: true, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, publicTitle: true, publicBio: true, photo: mediaSel },
  });
}

export async function getMenuStats() {
  const [dishes, categories] = await Promise.all([db.menuItem.count(), db.menuCategory.count({ where: { isActive: true } })]);
  return { dishes, categories };
}

export async function getStayInfo() {
  const [plans, rooms] = await Promise.all([
    db.messPlan.findMany({ where: { isActive: true, isPublic: true }, orderBy: { sortOrder: "asc" } }),
    db.pgRoom.findMany({
      where: { status: "ACTIVE" },
      orderBy: { number: "asc" },
      select: { id: true, type: true, roomFor: true, monthlyRate: true, beds: { select: { residents: { where: { status: { in: ["ACTIVE", "RESERVED"] } }, select: { id: true } } } } },
    }),
  ]);
  const byType = new Map<string, { type: string; roomFor: string; from: number; vacant: number; total: number }>();
  for (const r of rooms) {
    const k = `${r.type}|${r.roomFor}`;
    const cur = byType.get(k) ?? { type: r.type, roomFor: r.roomFor, from: Infinity, vacant: 0, total: 0 };
    cur.from = Math.min(cur.from, toNum(r.monthlyRate));
    cur.total += r.beds.length;
    cur.vacant += r.beds.filter((b) => b.residents.length === 0).length;
    byType.set(k, cur);
  }
  return {
    plans: plans.map((p) => ({ id: p.id, name: p.name, description: p.description, meals: p.meals, price: p.price === null ? null : toNum(p.price), durationDays: p.durationDays })),
    roomTypes: [...byType.values()],
    vacantBeds: [...byType.values()].reduce((s, r) => s + r.vacant, 0),
    hasRooms: rooms.length > 0,
  };
}
