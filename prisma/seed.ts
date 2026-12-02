/* Seed: real BK's business data only. Safe to re-run:
 *  - business settings are created once (never overwrite the owner's edits)
 *  - the owner account is created, or its password reset from ADMIN_PASSWORD
 *  - menu, gallery, staff, categories are seeded only if empty
 * No fake orders, expenses, attendance or financial figures are created.
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient, type GalleryCategory } from "@prisma/client";
import bcrypt from "bcryptjs";
import { storeImage } from "../src/lib/storage-core";
import { MENU, FEATURED, CATEGORY_COVERS } from "./menu-data";

const db = new PrismaClient();
(globalThis as unknown as { prisma?: PrismaClient }).prisma = db; // shared with storage-core (database image driver)
const ORIG = path.resolve("assets/originals");
type CatalogueEntry = { file: string; kind: string; dish?: string; gallery?: GalleryCategory; caption?: string };
const catalogue: CatalogueEntry[] = fs.existsSync("assets/catalogue.json") ? JSON.parse(fs.readFileSync("assets/catalogue.json", "utf8")) : [];

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");

const mediaCache = new Map<string, string>();
async function media(rel: string, folder: string, alt: string) {
  if (mediaCache.has(rel)) return mediaCache.get(rel)!;
  const file = path.join(ORIG, rel);
  if (!fs.existsSync(file)) {
    console.warn("  (missing asset)", rel);
    return null;
  }
  const stored = await storeImage(fs.readFileSync(file), folder);
  const row = await db.mediaAsset.create({ data: { ...stored, alt, folder } });
  mediaCache.set(rel, row.id);
  return row.id;
}

async function settings() {
  const exists = await db.businessSettings.findUnique({ where: { id: 1 } });
  if (exists) return console.log("• settings: kept existing");
  await db.businessSettings.create({
    data: {
      id: 1,
      brandName: "BK's Kitchen",
      legalName: "BK Stores — BK's Kitchen & BK's Hotel",
      tagline: "Family Restaurant · Since 1993",
      heroHeadline: "Honest food, cooked like it's for family.",
      heroSubtext:
        "Tiffin, lunch, snacks and dinner — South & North Indian favourites and BK's special donne biryanis, made fresh behind JSS College, Dharwad.",
      promiseLine: "No soda · No Ajinomoto · No artificial colour",
      aboutTitle: "A Dharwad kitchen with a simple promise",
      aboutText:
        "BK Stores presents BK's Kitchen and BK's Hotel — two warm, busy rooms behind JSS College where students, families and neighbours eat every day. Breakfast starts with idli, dosa and girimit; evenings bring vada pav and pav bhaji; dinners run from paneer tikka to our donne biryanis.",
      mission:
        "To serve healthy, tasty, high-quality food made with fresh ingredients — with excellent hygiene, great taste and a satisfying, memorable experience for every customer at an affordable price.",
      foundedYear: 1993,
      phonePrimary: "9738118234",
      phoneSecondary: "8970095848",
      phoneTertiary: "8904434195",
      whatsapp: "9738118234",
      addressLine: "Behind JSS College, Near Hanuman Temple, Yalakki Shettar Colony",
      city: "Dharwad",
      pincode: "580004",
      mapsUrl: "https://www.google.com/maps/search/?api=1&query=BK%27s+Kitchen+Yalakki+Shettar+Colony+Dharwad+580004",
      mapsEmbedQuery: "BK's Kitchen, Yalakki Shettar Colony, Dharwad 580004",
      instagramUrl: "https://www.instagram.com/bk_kitchen_dharwad/",
      googleReviewUrl: "https://q.me-qr.com/f28rbiey",
      fssaiNumber: "21226200000056",
      openingHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: "07:00", close: "23:00", closed: false })),
      hoursNote: "Kitchen and hotel open every day.",
      orderingEnabled: true,
      deliveryNote: "Home delivery available nearby — call or WhatsApp to confirm your area.",
      bookingEnabled: true,
      messIntro: "Home-made food for students, on a simple coupon system. Tiffin and meal coupons are available.",
      messTimings: "Tiffin 7:30 – 10:00 AM · Lunch 12:30 – 3:00 PM · Dinner 7:30 – 9:30 PM",
      messRules:
        "Coupons are your responsibility. Bring your coupon for every meal. Coupons must be used within 30 + 7 days. Amounts are non-refundable. The mess menu is fixed.",
      pgIntro: "Comfortable PG accommodation for boys & girls, right next to BK's Hotel. Limited beds available.",
      pgAmenities: [
        "Home-made food",
        "RO drinking water",
        "Newspaper",
        "CCTV & free Wi-Fi",
        "Hot water",
        "Individual lockers",
        "24×7 security personnel",
        "Personal study table",
        "Cleaning service",
        "Attached hygienic toilets & bathrooms",
        "Brand-new beds",
        "Clean, spacious dining hall",
      ],
    },
  });
  console.log("• settings: created from the owner's cards, menu and pamphlets");
}

async function owner() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return console.log("• owner: ADMIN_EMAIL / ADMIN_PASSWORD not set — skipped");
  if (password.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters.");
  const existing = await db.user.findUnique({ where: { email } });
  const reset = process.env.ADMIN_RESET_PASSWORD === "true";
  if (existing && !reset) {
    // Don't overwrite a password the owner changed in the dashboard (the seed also runs on every Vercel deploy).
    if (existing.role !== "ADMIN" || !existing.isActive) await db.user.update({ where: { email }, data: { role: "ADMIN", isActive: true } });
    return console.log(`• owner: ${email} exists — password kept (set ADMIN_RESET_PASSWORD=true to reset it)`);
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.upsert({
    where: { email },
    update: { passwordHash, role: "ADMIN", isActive: true },
    create: { email, name: process.env.ADMIN_NAME || "Owner", passwordHash, role: "ADMIN" },
  });
  console.log(`• owner: ${email} ${existing ? "password reset" : "created"} (password from ADMIN_PASSWORD)`);
}

async function menu() {
  if ((await db.menuItem.count()) > 0) return console.log("• menu: kept existing");
  const dishImages = new Map(catalogue.filter((c) => c.kind === "dish" && c.dish && !c.dish.startsWith("category:")).map((c) => [c.dish!, c.file]));
  let n = 0;
  for (const [ci, cat] of MENU.entries()) {
    const slug = slugify(cat.name);
    const cover = CATEGORY_COVERS[slug];
    const category = await db.menuCategory.create({
      data: {
        name: cat.name,
        slug,
        group: cat.group,
        description: cat.description ?? null,
        sortOrder: ci,
        imageId: cover ? await media(cover, "menu", cat.name) : null,
      },
    });
    for (const [ii, [name, price, diet, description]] of cat.items.entries()) {
      let itemSlug = slugify(name);
      if (await db.menuItem.findUnique({ where: { slug: itemSlug } })) itemSlug = `${itemSlug}-${slug}`;
      const img = dishImages.get(itemSlug);
      await db.menuItem.create({
        data: {
          name,
          slug: itemSlug,
          price,
          diet: diet ?? "VEG",
          description: description ?? null,
          categoryId: category.id,
          sortOrder: ii,
          isFeatured: FEATURED.includes(itemSlug),
          tags: FEATURED.includes(itemSlug) ? ["House favourite"] : [],
          imageId: img ? await media(img, "menu", name) : null,
        },
      });
      n++;
    }
  }
  console.log(`• menu: ${MENU.length} categories, ${n} dishes, ${mediaCache.size} photos`);
}

async function gallery() {
  if ((await db.galleryImage.count()) > 0) return console.log("• gallery: kept existing");
  const premises = catalogue.filter((c) => c.kind === "premises");
  const food: [string, string][] = [
    ["dishes/masala-dosa.jpg", "Masala dosa on banana leaf"],
    ["dishes/egg-donne-biryani.jpg", "Egg donne biryani"],
    ["dishes/veg-thali.jpg", "BK's special thali"],
    ["dishes/idli.jpg", "Idli with chutney"],
    ["dishes/pav-bhaji.jpg", "Mumbai special pav bhaji"],
    ["dishes/momos-chilli-splash.jpg", "Special C momos"],
    ["dishes/girmit.jpg", "BK special girimit"],
    ["dishes/ginger-tea.jpg", "Special ginger tea"],
    ["dishes/mirchi-bajji.jpg", "Mirchi bajji"],
    ["dishes/puri.jpg", "Puri"],
  ];
  let order = 0;
  for (const [file, caption] of food) {
    const id = await media(file, "gallery", caption);
    if (id) await db.galleryImage.create({ data: { mediaId: id, category: "FOOD", caption, sortOrder: order++, isHero: ["dishes/masala-dosa.jpg", "dishes/egg-donne-biryani.jpg", "dishes/veg-thali.jpg"].includes(file) } });
  }
  for (const p of premises) {
    const id = await media(p.file, "gallery", p.caption ?? "BK's");
    if (id) await db.galleryImage.create({ data: { mediaId: id, category: p.gallery ?? "INTERIOR", caption: p.caption ?? null, sortOrder: order++ } });
  }
  console.log(`• gallery: ${order} images (${premises.length} real photos of the premises)`);
}

async function staff() {
  if ((await db.worker.count()) > 0) return console.log("• staff: kept existing");
  const photo = await media("people/chef-basavaraj-portrait.jpg", "staff", "Er. Basavaraj, chef at BK's Kitchen");
  await db.worker.create({
    data: {
      name: "Basavaraj Dhavaleshwar",
      role: "Chef",
      phone: "9738118234",
      wageType: "MONTHLY",
      wageRate: 0,
      notes: "From the visiting card & 'Respect the chef' poster. Set wage details before using payroll.",
      photoId: photo,
      isPublic: true,
      publicTitle: "Chef · BK's Kitchen",
      publicBio: "An engineer who chose the kitchen. Leads the cooking at BK's Kitchen.",
      sortOrder: 0,
    },
  });
  await db.worker.create({
    data: {
      name: "Shivakumar Dhavaleshwar",
      role: "BK's Hotel, Mess & PG",
      phone: "8970095848",
      wageType: "MONTHLY",
      wageRate: 0,
      notes: "Contact on the BK's Hotel visiting card. Add a photo and switch on 'Show on website' if wanted.",
      isPublic: false,
      publicTitle: "BK's Hotel · Mess & PG",
      sortOrder: 1,
    },
  });
  console.log("• staff: 2 people from the visiting cards (wages left at 0 for the owner to set)");
}

async function lookups() {
  if ((await db.expenseCategory.count()) === 0) {
    const cats: [string, string][] = [
      ["Inventory purchases", "#b45f2a"],
      ["Staff salaries", "#4f6b3a"],
      ["Electricity", "#d9a441"],
      ["Water", "#3f7f8f"],
      ["Gas", "#c8572d"],
      ["Rent", "#6b4f8a"],
      ["Maintenance", "#8a6d3b"],
      ["Internet", "#4b6cb7"],
      ["Cleaning", "#5b8c6e"],
      ["Transport", "#a05a7a"],
      ["Miscellaneous", "#7d7368"],
    ];
    await db.expenseCategory.createMany({ data: cats.map(([name, color]) => ({ name, color })) });
    console.log(`• expense categories: ${cats.length}`);
  }
  if ((await db.inventoryItem.count()) === 0) {
    // Starter list of items only — quantities, costs and minimum levels are left at 0
    // for the owner to enter (no invented stock figures).
    const items: [string, string, string][] = [
      ["Rice", "Grains", "kg"],
      ["Basmati Rice", "Grains", "kg"],
      ["Rava (Sooji)", "Grains", "kg"],
      ["Atta (Wheat Flour)", "Grains", "kg"],
      ["Maida", "Grains", "kg"],
      ["Jowar Flour", "Grains", "kg"],
      ["Poha (Avalakki)", "Grains", "kg"],
      ["Puffed Rice (Mandakki)", "Grains", "kg"],
      ["Toor Dal", "Pulses", "kg"],
      ["Urad Dal", "Pulses", "kg"],
      ["Cooking Oil", "Oil & Ghee", "L"],
      ["Ghee", "Oil & Ghee", "kg"],
      ["Butter", "Dairy", "kg"],
      ["Milk", "Dairy", "L"],
      ["Curd", "Dairy", "kg"],
      ["Paneer", "Dairy", "kg"],
      ["Cheese", "Dairy", "kg"],
      ["Eggs", "Eggs", "pcs"],
      ["Onion", "Vegetables", "kg"],
      ["Tomato", "Vegetables", "kg"],
      ["Potato", "Vegetables", "kg"],
      ["Cauliflower (Gobi)", "Vegetables", "kg"],
      ["Mushroom", "Vegetables", "kg"],
      ["Baby Corn", "Vegetables", "kg"],
      ["Capsicum", "Vegetables", "kg"],
      ["Green Chilli", "Vegetables", "kg"],
      ["Cashew (Kaju)", "Dry fruits", "kg"],
      ["Noodles", "Packaged", "packet"],
      ["Maggi", "Packaged", "packet"],
      ["Pav / Bun", "Bakery", "pcs"],
      ["Bread", "Bakery", "packet"],
      ["Tea Powder", "Beverages", "kg"],
      ["Coffee Powder", "Beverages", "kg"],
      ["Sugar", "Grocery", "kg"],
      ["Salt", "Grocery", "kg"],
      ["Spices & Masala", "Spices", "kg"],
      ["LPG Cylinder", "Fuel", "pcs"],
      ["Parcel Containers", "Packaging", "pcs"],
      ["Carry Bags", "Packaging", "pcs"],
      ["Donne (Leaf Bowls)", "Packaging", "pcs"],
      ["Cleaning Supplies", "Cleaning", "pcs"],
    ];
    await db.inventoryItem.createMany({ data: items.map(([name, category, unit]) => ({ name, category, unit })) });
    console.log(`• inventory: ${items.length} starter items (stock 0 — enter real counts)`);
  }
  if ((await db.messPlan.count()) === 0) {
    await db.messPlan.createMany({
      data: [
        { name: "Tiffin coupons", description: "Breakfast coupons. Valid 30 + 7 days.", meals: ["BREAKFAST"], durationDays: 30, sortOrder: 0 },
        { name: "Meal (Uta) coupons", description: "Lunch & dinner coupons. Valid 30 + 7 days.", meals: ["LUNCH", "DINNER"], durationDays: 30, sortOrder: 1 },
      ],
    });
    console.log("• mess plans: Tiffin & Meal (Uta) coupons — prices left for the owner");
  }
}

async function main() {
  console.log("Seeding BK's Kitchen…");
  await settings();
  await owner();
  await lookups();
  await menu();
  await gallery();
  await staff();
  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
