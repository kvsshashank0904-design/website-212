# Asset catalogue

Source: the owner's folder `Desktop/website/To Website` (201 files, 3.1 GB) plus the real premises photos from the previous build (`bk-stores/public/assets/original`).
Note: the attached `iLoveZIP_Create.zip` was only 120 bytes and contained an empty `To Website/` folder — the real files were found on disk at `Desktop/website/To Website`.

`node scripts/import-assets.mjs "<To Website>" "<bk-stores original>"` copies the files listed below **unchanged** into `assets/originals/` with clean names and writes `assets/catalogue.json`. The seed then creates optimised web versions through the app's storage, so every photo is editable/replaceable in the dashboard.

## Identity found in the files

| Item | Value | Source |
|---|---|---|
| Brand | BK Stores presents **BK's Kitchen** (Family Restaurant) & **BK's Hotel** | Visiting cards, pamphlet |
| Logo | Round orange badge “BK's Kitchen 1993” with chef hat & spatulas | `Logo new Final Png.png` (3000×3000, transparent) |
| Founded | 1993 (on the logo) | Logo |
| Phones | 9738118234 (BK's Kitchen, WhatsApp), 8970095848 (BK's Hotel), 8904434195 | Cards, menu cover, thank-you card |
| Address | Behind JSS College, Near Hanuman Temple, Yalakki Shettar Colony, Dharwad 580004 | Visiting cards |
| Instagram | @bk_kitchen_dharwad | Thank-you card |
| Google rating link | QR on the thank-you card → `https://q.me-qr.com/f28rbiey` | Decoded from `Pad 2.jpg` |
| FSSAI reg. no. | 21226200000056 | FSSAI certificate |
| Mission | “…healthy, tasty, high quality food made with fresh ingredients…” | Menu cover (`Pad 1.jpg`) |
| Promise | No soda · No Ajinomoto · No colour | Older menu board |
| Mess timings & rules | Tiffin 7:30–10, lunch 12:30–3, dinner 7:30–9:30; coupons valid 30+7 days; no refunds | `COUPON/Back.jpg` (Kannada) |
| PG facilities | Home-made food, RO water, newspaper, CCTV & Wi-Fi, hot water, lockers, 24×7 security, study table, cleaning, attached bathrooms, new beds, dining hall | PG pamphlet, BK's Hotel card |
| People | Er. Basavaraj Dhavaleshwar (chef, BK's Kitchen), Shivakumar Dhavaleshwar (BK's Hotel) | Cards, chef poster |

## Where each asset is used

| Asset (in `assets/originals/`) | Used for |
|---|---|
| `brand/bks-kitchen-logo.png` | Header, footer, favicon, app icon, OG image, hero seal, dashboard |
| `menu-pages/page-002…018.jpg` | Source of all 205 dishes & prices (`prisma/menu-data.ts`) |
| `menu-pages/page-001.jpg`, `people/chef-basavaraj-poster.jpg` | Chef portrait crop `people/chef-basavaraj-portrait.jpg` → team section |
| `dishes/*.jpg` (37 matched) | Menu item photos (matched by dish; see `assets/catalogue.json`) and category covers |
| `dishes/*` marked `gallery` | Extra gallery photos |
| `premises/*.jpg` (9 real photos) | Story section, Mess & PG section, gallery (interior / outside) |
| `brand/*` cards, pamphlets, thank-you card, `mess/*` coupons | Reference for text content (not displayed) |
| `brand/fssai-certificate.jpg` | **Not published** (contains a personal photo) — only the registration number is shown |

## Deliberately not used

| File(s) | Reason |
|---|---|
| `BKs Hotel/…3.53.25 PM (8).jpg` (fries) | Carries a **Shutterstock watermark** — not licensed for use |
| `Foods/Sandwitch.jpeg` | Shows meat on a menu that is vegetarian for sandwiches — would mislead |
| `BKs Hotel/…3.54.45 PM.jpg` (samosa) | Not on the current menu |
| Duplicate `.jpeg` copies in `BKs Hotel/` | Identical to the `.jpg` versions |
| `Frames_Final/*` (12 décor prints) | Wall art for the premises, not food or brand photography |
| `Prints/*`, vinyl banners, standee, `Banner 4x3`, `20x30` | Large print files (up to 28 800 px) of signage already represented by the logo and menu |
| `*.psd` (≈2.6 GB) | Photoshop sources — kept in the owner's folder, not needed by the website |
| `BK,S Menu copy.jpg`, `BK,S Menu Veg copy.jpg` | **Older** price boards (copied for reference only); the Nov 2026 printed menu is used |
| WhatsApp photos with identifiable customers (`1.02.43 PM.jpeg`, `1.02.44 PM.jpeg`) | Need the customers' consent |

## ⚠️ Licensing note for the owner

Most dish photographs supplied in `BKs Hotel/` and `Foods/` appear to be **stock / internet images** collected for the printed menu, not photos of BK's own food. They are used because they were supplied as business assets, but their licence is unknown. Replacing them with real photos of BK's dishes (phone photos in daylight work well) is recommended — upload them in **Dashboard → Menu → edit dish → Photo**. The 9 premises photos and the logo are the owner's own.
