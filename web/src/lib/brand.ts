/**
 * The product's name and fixed copy. A rename is a one-file change.
 * See /BRAND.md for the reasoning behind the name, mark, colours and voice.
 */
export const BRAND = {
  name: "HaatSetu",
  nameHi: "हाटसेतु",
  /** Short promise, used in titles and the landing hero. */
  headline: "Handmade, from the heart. Sold by the maker.",
  headlineHi: "हाथ से, दिल से। सीधा बाज़ार तक।",
  tagline: "From the village haat to every market",
  taglineHi: "गाँव के हाट से हर बाज़ार तक",
  description:
    "Artisans speak about their work and HaatSetu turns it into a listing, a fair price and a signed Craft Passport that any buyer can check. Nothing goes out without the maker's yes.",
  console: "Rural Livelihoods Programme Console",
  /** The marketplace (marketplace/). Pieces on a maker's page are sold there too. */
  bazaar: "https://haatsetu-bazaar.vercel.app",
  repo: "https://github.com/DevanshNarlawar06/Avishkaar-Haatsetu",
  apk: "https://github.com/DevanshNarlawar06/Avishkaar-Haatsetu/raw/main/submission/HaatSetu.apk",
} as const;

/** Brand colours, for places CSS variables cannot reach (SVG files, meta tags). */
export const COLORS = {
  clay: "#C2491A",
  clayBright: "#EE7A3C",
  kattha: "#5A1E14",
  ink: "#2A1611",
  haldi: "#E9A23B",
  gold: "#F3D9A4",
  sage: "#3F6B45",
  paper: "#FBF7F2",
} as const;
