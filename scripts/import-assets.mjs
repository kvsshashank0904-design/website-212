// One-off: copies the owner's supplied assets into ./assets/originals with clean
// names, and writes ./assets/catalogue.json (used by prisma/seed.ts).
//
//   node scripts/import-assets.mjs "<path to 'To Website' folder>" "<path to previous bk-stores/public/assets/original>"
//
// Originals are copied byte-for-byte (never modified). The seed later produces
// optimised web versions through the app's storage driver.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = process.argv[2];
const REAL = process.argv[3];
if (!SRC || !fs.existsSync(SRC)) {
  console.error("Pass the path to the 'To Website' folder as the first argument.");
  process.exit(1);
}
const OUT = path.resolve("assets/originals");

/** [sourceRelativePath, destRelativePath, meta] */
const map = [
  // Brand
  ["Logo new Final Png.png", "brand/bks-kitchen-logo.png", { kind: "brand", note: "Primary logo (transparent PNG, 3000×3000)" }],
  ["Visiting Card/Visiting Card 1.jpg", "brand/visiting-card-bks-kitchen.jpg", { kind: "reference", note: "BK's Kitchen card — Basavaraj Dhavaleshwar, 9738118234 / 8904434195" }],
  ["Visiting Card/Visiting Card 2.jpg", "brand/visiting-card-bks-hotel.jpg", { kind: "reference", note: "BK's Hotel card — Shivakumar Dhavaleshwar, 8970095848, PG/mess amenities" }],
  ["PG Pamphlets copy.jpg", "brand/pg-mess-pamphlet.jpg", { kind: "reference", note: "PG for boys & girls + students mess, facilities list" }],
  ["Mesh 1 copy 2 copy.jpg", "brand/home-delivery-banner.jpg", { kind: "reference", note: "Home delivery banner" }],
  ["Menu New/Final/Pad 1.jpg", "brand/menu-cover-mission.jpg", { kind: "reference", note: "Menu cover with mission statement" }],
  ["Menu New/Final/Pad 2.jpg", "brand/thank-you-card.jpg", { kind: "reference", note: "Thank-you card: Google rating QR, Instagram @bk_kitchen_dharwad" }],
  ["FSSAI copy.jpg", "brand/fssai-certificate.jpg", { kind: "private", note: "FSSAI reg. 21226200000056 — contains a personal photo; do NOT publish the image" }],
  ["COUPON/Back.jpg", "mess/coupon-rules.jpg", { kind: "reference", note: "Mess coupon rules + timings (Kannada)" }],
  ["COUPON/Front.jpg", "mess/coupon-front.jpg", { kind: "reference" }],
  ["COUPON/Tiffin 30.jpg", "mess/coupon-tiffin.jpg", { kind: "reference" }],
  ["COUPON/Uta 56.jpg", "mess/coupon-meal.jpg", { kind: "reference" }],
  ["COUPON/Sticker.jpg", "brand/sticker-thank-you.jpg", { kind: "reference" }],
  ["24x36 Vinyl Final.jpg", "people/chef-basavaraj-poster.jpg", { kind: "reference", note: "'Respect the chef' poster — Er. Basavaraj" }],
  // Menu pages (latest menu, Nov 2026)
  ...Array.from({ length: 18 }, (_, i) => {
    const n = String(i + 1).padStart(3, "0");
    return [`Menu New/Final/Page_${n}.jpg`, `menu-pages/page-${n}.jpg`, { kind: "menu-page" }];
  }),
  ["BK,S Menu copy.jpg", "menu-pages/old-board-menu.jpg", { kind: "menu-page", note: "OLDER price board — superseded by menu-pages/page-*" }],
  ["BK,S Menu Veg copy.jpg", "menu-pages/old-board-menu-veg.jpg", { kind: "menu-page", note: "OLDER price board — superseded" }],
  // Dish photographs supplied by the owner
  ["Foods/Biriyani.jpeg", "dishes/veg-donne-biryani.jpg", { kind: "dish", dish: "veg-donne-biryani" }],
  ["Foods/Donne egg briyani.jpg", "dishes/egg-donne-biryani.jpg", { kind: "dish", dish: "egg-donne-biryani" }],
  ["Foods/Egg Biryani.jpg", "dishes/egg-biryani-pot.jpg", { kind: "dish", dish: "category:bks-special-biryani" }],
  ["Foods/Egg Curry.jpg", "dishes/egg-curry.jpg", { kind: "dish", dish: "egg-curry" }],
  ["Foods/French Fries.jpeg", "dishes/finger-chips.jpg", { kind: "dish", dish: "finger-chips" }],
  ["Foods/Half Boiled.jpeg", "dishes/egg-fried-rice.jpg", { kind: "dish", dish: "egg-fried-rice" }],
  ["Foods/Hibachi Noodles_ Your Guide To Delicious Campfire Cooking.jpg", "dishes/veg-noodles.jpg", { kind: "dish", dish: "veg-noodles" }],
  ["Foods/Momos.jpeg", "dishes/veg-momos-steam.jpg", { kind: "dish", dish: "veg-momos-steam" }],
  ["Foods/Momos1.jpeg", "dishes/special-c-momos.jpg", { kind: "dish", dish: "special-c-momos" }],
  ["Foods/Omlet.jpg", "dishes/egg-omlet.jpg", { kind: "dish", dish: "egg-omelette" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.23 PM.jpg", "dishes/girmit.jpg", { kind: "dish", dish: "bk-spl-girimit" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.23 PM (1).jpg", "dishes/schezwan-noodles.jpg", { kind: "dish", dish: "schezwan-noodles" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.23 PM (2).jpg", "dishes/onion-pakoda.jpg", { kind: "dish", dish: "onion-pakoda" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.23 PM (3).jpg", "dishes/hong-kong-noodles.jpg", { kind: "dish", dish: "hong-kong-noodles" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM.jpg", "dishes/vada-pav-2.jpg", { kind: "gallery" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM (1).jpg", "dishes/tatte-idli.jpg", { kind: "dish", dish: "tatte-idli" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM (2).jpg", "dishes/idli.jpg", { kind: "dish", dish: "idli" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM (3).jpg", "dishes/ginger-tea.jpg", { kind: "dish", dish: "special-ginger-tea" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM (5).jpg", "dishes/masala-dosa.jpg", { kind: "dish", dish: "masala-dosa" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.24 PM (8).jpg", "dishes/uttappa.jpg", { kind: "dish", dish: "uttappa-onion-dosa" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.25 PM.jpg", "dishes/pulao.jpg", { kind: "dish", dish: "pulao" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.25 PM (10).jpg", "dishes/pav-bhaji-2.jpg", { kind: "gallery" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.25 PM (9).jpg", "dishes/kanda-bajji.jpg", { kind: "dish", dish: "kanda-bajji" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.53.26 PM.jpg", "dishes/veg-rolls.jpg", { kind: "dish", dish: "veg-rolls" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.54.45 PM (1).jpg", "dishes/veg-fried-rice.jpg", { kind: "dish", dish: "veg-fried-rice" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.54.45 PM (2).jpg", "dishes/gobi-manchurian.jpg", { kind: "dish", dish: "gobi-manchurian" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 3.54.45 PM (3).jpg", "dishes/mix-veg-noodles.jpg", { kind: "dish", dish: "mix-veg-noodles" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.02 PM.jpg", "dishes/vada.jpg", { kind: "dish", dish: "vada" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.02 PM (1).jpg", "dishes/vada-pav.jpg", { kind: "dish", dish: "bk-spl-vada-pav" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.03 PM.jpg", "dishes/avalakki.jpg", { kind: "dish", dish: "avalakki-puha" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.03 PM (1).jpg", "dishes/veg-maggie.jpg", { kind: "dish", dish: "veg-maggie" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.03 PM (2).jpg", "dishes/paneer-cheese-momos-steam.jpg", { kind: "dish", dish: "paneer-cheese-momos-steam" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.04 PM.jpg", "dishes/uppittu.jpg", { kind: "dish", dish: "uppittu" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.00.04 PM (1).jpg", "dishes/benne-dosa.jpg", { kind: "dish", dish: "benne-dosa" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.37 PM.jpg", "dishes/dal-fry.jpg", { kind: "dish", dish: "dal-fry" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.37 PM (1).jpg", "dishes/veg-thali.jpg", { kind: "dish", dish: "veg-thali" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.38 PM.jpg", "dishes/pav-bhaji.jpg", { kind: "dish", dish: "mumbai-spl-pav-bhaji" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.38 PM (1).jpg", "dishes/veg-momos-fried.jpg", { kind: "dish", dish: "veg-momos-fried" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.38 PM (2).jpg", "dishes/momos-chilli-splash.jpg", { kind: "gallery" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.39 PM.jpg", "dishes/puri-chole.jpg", { kind: "gallery" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.39 PM (1).jpg", "dishes/puri.jpg", { kind: "dish", dish: "puri" }],
  ["BKs Hotel/WhatsApp Image 2026-01-23 at 4.08.40 PM.jpg", "dishes/mirchi-bajji.jpg", { kind: "dish", dish: "mirchi-bajji" }],
];

// Real photographs of the premises (from the owner's WhatsApp export used in the previous build)
const realMap = REAL && fs.existsSync(REAL)
  ? [
      ["WhatsApp Image 2026-11-13 at 1.02.38 PM.jpeg", "premises/kitchen-dining.jpg", { kind: "premises", gallery: "INTERIOR", caption: "BK's Kitchen dining room" }],
      ["WhatsApp Image 2026-11-13 at 1.02.39 PM.jpeg", "premises/kitchen-dining-2.jpg", { kind: "premises", gallery: "INTERIOR", caption: "Warm yellow walls, wooden tables" }],
      ["WhatsApp Image 2026-11-13 at 1.02.38 PM (1).jpeg", "premises/kitchen-counter.jpg", { kind: "premises", gallery: "INTERIOR", caption: "Billing counter" }],
      ["WhatsApp Image 2026-11-13 at 1.02.39 PM (1).jpeg", "premises/kitchen-exterior.jpg", { kind: "premises", gallery: "EXTERIOR", caption: "BK's Kitchen entrance" }],
      ["WhatsApp Image 2026-11-13 at 1.02.44 PM (1).jpeg", "premises/hotel-corner.jpg", { kind: "premises", gallery: "EXTERIOR", caption: "BK's Hotel corner" }],
      ["WhatsApp Image 2026-11-13 at 1.02.45 PM.jpeg", "premises/hotel-signboard.jpg", { kind: "premises", gallery: "EXTERIOR", caption: "BK's Hotel signboard" }],
      ["WhatsApp Image 2026-11-13 at 1.02.45 PM (1).jpeg", "premises/hotel-store-front.jpg", { kind: "premises", gallery: "EXTERIOR", caption: "Catering & mess counter" }],
      ["WhatsApp Image 2026-11-13 at 1.02.45 PM (2).jpeg", "premises/building.jpg", { kind: "premises", gallery: "EXTERIOR", caption: "The building" }],
      ["WhatsApp Image 2026-11-13 at 1.02.42 PM.jpeg", "premises/hotel-entrance.jpg", { kind: "premises", gallery: "INTERIOR", caption: "BK's Hotel, inside" }],
      // 1.02.43 PM.jpeg and 1.02.44 PM.jpeg are NOT imported: customers' faces are identifiable.
    ]
  : [];

const catalogue = [];
function copy(srcRoot, [rel, dest, meta]) {
  const from = path.join(srcRoot, rel);
  const to = path.join(OUT, dest);
  if (!fs.existsSync(from)) {
    console.warn("missing:", rel);
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  catalogue.push({ file: dest, source: rel, bytes: fs.statSync(to).size, ...meta });
}
map.forEach((m) => copy(SRC, m));
realMap.forEach((m) => copy(REAL, m));

// Derived (not an original): a portrait crop of the chef from the poster, for the team section.
const poster = path.join(SRC, "24x36 Vinyl Final.jpg");
if (fs.existsSync(poster)) {
  const to = path.join(OUT, "people/chef-basavaraj-portrait.jpg");
  await sharp(poster, { limitInputPixels: false })
    .extract({ left: 2090, top: 590, width: 1450, height: 1812 })
    .resize({ width: 1200 })
    .jpeg({ quality: 88 })
    .toFile(to);
  catalogue.push({ file: "people/chef-basavaraj-portrait.jpg", source: "24x36 Vinyl Final.jpg (cropped)", kind: "staff", derived: true });
}

fs.writeFileSync(path.resolve("assets/catalogue.json"), JSON.stringify(catalogue, null, 2));
console.log(`copied ${catalogue.length} files into ${OUT}`);
