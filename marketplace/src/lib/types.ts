export const CATEGORIES = [
  { id: "textiles", label: "Textiles", cover: "c101" },
  { id: "footwear", label: "Footwear", cover: "x5" },
  { id: "metal", label: "Metalwork", cover: "c139" },
  { id: "pottery", label: "Pottery", cover: "c064" },
  { id: "painting", label: "Paintings", cover: "c029" },
  { id: "toys", label: "Toys", cover: "c061" },
  { id: "jewellery", label: "Jewellery", cover: "c160" },
  { id: "home", label: "Baskets & home", cover: "c143" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"] | "other";

export type Maker = {
  slug: string;
  name: string;
  craft: string;
  place: string;
  state: string;
  years?: number | null;
  story?: string | null;
  demo: boolean;
};

/** One thing for sale. `demo` pieces ship with this app; the rest come from
    the HaatSetu studio, where a maker said yes to listing them. */
export type Piece = {
  id: string;
  title: string;
  blurb: string;
  craft: string;
  category: CategoryId;
  material: string;
  size?: string;
  price: number;
  hours?: number | null;
  stock: number;
  /** The maker never gave a count, so `stock` is only the most one order may ask for. */
  stockUnknown?: boolean;
  madeToOrder: boolean;
  images: string[];
  thumb: string;
  maker: Maker;
  hasPassport: boolean;
  demo: boolean;
  createdAt?: string;
};

export type Address = {
  id: string;
  name: string;
  phone: string;
  pin: string;
  house: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  kind: "Home" | "Work" | "Other";
};

export type OrderLine = {
  id: string;
  title: string;
  thumb: string;
  price: number;
  qty: number;
  makerName: string;
  demo: boolean;
};

export type Order = {
  id: string;
  at: string;
  name: string;
  city: string;
  pincode: string;
  pay: "upi" | "cod";
  lines: OrderLine[];
};
