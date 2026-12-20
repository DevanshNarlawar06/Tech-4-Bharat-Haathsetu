import "server-only";

import type { CategoryId, Piece } from "./types";

/* The HaatSetu API, called from our server only. The browser never talks to
   it, so the API needs no CORS entry for this site. */
const API = (process.env.HAATSETU_API_URL || "https://haatsetu-api-oop4.onrender.com/api/v1").replace(/\/$/, "");

const STATES: Record<string, string> = {
  AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CG: "Chhattisgarh", CT: "Chhattisgarh",
  DL: "Delhi", GA: "Goa", GJ: "Gujarat", HP: "Himachal Pradesh", HR: "Haryana", JH: "Jharkhand", JK: "Jammu & Kashmir",
  KA: "Karnataka", KL: "Kerala", LA: "Ladakh", MH: "Maharashtra", ML: "Meghalaya", MN: "Manipur", MP: "Madhya Pradesh",
  MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", OR: "Odisha", PB: "Punjab", RJ: "Rajasthan", SK: "Sikkim", TG: "Telangana",
  TN: "Tamil Nadu", TR: "Tripura", TS: "Telangana", UK: "Uttarakhand", UP: "Uttar Pradesh", UT: "Uttarakhand", WB: "West Bengal",
};

const CATEGORY: Record<string, CategoryId> = {
  textiles: "textiles",
  pottery: "pottery",
  jewellery: "jewellery",
  woodwork: "home",
  metalwork: "metal",
  painting: "painting",
  bamboo_cane: "home",
  home_goods: "home",
};

export type CatalogItem = {
  id: string;
  title_en: string | null;
  title_hi: string | null;
  description_en: string | null;
  description_hi: string | null;
  category: string | null;
  material: string | null;
  technique: string | null;
  state_code: string | null;
  price: number | null;
  stock_quantity: number | null;
  is_made_to_order: boolean | null;
  hours_of_work?: number | null;
  has_passport?: boolean;
  artisan: {
    id: string;
    name: string;
    slug?: string | null;
    village?: string | null;
    district?: string | null;
    state_code?: string | null;
    craft?: string | null;
    years_experience?: number | null;
    story_en?: string | null;
  };
  primary_image_url: string | null;
  images: { original_url: string | null; enhanced_url: string | null }[];
  created_at: string;
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A published listing as the shop shows it, or null if it cannot be sold. */
export function toPiece(p: CatalogItem): Piece | null {
  const name = p.title_en || p.title_hi;
  if (!name || !p.price) return null;
  const images = p.images.map((i) => i.enhanced_url || i.original_url).filter((u): u is string => !!u);
  const craft = p.technique || p.artisan.craft || "Handmade";
  const worn = p.category === "leather" && /chappal|jutti|sandal|shoe|mojari|slipper/i.test(`${name} ${craft}`);
  return {
    id: p.id,
    title: name,
    blurb: p.description_en || p.description_hi || "",
    craft: capital(craft),
    category: worn ? "footwear" : (CATEGORY[p.category ?? ""] ?? "other"),
    material: p.material || "",
    price: p.price,
    hours: p.hours_of_work ?? null,
    // The studio does not ask for a count yet, so 0 means "not told". A piece
    // that is gone is archived, and then the catalogue no longer lists it.
    stock: p.stock_quantity || 5,
    stockUnknown: !p.stock_quantity,
    madeToOrder: !!p.is_made_to_order,
    images,
    thumb: images[0] || p.primary_image_url || "",
    hasPassport: !!p.has_passport,
    demo: false,
    createdAt: p.created_at,
    maker: {
      slug: p.artisan.slug || p.artisan.id,
      name: p.artisan.name,
      craft: capital(p.artisan.craft || craft),
      place: p.artisan.village || p.artisan.district || "",
      state: STATES[(p.artisan.state_code || p.state_code || "").toUpperCase()] ?? "",
      years: p.artisan.years_experience,
      story: p.artisan.story_en,
      demo: false,
    },
  };
}

export const upstream = (path: string, init?: RequestInit) =>
  fetch(`${API}${path}`, { cache: "no-store", ...init, signal: AbortSignal.timeout(55_000) });
