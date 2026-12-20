import type { CategoryId, Maker, Piece } from "../lib/types.ts";

/* The demo shop: made-up makers and made-up pieces, so the marketplace is not
   empty before real makers publish. The shop does not label them;
   the launch screen after Pay says the whole shop is a demo.
   The photos are real craft photos from Wikimedia Commons (credits.json). */

const m = (slug: string, name: string, craft: string, place: string, state: string, years: number, story: string): Maker => ({
  slug, name, craft, place, state, years, story, demo: true,
});

export const DEMO_MAKERS: Maker[] = [
  m("sunanda-kolhapur", "Sunanda Kamble", "Kolhapuri chappals", "Kolhapur", "Maharashtra", 24, "I cut, braid and stitch every pair at home. The leather is soaked overnight and the sole is stitched by hand, so it softens to your foot."),
  m("lakshmi-srikalahasti", "Lakshmi Prasad", "Kalamkari", "Srikalahasti", "Andhra Pradesh", 18, "I draw with a bamboo pen dipped in iron and jaggery ink. Each colour is a separate wash and a separate day of drying."),
  m("budhram-kondagaon", "Budhram Baghel", "Dhokra metal casting", "Kondagaon", "Chhattisgarh", 30, "We shape each figure in wax thread and cast it once. The mould is broken to take it out, so no two are the same."),
  m("imran-bidar", "Imran Qadri", "Bidriware", "Bidar", "Karnataka", 21, "I cut the pattern into dark metal and hammer silver wire into it. The black comes last, from the soil of the old fort."),
  m("gopal-raghurajpur", "Gopal Mahapatra", "Pattachitra", "Raghurajpur", "Odisha", 26, "My cloth is stiffened with tamarind and chalk, and my colours are ground from stone and shell."),
  m("harpreet-patiala", "Harpreet Kaur", "Phulkari and juttis", "Patiala", "Punjab", 15, "Phulkari is stitched from the back of the cloth. You only see the flower when you turn it over."),
  m("naseem-jaipur", "Naseem Bano", "Blue pottery and lac", "Jaipur", "Rajasthan", 19, "There is no clay in blue pottery. It is quartz and glass, painted before it is fired, and the blue shows only afterwards."),
  m("venkat-kondapalli", "Venkat Rao", "Kondapalli toys", "Kondapalli", "Andhra Pradesh", 22, "I carve soft poniki wood and join the parts with tamarind paste. My family paints, all at one table."),
  m("shabana-bhuj", "Shabana Khatri", "Kutch embroidery and bandhani", "Bhuj", "Gujarat", 20, "I tie each dot with thread before dyeing. A full dupatta has thousands of knots."),
  m("ghulam-srinagar", "Ghulam Dar", "Pashmina", "Srinagar", "Jammu & Kashmir", 33, "The yarn is spun by hand at home and woven on a wooden loom. The needlework takes a whole winter."),
  m("anjali-nalbari", "Anjali Das", "Bamboo and cane", "Nalbari", "Assam", 12, "I split the bamboo the morning it is cut, while it still bends. A good basket lasts ten harvests."),
  m("murugan-kumbakonam", "Murugan Achari", "Brass and bronze", "Kumbakonam", "Tamil Nadu", 28, "We cast in river sand from the Kaveri, then file and polish by hand until the lamp holds the light."),
  m("mita-bankura", "Mita Kumbhakar", "Terracotta and kantha", "Bankura", "West Bengal", 17, "The horse is made in six parts on the wheel and joined while damp. In the rains, when clay will not dry, we stitch kantha."),
  m("rashid-varanasi", "Rashid Ansari", "Banarasi weaving", "Varanasi", "Uttar Pradesh", 25, "Two of us sit at one loom. On a good day we weave five inches."),
  m("savita-palghar", "Savita Vartha", "Warli painting", "Palghar", "Maharashtra", 14, "I paint with rice paste and a chewed bamboo stick. The circle is our harvest dance."),
];

type Row = [
  id: string, photos: string, maker: string, title: string, craft: string, category: CategoryId,
  price: number, hours: number, materialCost: number, material: string, size: string, stock: number, blurb: string,
];

const ROWS: Row[] = [
  ["tassel-kolhapuri", "x4", "sunanda-kolhapur", "Tasselled Kolhapuri", "Kolhapuri chappal", "footwear", 2450, 16, 620, "Vegetable-tanned leather", "UK 4 to 10", 6, "Deep red leather with braided straps and a hand-knotted tassel over the instep."],
  ["classic-kolhapuri", "x5", "sunanda-kolhapur", "Classic braided Kolhapuri", "Kolhapuri chappal", "footwear", 1890, 12, 540, "Vegetable-tanned leather", "UK 4 to 11", 9, "The everyday pair. Fine braiding across the foot and a stitched toe loop."],
  ["pompom-kolhapuri", "x6", "sunanda-kolhapur", "Red pom-pom Kolhapuri", "Kolhapuri chappal", "footwear", 2290, 15, 600, "Leather, zari thread, wool", "UK 4 to 9", 4, "Zari-worked strap with a bright red pom-pom, as worn at weddings."],
  ["tan-kolhapuri", "x7", "sunanda-kolhapur", "Tan winged Kolhapuri", "Kolhapuri chappal", "footwear", 2050, 14, 560, "Vegetable-tanned leather", "UK 5 to 11", 5, "Natural tan leather with the old winged sides and a punched sole."],
  ["brass-kolhapuri", "x8", "sunanda-kolhapur", "Brass-stud Kolhapuri", "Kolhapuri chappal", "footwear", 2680, 18, 690, "Leather, brass studs", "UK 4 to 10", 3, "Rows of brass studs follow the edge, with a cut-leather flower on the strap."],
  ["market-kolhapuri", "c078,c077", "sunanda-kolhapur", "Everyday Kolhapuri, your pick of tan", "Kolhapuri chappal", "footwear", 1150, 7, 380, "Vegetable-tanned leather", "UK 3 to 11", 24, "Simple, hard-wearing pairs from the weekly market. Tell the maker which shade you like."],
  ["flower-slides", "c080", "sunanda-kolhapur", "Embroidered sky-blue slides", "Kolhapuri chappal", "footwear", 1690, 11, 460, "Leather sole, embroidered cloth", "UK 3 to 8", 7, "A light pair with flowers embroidered on pale blue."],

  ["bird-kalamkari", "c002", "lakshmi-srikalahasti", "Resting bird kalamkari", "Kalamkari", "textiles", 6800, 60, 900, "Cotton, natural dyes", "90 × 110 cm", 1, "A bird among lotus and vine, drawn freehand with a bamboo pen."],
  ["peacock-kalamkari", "c006", "lakshmi-srikalahasti", "Peacock and vine panel", "Kalamkari", "textiles", 7400, 66, 980, "Cotton, natural dyes", "90 × 180 cm", 1, "A peacock under a flowering vine on undyed cloth. Hangs well or drapes as a dupatta."],

  ["dhokra-deer", "c139", "budhram-kondagaon", "Dhokra deer", "Dhokra", "metal", 2350, 18, 650, "Bell metal", "14 cm tall", 5, "A seated deer in coiled wax-thread texture, cast once in a broken mould."],
  ["dhokra-band", "c141", "budhram-kondagaon", "Village musicians, set of three", "Dhokra", "metal", 5600, 46, 1500, "Bell metal", "20 cm tall", 2, "Drummer, flautist and singer, sitting the way they sit at a Bastar wedding."],
  ["dhokra-bull", "c013", "budhram-kondagaon", "Little bull", "Dhokra", "metal", 980, 7, 280, "Bell metal", "7 cm tall", 14, "A palm-sized bull with a rough, warm finish. Good on a desk."],
  ["dhokra-dancers", "c016", "budhram-kondagaon", "Dancing pair in a frame", "Dhokra", "metal", 4200, 34, 1150, "Bell metal", "28 × 32 cm", 2, "Two dancers holding hands, cast with their own frame. Hangs on one nail."],

  ["bidri-vase", "c021", "imran-bidar", "Flowering plant bidri base", "Bidriware", "metal", 9800, 80, 2600, "Zinc alloy, silver inlay", "18 cm tall", 1, "Silver poppies climb a soft black bell. Every petal is hammered in by hand."],
  ["bidri-ewer", "c023", "imran-bidar", "Long-necked bidri ewer", "Bidriware", "metal", 12500, 104, 3200, "Zinc alloy, silver inlay", "34 cm tall", 1, "A curved spout, a fine neck and a net of silver all the way round."],
  ["bidri-pair", "c017", "imran-bidar", "Bidri bottle and ewer", "Bidriware", "metal", 17900, 150, 4800, "Zinc alloy, silver inlay", "24 and 34 cm tall", 1, "A matched pair in the same net pattern, made together from one casting day."],

  ["patta-procession", "c026", "gopal-raghurajpur", "Krishna's procession, scroll", "Pattachitra", "painting", 8600, 78, 900, "Treated cloth, stone colours", "60 × 90 cm", 1, "Cows, companions and a forest canopy, told in bands from top to bottom."],
  ["patta-circle", "c029", "gopal-raghurajpur", "Krishna with the gopis", "Pattachitra", "painting", 5400, 48, 620, "Treated cloth, stone colours", "45 × 45 cm", 2, "A round scene in red, yellow and indigo with a fine lotus border."],
  ["warli-dance", "c033", "savita-palghar", "Tarpa dance in a circle", "Warli", "painting", 1950, 16, 260, "Rice paste on earth-coated cloth", "40 × 40 cm", 4, "The harvest dance, all triangles and held hands, in white on mud brown."],

  ["phulkari-shawl", "c046,c048,c044", "harpreet-patiala", "Phulkari shawl in red and teal", "Phulkari", "textiles", 4950, 44, 700, "Cotton, silk floss, mirrors", "100 × 220 cm", 2, "Dense teal and violet floss on red, with small mirrors at the joins."],
  ["velvet-jutti", "c157", "harpreet-patiala", "Black velvet jutti", "Punjabi jutti", "footwear", 1780, 12, 480, "Velvet, leather sole, zari", "UK 3 to 8", 8, "Soft black velvet with zari flowers and a cushioned inside."],
  ["mustard-jutti", "c151", "harpreet-patiala", "Mustard curled-toe jutti", "Punjabi jutti", "footwear", 1650, 11, 450, "Leather, cotton thread", "UK 5 to 10", 6, "A curled toe, pink lining and black cutwork on mustard."],
  ["folk-jutti", "c154", "harpreet-patiala", "Folk embroidered jutti", "Punjabi jutti", "footwear", 2200, 16, 520, "Leather, wool thread", "UK 4 to 9", 3, "Wool embroidery on top, and a pattern of brass pins under the sole that only you know about."],

  ["blue-portrait-vase", "c064", "naseem-jaipur", "Raja-rani blue vase", "Blue pottery", "pottery", 3600, 26, 900, "Quartz, glass, cobalt oxide", "30 cm tall", 2, "A painted portrait among blue leaves, on a round-shouldered vase."],
  ["blue-garden-vase", "c065", "naseem-jaipur", "Garden scene vase", "Blue pottery", "pottery", 3950, 30, 950, "Quartz, glass, mineral colours", "34 cm tall", 1, "Tiny flowers all over, opening on to a garden scene in yellow and green."],
  ["leaf-handle-vase", "c066", "naseem-jaipur", "Leaf-handled vase", "Blue pottery", "pottery", 1850, 13, 480, "Quartz, glass, mineral colours", "16 cm tall", 5, "A small honey-coloured vase with leaf handles and painted domes."],
  ["lac-bangles", "c160", "naseem-jaipur", "Lac bangles, set of four", "Lac work", "jewellery", 640, 4, 190, "Natural lac, glass beads", "2.4 to 2.8", 30, "Twisted and beaded over a small coal fire. Tell the maker your size and colours."],
  ["meena-pendant", "c173", "naseem-jaipur", "Openwork flower pendant", "Meenakari", "jewellery", 3250, 20, 1400, "Silver, enamel", "4 cm across", 3, "A cut silver flower with green and blue enamel in the petals, on a chain."],

  ["procession-toy", "c058", "venkat-kondapalli", "Royal procession set", "Kondapalli toys", "toys", 2850, 24, 420, "Poniki wood, enamel paint", "32 cm long", 3, "A palanquin, a guard and a rider in a fine turban, on one base."],
  ["bride-groom-toy", "c061", "venkat-kondapalli", "Bride and groom", "Kondapalli toys", "toys", 1250, 10, 220, "Poniki wood, enamel paint", "15 cm tall", 10, "A pair in blue and gold, given at weddings for good luck."],
  ["village-toys", "c063", "venkat-kondapalli", "Village people, set of six", "Kondapalli toys", "toys", 2100, 18, 340, "Poniki wood, enamel paint", "10 cm tall", 7, "A drummer, a guard, a potter and their neighbours. Sturdy enough to be played with."],
  ["deer-toy", "c057", "venkat-kondapalli", "Deer under the palms", "Kondapalli toys", "toys", 1480, 12, 260, "Poniki wood, enamel paint", "22 cm wide", 4, "Two spotted deer by a pond, with palms that lift out."],

  ["kutch-border", "c197", "shabana-bhuj", "Five-band Kutch panel", "Kutch embroidery", "textiles", 7900, 72, 950, "Cotton, silk thread, mirrors", "60 × 80 cm", 1, "Five borders in five stitches, with peacocks along the lowest one."],
  ["ahir-panel", "c198", "shabana-bhuj", "Ahir mirror-work hanging", "Kutch embroidery", "textiles", 6900, 62, 880, "Cotton, silk thread, mirrors", "45 × 110 cm", 1, "Close chain stitch around small round mirrors, with a wheel at the centre."],
  ["kutch-flowers", "c199", "shabana-bhuj", "Five flowers square", "Kutch embroidery", "textiles", 3100, 26, 480, "Cotton, thread, mirrors", "50 × 50 cm", 3, "Orange and lilac flowers on black. Frame it or make it a cushion."],
  ["kutch-cushion", "c203", "shabana-bhuj", "Black cushion cover", "Kutch embroidery", "home", 1350, 10, 280, "Cotton, thread", "40 × 40 cm", 9, "Feather stitch, woven squares and a few mirrors on plain black cotton."],
  ["kutch-red", "c204", "shabana-bhuj", "Red wedding cloth", "Kutch embroidery", "textiles", 9400, 86, 1200, "Satin, silk thread", "110 × 140 cm", 1, "Fine chain stitch on red with a round medallion, made the way wedding cloths are."],
  ["purple-bandhani", "c099", "shabana-bhuj", "Purple bandhani dupatta", "Bandhani", "textiles", 2600, 20, 520, "Cotton silk", "90 × 230 cm", 4, "Rows of tied leaves open out from the centre fold."],
  ["blue-bandhani", "c101", "shabana-bhuj", "Blue bandhani dupatta", "Bandhani", "textiles", 2250, 17, 450, "Soft cotton", "90 × 230 cm", 6, "Deep blue with white and yellow dots, still crinkled from the knots."],
  ["green-bandhani", "c102", "shabana-bhuj", "Bottle-green bandhani stole", "Bandhani", "textiles", 1980, 14, 430, "Chanderi silk cotton", "70 × 200 cm", 5, "Yellow tied dots between woven gold motifs."],

  ["elephant-pashmina", "c108", "ghulam-srinagar", "Elephant stole", "Pashmina", "textiles", 8900, 64, 2800, "Pashmina wool", "70 × 200 cm", 2, "A pink elephant in festival dress, woven on turquoise."],
  ["boteh-shawl", "c112,c113", "ghulam-srinagar", "Black shawl with flowering boteh", "Pashmina", "textiles", 24500, 240, 5200, "Pashmina wool, silk thread", "100 × 200 cm", 1, "Every flower is needle-worked by hand. A whole winter of evenings."],
  ["plain-pashmina", "x11", "ghulam-srinagar", "Plain pashmina in sunset shades", "Pashmina", "textiles", 5900, 36, 2500, "Pashmina wool", "70 × 200 cm", 8, "Light, warm and plain, with a hand-knotted fringe. Rust, orange or red."],

  ["duli-basket", "c143,c144", "anjali-nalbari", "Duli grain basket", "Bamboo weaving", "home", 1450, 12, 240, "Bamboo", "55 cm tall", 4, "Made to store seed paddy. Works just as well for blankets or laundry."],
  ["khorahi-basket", "c148", "anjali-nalbari", "Khorahi washing basket", "Bamboo weaving", "home", 720, 5, 140, "Smoked bamboo, cane", "38 cm wide", 12, "An open weave for rinsing rice and greens, darkened over the kitchen fire."],

  ["tall-lamp", "c091", "murugan-kumbakonam", "Kuthu vilakku, peacock top", "Brass casting", "metal", 4600, 28, 1900, "Brass", "45 cm tall", 3, "A standing lamp with five wicks and a pierced finial."],
  ["small-lakshmi-lamp", "c094", "murugan-kumbakonam", "Kamakshi lamp", "Brass casting", "metal", 1380, 9, 480, "Brass", "12 cm tall", 11, "A small house lamp with a leaf-shaped lip for the wick."],
  ["old-style-lamp", "c096", "murugan-kumbakonam", "Arched lamp with birds", "Brass casting", "metal", 6200, 42, 2200, "Bronze", "26 cm tall", 1, "Two birds under an arch, in the old temple style, with a dark finish."],
  ["copper-lamp", "x9", "murugan-kumbakonam", "Copper-tone Kamakshi lamp", "Brass casting", "metal", 1720, 12, 560, "Copper alloy", "14 cm tall", 6, "Two elephants and a deep bowl that burns through the evening."],
  ["arati-diya", "c097", "murugan-kumbakonam", "Five-flame arati diya", "Brass casting", "metal", 1190, 8, 390, "Brass", "18 cm long", 13, "Five small cups around one large one, with a flat handle that stays cool."],
  ["thali-set", "c205", "murugan-kumbakonam", "Brass thali set", "Brass casting", "home", 3850, 22, 1650, "Brass", "32 cm plate", 5, "Plate, tumbler, two bowls, a small pot and a spoon. Ages beautifully."],
  ["brass-paraat", "c207", "murugan-kumbakonam", "Hammered paraat", "Brass casting", "home", 2400, 13, 1050, "Brass", "40 cm wide", 4, "A wide kneading dish with every hammer mark left in."],

  ["bankura-horses", "c131", "mita-bankura", "Bankura horses, a pair", "Terracotta", "pottery", 1680, 13, 260, "Terracotta", "30 cm tall", 6, "Long necks, upright ears and a harness of small flowers."],
  ["clay-vase", "x10", "mita-bankura", "Unglazed flower vase", "Terracotta", "pottery", 690, 5, 110, "Terracotta", "18 cm tall", 16, "Thrown, dried in the shade and fired with straw. Good for dry stems."],
  ["kantha-lotus", "c116", "mita-bankura", "Lotus nakshi kantha", "Kantha", "textiles", 11800, 120, 900, "Old cotton saris, thread", "110 × 120 cm", 1, "A lotus at the centre, with horses, boats and fish around it, stitched through three layers."],
  ["kantha-story", "c118", "mita-bankura", "Story kantha", "Kantha", "textiles", 9200, 92, 820, "Old cotton saris, thread", "80 × 150 cm", 1, "Elephants, riders and trees of life, with patchwork squares between."],

  ["red-banarasi", "x1", "rashid-varanasi", "Red Banarasi with paisley pallu", "Banarasi brocade", "textiles", 18500, 150, 5600, "Silk, zari", "5.5 m, with blouse piece", 1, "Small gold dots on red silk, and a pallu of tall paisleys."],
  ["violet-banarasi", "x3", "rashid-varanasi", "Violet brocade length", "Banarasi brocade", "textiles", 15800, 128, 4900, "Silk, zari", "5 m", 1, "Round gold flowers in a net of vines on violet silk."],
];

export const WAGE_PER_HOUR = 60;
/* What each demo piece cost in materials. Only the floor test reads it: buyers
   are not shown how a price is made up, so it stays out of the pieces. */
export const DEMO_MATERIAL_COST = new Map(ROWS.map((r) => [r[0], r[8]]));
const makers = new Map(DEMO_MAKERS.map((x) => [x.slug, x]));

export const DEMO_PIECES: Piece[] = ROWS.map(([id, photos, maker, title, craft, category, price, hours, materialCost, material, size, stock, blurb]) => {
  const ids = photos.split(",");
  return {
    id, title, craft, category, price, hours, material, size, stock, blurb,
    madeToOrder: false,
    images: ids.map((p) => `/crafts/full/${p}.webp`),
    thumb: `/crafts/card/${ids[0]}.webp`,
    maker: makers.get(maker)!,
    hasPassport: false,
    demo: true,
  };
});
