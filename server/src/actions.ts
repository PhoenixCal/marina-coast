// Marina Coast game actions.
//
// The clothing store stock is generated from a fixed catalog in code and
// rotates every three minutes: the rotation number is
// floor(now / 180000), and a seeded shuffle picks which items and colors
// are on the racks for that window, so the store is always changing.

import { defineAction, z, type ActionsModule, type Ctx } from "./sdk-shim";
import { asc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { phoneActions } from "./phone";
import { socialActions } from "./social";
import { isInappropriateUsername, INAPPROPRIATE_USERNAME_MESSAGE } from "./username-filter";
import { EXTRA_FACTS, CLASSIC_BOOK_FACTS } from "./facts";

const SECTIONS = ["women", "men", "kids", "music", "mall", "cafe", "restaurant", "bakery", "grocery", "furniture", "bookstore", "carshop", "antique", "thrift", "phone", "daycare", "library", "bank", "dmv", "hospital", "park", "cityhall", "leasing", "cuddly", "bulk", "seashop", "oddsends", "selfcare", "beach", "pier", "castingdock", "houses", "atm", "adoption", "bath", "pharmacy", "shoestore", "babystore", "fancystore", "foodcourt", "toystore"] as const;
const SEASONS = ["winter", "spring", "summer", "fall"] as const;
const CATEGORIES = ["top", "bottom", "dress", "shoes", "outerwear", "accessory", "instrument", "food", "book", "furniture", "phone", "car", "toy", "supply", "other", "service"] as const;

type Season = (typeof SEASONS)[number];
type Category = (typeof CATEGORIES)[number];

interface CatalogItem {
  /** Descriptive phrase WITHOUT the color — the color is prepended at
   *  display time, so a pink pick reads "pink shirt with a butterfly on it". */
  name: string;
  type: string;
  category: Category;
  priceCents: number;
  seasons: Season[] | "all";
  /** One very specific sentence about design, fabric, pattern and sparkle. */
  detail: string;
}

const CATALOG: Record<"women" | "men" | "kids", CatalogItem[]> = {
  women: [
    { name: "shirt with a big butterfly embroidered on the front", type: "shirt", category: "top", priceCents: 3400, seasons: "all", detail: "Soft cotton shirt with a big embroidered butterfly across the front — wings stitched in purple and teal thread, with tiny sparkly beads on the antennae and a gentle scoop neckline." },
    { name: "blouse covered in tiny pink flowers", type: "blouse", category: "top", priceCents: 4600, seasons: ["spring", "summer"], detail: "Light, flowy blouse printed all over with tiny pink flowers and green leaves, with pearl buttons down the front and soft ruffles at the cuffs." },
    { name: "cardigan covered in tiny silver stars", type: "cardigan", category: "top", priceCents: 5800, seasons: "all", detail: "Cozy knit cardigan scattered with tiny silver stars that catch the light, big soft buttons, and two patch pockets — warm without being heavy." },
    { name: "sequin top that sparkles all over", type: "sequin top", category: "top", priceCents: 6200, seasons: "all", detail: "Party top covered front and back in small round sequins that sparkle and shimmer with every move, lined in soft satin so it feels smooth on the skin." },
    { name: "sweater with a big snowflake on the front", type: "sweater", category: "top", priceCents: 4900, seasons: ["winter"], detail: "Thick, cozy Christmas sweater with one big white snowflake knitted across the front and tiny silver sparkle thread woven through the cuffs." },
    { name: "crop top with little daisies along the hem", type: "crop top", category: "top", priceCents: 2800, seasons: ["spring", "summer"], detail: "Breezy crop top with a row of little embroidered daisies along the hem and thin straps tied in small bows on the shoulders." },
    { name: "t-shirt with a rainbow and clouds on it", type: "shirt", category: "top", priceCents: 2600, seasons: "all", detail: "Soft t-shirt with a cheerful printed rainbow arching over two fluffy white clouds on the chest, and a tiny sun in the corner." },
    { name: "off-the-shoulder top with lace trim", type: "top", category: "top", priceCents: 4200, seasons: ["spring", "summer"], detail: "Romantic off-the-shoulder top with delicate lace trim along the neckline and sleeves that puff softly at the wrist." },
    { name: "dress covered in red roses", type: "dress", category: "dress", priceCents: 8400, seasons: "all", detail: "Knee-length dress printed all over with big red roses and dark green leaves, a fitted waist, and a skirt that twirls out when you turn." },
    { name: "sequin evening gown that sparkles from top to bottom", type: "gown", category: "dress", priceCents: 14900, seasons: "all", detail: "Floor-length evening gown completely covered in sequins that sparkle from the neckline to the hem, with a soft slit up one side and a satin lining." },
    { name: "sun dress with sunflowers all over it", type: "dress", category: "dress", priceCents: 5400, seasons: ["spring", "summer"], detail: "Light sun dress covered in bright sunflowers, with wide straps, a smocked stretchy back, and a skirt made for spinning in a garden." },
    { name: "velvet dress with gold stars scattered on the skirt", type: "dress", category: "dress", priceCents: 9600, seasons: ["fall", "winter"], detail: "Rich velvet dress, deep and soft to the touch, with small gold stars scattered across the skirt like a night sky and long sleeves." },
    { name: "dress with butterflies flying up the skirt", type: "dress", category: "dress", priceCents: 8800, seasons: ["spring", "summer", "fall"], detail: "Floaty dress where embroidered butterflies start small at the hem and fly up the skirt getting bigger, in shades of blue, purple, and pink." },
    { name: "sweater dress with a sparkly heart on the chest", type: "dress", category: "dress", priceCents: 7200, seasons: ["fall", "winter"], detail: "Warm knitted sweater dress with one sparkly sequined heart on the chest, a cozy turtleneck, and a hem that lands just above the knee." },
    { name: "skirt with tiny white polka dots", type: "skirt", category: "bottom", priceCents: 4300, seasons: "all", detail: "Swingy pleated skirt dotted all over with tiny white polka dots, with a smooth wide waistband and a skirt that swishes when you walk." },
    { name: "jeans with flowers embroidered down one leg", type: "jeans", category: "bottom", priceCents: 5600, seasons: "all", detail: "Classic jeans with a vine of embroidered flowers — roses, daisies, and leaves — climbing up the outside of one leg from ankle to hip." },
    { name: "pants with a thin sparkly stripe down the side", type: "pants", category: "bottom", priceCents: 5200, seasons: "all", detail: "Tailored pants with a thin sparkly silver stripe running down the outside of each leg, smooth pockets, and a comfortable high waist." },
    { name: "pants with ruffles down both sides", type: "pants with ruffles", category: "bottom", priceCents: 5400, seasons: "all", detail: "Soft, swishy pants with a double row of ruffles running down the outside of each leg from hip to ankle — the ruffles flutter softly when you walk. Labeled in the store exactly as: pants with ruffles." },
    { name: "ripped jeans with rips at both knees and frayed hems", type: "ripped jeans", category: "bottom", priceCents: 5800, seasons: "all", detail: "Ripped jeans with a real torn rip across each knee, smaller distressed slashes on the thighs, and frayed, thread-soft hems. Labeled in the store exactly as: ripped jeans." },
    { name: "shorts with soft lace trim", type: "shorts", category: "bottom", priceCents: 3200, seasons: ["spring", "summer"], detail: "Breezy shorts with soft lace trim along each leg opening, a drawstring waist, and deep pockets. Labeled in the store exactly as: shorts." },
    { name: "wide-leg pants with soft flowing legs", type: "wide-leg pants", category: "bottom", priceCents: 5600, seasons: "all", detail: "Wide-leg pants that flow like a skirt when you walk, with a smooth high waistband and fabric that swishes around your ankles." },
    { name: "skinny pants that hug close with a stretchy waist", type: "skinny pants", category: "bottom", priceCents: 4800, seasons: "all", detail: "Skinny pants that hug close all the way to the ankle, in stretchy soft fabric with an elastic waist hidden inside — no buttons to fight with." },
    { name: "cargo pants with big flap pockets", type: "cargo pants", category: "bottom", priceCents: 5000, seasons: "all", detail: "Cargo pants with big flap pockets on each thigh that snap shut, straight legs, and sturdy cotton twill." },
    { name: "velvet pants with a soft sheen", type: "velvet pants", category: "bottom", priceCents: 6400, seasons: ["fall", "winter"], detail: "Velvet pants, deep and soft with a gentle sheen that changes in the light, a tailored straight leg, and a satin-feeling waistband." },
    { name: "pants with sparkly sequins down the legs", type: "sequin pants", category: "bottom", priceCents: 6900, seasons: "all", detail: "Party pants with a line of sparkly sequins running down the outside of each leg, smooth and lined inside so nothing scratches." },
    { name: "denim jacket with a big embroidered rose on the back", type: "denim jacket", category: "outerwear", priceCents: 7800, seasons: ["spring", "fall"], detail: "Sturdy denim jacket with one big embroidered red rose and green leaves covering the back, metal buttons, and two chest pockets." },
    { name: "leather jacket with silver zippers", type: "leather jacket", category: "outerwear", priceCents: 11800, seasons: ["fall", "winter", "spring"], detail: "Smooth leather jacket with shiny silver zippers on the front and cuffs, a belted waist, and a soft quilted lining." },
    { name: "puffer jacket covered in tiny hearts", type: "puffer jacket", category: "outerwear", priceCents: 9400, seasons: ["winter"], detail: "Warm puffy winter jacket printed with tiny hearts all over, a big cozy hood, and a two-way zipper with a soft chin guard." },
    { name: "trench coat with a plaid lining", type: "trench coat", category: "outerwear", priceCents: 10800, seasons: ["spring", "fall"], detail: "Classic long trench coat with a belt, storm flap, and a red-and-black plaid lining you can glimpse when the coat moves." },
    { name: "faux fur coat that feels like a cloud", type: "fur coat", category: "outerwear", priceCents: 13200, seasons: ["winter"], detail: "Glamorous faux fur coat, thick and cloud-soft, with big hidden hook closures and deep pockets to bury your hands in." },
    { name: "bomber jacket with stars on the sleeves", type: "bomber jacket", category: "outerwear", priceCents: 8200, seasons: ["spring", "fall"], detail: "Sporty bomber jacket with embroidered stars running down both sleeves, ribbed cuffs, and a smooth satin shine." },
    { name: "rain jacket with raindrops and umbrellas printed on it", type: "rain jacket", category: "outerwear", priceCents: 6600, seasons: ["spring", "fall"], detail: "Waterproof rain jacket printed with little blue raindrops and yellow umbrellas, with a drawstring hood and sealed seams." },
    { name: "wool coat with big pearl buttons", type: "coat", category: "outerwear", priceCents: 12400, seasons: ["winter", "fall"], detail: "Long warm wool coat with big round pearl buttons down the front, a soft collar you can turn up, and a silky lining." },
    { name: "high heel shoes with sparkly straps", type: "high heel shoes", category: "shoes", priceCents: 6800, seasons: "all", detail: "Elegant high heels with thin sparkly straps covered in tiny crystals across the toes and around the ankle — these are the heels that make the heels walking sound." },
    { name: "stiletto heels with a bow on the back", type: "high heel shoes", category: "shoes", priceCents: 7200, seasons: "all", detail: "Tall stiletto heels with a neat satin bow at the back of each ankle and a smooth pointed toe." },
    { name: "platform shoes with chunky soles", type: "platform shoes", category: "shoes", priceCents: 6400, seasons: "all", detail: "Bold platform shoes with thick chunky soles, wide straps, and a cushioned insole so the height feels steady." },
    { name: "ballet flats with a tiny bow on the toe", type: "ballet flats", category: "shoes", priceCents: 3900, seasons: "all", detail: "Soft ballet flats with a tiny grosgrain bow on each toe, a flexible sole, and a little elastic trim that hugs the foot." },
    { name: "knee-high boots with buckles up the side", type: "boots", category: "shoes", priceCents: 8900, seasons: ["fall", "winter"], detail: "Knee-high boots with three silver buckles up the outside, a low sturdy heel, and a soft fuzzy lining at the top." },
    { name: "ankle boots with fringe", type: "boots", category: "shoes", priceCents: 7400, seasons: ["fall", "winter", "spring"], detail: "Ankle boots with a layer of suede fringe around the top that sways when you walk, and a stacked wooden heel." },
    { name: "comfy flats covered in glitter", type: "comfy flats", category: "shoes", priceCents: 5800, seasons: "all", detail: "Comfy flats completely covered in fine glitter that sparkles in the light, with white laces and a soft padded sole — these make the soft comfy-flats walking sound." },
    { name: "comfy walking flats with light-up soles", type: "comfy flats", category: "shoes", priceCents: 6100, seasons: "all", detail: "Sporty comfy walking flats whose soles light up with each step, with breathable mesh and springy cushioning." },
    { name: "fancy heel sandals with rhinestones", type: "fancy heel sandals", category: "shoes", priceCents: 5900, seasons: ["spring", "summer"], detail: "Fancy heeled sandals with straps edged in rhinestones that catch the light, and a slim ankle strap — these make the sandals walking sound." },
    { name: "heel sandals with soft cushioned straps", type: "regular heel sandals", category: "shoes", priceCents: 4300, seasons: ["spring", "summer"], detail: "Everyday heeled sandals with wide cushioned straps, a medium block heel, and a grippy sole — these make the sandals walking sound." },
    { name: "flip-flops with a flower between the toes", type: "flip-flops", category: "shoes", priceCents: 1600, seasons: ["spring", "summer"], detail: "Easy flip-flops with a soft fabric flower right between the toes and a cushioned footbed — these make the sandals walking sound." },
    { name: "button-up shirt, soft and neat", type: "button-up shirt", category: "top", priceCents: 4200, seasons: "all", detail: "A soft, neat button-up shirt with smooth buttons down the front — comes in pink, blue, purple, black, and white. A starter favorite in Marina Coast." },
    { name: "jeans, comfy with deep pockets", type: "jeans", category: "bottom", priceCents: 4800, seasons: "all", detail: "Comfy jeans with deep pockets and a waistband that does not dig — pink, blue, purple, black, and white." },
    { name: "dress, twirly and elegant", type: "dress", category: "dress", priceCents: 7600, seasons: "all", detail: "A twirly, elegant dress that swishes when you walk — pink, purple, red, sky blue, and black." },
    { name: "basic round-toe heels", type: "round-toe heels", category: "shoes", priceCents: 5600, seasons: "all", detail: "Basic round-toe heels, steady and pretty — red, purple, white, nude, and black. These make the heels walking sound." },
    { name: "comfy flats, soft and cushioned", type: "comfy flats", category: "shoes", priceCents: 4400, seasons: "all", detail: "Comfy flats, soft and cushioned for all-day walking — red, purple, white, nude, and black. These make the soft comfy-flats walking sound." },
    { name: "hair bow, big and satiny", type: "hair bow", category: "accessory", priceCents: 1200, seasons: "all", detail: "A big satiny hair bow that sits pretty and stays put — red, pink, blue, purple, white, and black." },
    { name: "sparkly hair bow that catches the light", type: "sparkly hair bow", category: "accessory", priceCents: 1600, seasons: "all", detail: "A sparkly hair bow covered in fine glitter that catches the light — red, pink, blue, purple, white, and black." },
    { name: "butterfly brooch with sunset-orange wings edged in black", type: "butterfly brooch", category: "accessory", priceCents: 2400, seasons: "all", detail: "A butterfly brooch with sunset-orange wings edged in black, like a monarch butterfly, with a smooth pin that is easy to open by touch." },
    { name: "butterfly brooch with sky-blue wings that shimmer", type: "butterfly brooch", category: "accessory", priceCents: 2400, seasons: "all", detail: "A butterfly brooch with sky-blue wings that shimmer pale violet when they catch the light, like a blue morpho butterfly." },
    { name: "butterfly brooch with soft lavender wings and silver dots", type: "butterfly brooch", category: "accessory", priceCents: 2400, seasons: "all", detail: "A butterfly brooch with soft lavender wings dotted with silver, gentle and dreamy." },
    { name: "orchid brooch with white petals and a pink center", type: "orchid brooch", category: "accessory", priceCents: 2600, seasons: "all", detail: "An orchid brooch with white petals and a soft pink center, smooth and glossy like a real orchid flower." },
    { name: "orchid brooch with magenta petals", type: "orchid brooch", category: "accessory", priceCents: 2600, seasons: "all", detail: "An orchid brooch with rich magenta petals and a golden center — bold and fancy." },
    { name: "orchid brooch with yellow petals and purple speckles", type: "orchid brooch", category: "accessory", priceCents: 2600, seasons: "all", detail: "An orchid brooch with sunny yellow petals speckled with purple, cheerful as a beach morning." },
    { name: "seashell brooch, pearly and smooth", type: "seashell brooch", category: "accessory", priceCents: 2200, seasons: "all", detail: "A seashell brooch, pearly and smooth, with a soft shine — like holding a little piece of Harbor Bay." },
    { name: "snow boots with faux fur trim", type: "boots", category: "shoes", priceCents: 8100, seasons: ["winter"], detail: "Warm snow boots with a ring of soft faux fur at the top, waterproof soles with deep tread, and toggle laces." },
  ],
  men: [
    { name: "button-up shirt with a subtle plaid pattern", type: "shirt", category: "top", priceCents: 4700, seasons: "all", detail: "Crisp button-up shirt in a subtle blue-and-white plaid, with a chest pocket, smooth buttons, and a collar that stays neat." },
    { name: "t-shirt with a big guitar on the front", type: "shirt", category: "top", priceCents: 2700, seasons: "all", detail: "Soft t-shirt with a big detailed guitar printed across the front — strings, sound hole, and all — for music lovers." },
    { name: "sweater with a reindeer on the front", type: "sweater", category: "top", priceCents: 4800, seasons: ["winter"], detail: "Cozy Christmas sweater with a proud reindeer knitted across the front, complete with a red nose and antlers wrapped in tiny lights." },
    { name: "cardigan with wooden buttons", type: "cardigan", category: "top", priceCents: 5600, seasons: ["fall", "winter", "spring"], detail: "Warm knitted cardigan with big smooth wooden buttons, a shawl collar, and deep pockets — grandfather-cozy but sharp." },
    { name: "hooded sweatshirt with a mountain design", type: "hoodie", category: "top", priceCents: 4300, seasons: ["fall", "winter", "spring"], detail: "Soft hooded sweatshirt with a printed mountain range and rising sun across the chest, a kangaroo pocket, and a fleece lining." },
    { name: "polo shirt with a tiny star on the chest", type: "polo shirt", category: "top", priceCents: 3900, seasons: ["spring", "summer"], detail: "Neat polo shirt with one tiny embroidered star on the chest, a ribbed collar, and breathable pique cotton." },
    { name: "flannel shirt with red and black checks", type: "flannel shirt", category: "top", priceCents: 4400, seasons: ["fall", "winter"], detail: "Brushed flannel shirt in bold red-and-black checks, warm and soft, with two flap pockets and snap buttons." },
    { name: "jeans with stitched stars on the back pockets", type: "jeans", category: "bottom", priceCents: 5200, seasons: "all", detail: "Sturdy jeans with a stitched star on each back pocket, a straight leg, and denim that softens with every wash." },
    { name: "chino pants with a smooth flat front", type: "pants", category: "bottom", priceCents: 4600, seasons: "all", detail: "Clean chino pants with a smooth flat front, neat creases, and a comfortable stretch waistband hidden inside." },
    { name: "cargo shorts with six pockets", type: "shorts", category: "bottom", priceCents: 3400, seasons: ["spring", "summer"], detail: "Breezy cargo shorts with six real pockets — two with flaps and buttons — and an adjustable drawstring waist. Labeled in the store exactly as: shorts." },
    { name: "ripped jeans with faded, torn knees", type: "ripped jeans", category: "bottom", priceCents: 5400, seasons: "all", detail: "Ripped jeans in faded denim with a torn rip at each knee, worn-in whiskering at the hips, and a straight leg. Labeled in the store exactly as: ripped jeans." },
    { name: "dress pants with a sharp crease", type: "dress pants", category: "bottom", priceCents: 6200, seasons: "all", detail: "Dress pants with a sharp pressed crease down each leg, a smooth flat front, and fabric that drapes like a suit." },
    { name: "jogger pants with cuffed ankles", type: "jogger pants", category: "bottom", priceCents: 4200, seasons: "all", detail: "Jogger pants in soft brushed fabric with elastic cuffed ankles, a drawstring waist, and zip pockets." },
    { name: "cargo pants with six pockets", type: "cargo pants", category: "bottom", priceCents: 4800, seasons: "all", detail: "Cargo pants with six pockets — two big flap pockets on the thighs — in sturdy twill with a relaxed straight leg." },
    { name: "shorts with a drawstring waist and deep pockets", type: "shorts", category: "bottom", priceCents: 3000, seasons: ["spring", "summer"], detail: "Everyday shorts with a drawstring waist, deep side pockets, and a hem that lands just above the knee. Labeled in the store exactly as: shorts." },
    { name: "suit jacket with a satin lining", type: "blazer", category: "outerwear", priceCents: 10200, seasons: "all", detail: "Sharp suit jacket with a smooth satin lining, padded shoulders, and two polished buttons — dressed up the moment you put it on." },
    { name: "denim jacket with a flannel lining", type: "denim jacket", category: "outerwear", priceCents: 7600, seasons: ["spring", "fall"], detail: "Classic denim jacket lined in warm red flannel, with metal buttons and a collar you can flip up against the wind." },
    { name: "leather jacket with quilted shoulders", type: "leather jacket", category: "outerwear", priceCents: 11600, seasons: ["fall", "winter", "spring"], detail: "Smooth leather jacket with quilted diamond stitching on the shoulders, heavy silver zippers, and a belted hem." },
    { name: "puffer jacket with a big warm hood", type: "puffer jacket", category: "outerwear", priceCents: 9200, seasons: ["winter"], detail: "Toasty puffer jacket with a big insulated hood, elastic cuffs that keep the cold out, and a two-way zipper." },
    { name: "bomber jacket with a patch on the chest", type: "bomber jacket", category: "outerwear", priceCents: 8000, seasons: ["spring", "fall"], detail: "Sporty bomber jacket with an embroidered eagle patch on the chest, ribbed cuffs, and a bright orange lining." },
    { name: "wool winter coat with a scarf to match", type: "coat", category: "outerwear", priceCents: 11800, seasons: ["winter", "fall"], detail: "Long wool winter coat that comes with a matching plaid scarf, horn-style buttons, and deep warm pockets." },
    { name: "rain jacket that folds into its own pocket", type: "rain jacket", category: "outerwear", priceCents: 6200, seasons: ["spring", "fall"], detail: "Lightweight waterproof rain jacket that folds away into its own chest pocket, with a drawstring hood and taped seams." },
    { name: "dress shoes polished to a shine", type: "dress shoes", category: "shoes", priceCents: 7400, seasons: "all", detail: "Classic dress shoes polished to a mirror shine, with neat stitching, leather soles, and cushioned insoles." },
    { name: "comfy walking flats with springy soles", type: "comfy flats", category: "shoes", priceCents: 5900, seasons: "all", detail: "Lightweight comfy walking flats with springy foam soles, breathable mesh, and reflective strips — these make the soft comfy-flats walking sound." },
    { name: "high-top comfy flats with padded ankles", type: "comfy flats", category: "shoes", priceCents: 5700, seasons: "all", detail: "High-top comfy flats with padded ankle collars, thick laces, and a grippy sole — these make the soft comfy-flats walking sound." },
    { name: "leather sandals with cushioned soles", type: "sandals", category: "shoes", priceCents: 3300, seasons: ["spring", "summer"], detail: "Leather sandals with two adjustable straps and a cushioned cork-style sole — these make the sandals walking sound." },
    { name: "hiking boots with deep tread", type: "boots", category: "shoes", priceCents: 8600, seasons: ["fall", "winter"], detail: "Rugged hiking boots with deep tread soles, waterproof leather, padded collars, and speed laces." },
    { name: "button-up shirt, soft and neat", type: "button-up shirt", category: "top", priceCents: 4200, seasons: "all", detail: "A soft, neat button-up shirt — pink, blue, purple, black, and white." },
    { name: "jeans, comfy with deep pockets", type: "jeans", category: "bottom", priceCents: 4800, seasons: "all", detail: "Comfy jeans with deep pockets — pink, blue, purple, black, and white." },
    { name: "suit, sharp and elegant", type: "suit", category: "outerwear", priceCents: 18900, seasons: "all", detail: "A sharp, elegant suit with a smooth lining — black, brown, navy, gray, and tan." },
    { name: "boots, sturdy and polished", type: "boots", category: "shoes", priceCents: 9200, seasons: "all", detail: "Sturdy polished boots — white, black, brown, navy, gray, and tan." },
    { name: "dress shoes, polished to a shine", type: "dress shoes", category: "shoes", priceCents: 7400, seasons: "all", detail: "Dress shoes polished to a shine — white, black, brown, navy, gray, and tan." },
    { name: "cowboy boots with stitched patterns", type: "boots", category: "shoes", priceCents: 9800, seasons: "all", detail: "Cowboy boots with swirling stitched patterns up the shaft, a pointed toe, and a classic angled heel." },
  ],
  kids: [
    { name: "t-shirt with a smiling dinosaur on it", type: "shirt", category: "top", priceCents: 1900, seasons: "all", detail: "Soft kids' t-shirt with a big smiling green dinosaur on the front, wearing tiny red comfy flats of its own." },
    { name: "shirt with glow-in-the-dark stars", type: "shirt", category: "top", priceCents: 2100, seasons: "all", detail: "Fun shirt scattered with stars that glow in the dark after lights-out, with a soft tag-free neckline." },
    { name: "cardigan with rainbow buttons", type: "cardigan", category: "top", priceCents: 3200, seasons: ["fall", "winter", "spring"], detail: "Cozy kids' cardigan where every button is a different rainbow color — red, orange, yellow, green, blue, and purple down the front." },
    { name: "sweater with a snowman on the front", type: "sweater", category: "top", priceCents: 3300, seasons: ["winter"], detail: "Warm Christmas sweater with a cheerful snowman on the front — carrot nose, coal eyes, and a real knitted scarf around his neck." },
    { name: "hooded sweatshirt with bear ears on the hood", type: "hoodie", category: "top", priceCents: 3000, seasons: ["fall", "winter", "spring"], detail: "Soft hooded sweatshirt with two round bear ears on top of the hood and a big front pocket for treasures." },
    { name: "party dress covered in sparkles", type: "dress", category: "dress", priceCents: 4600, seasons: "all", detail: "Twirly party dress with a bodice covered in sparkles, a layered tulle skirt, and a big bow at the back." },
    { name: "dress with rainbows and unicorns on it", type: "dress", category: "dress", priceCents: 4400, seasons: ["spring", "summer"], detail: "Playful dress printed all over with rainbows and prancing unicorns, with puff sleeves and a skirt made for spinning." },
    { name: "tutu skirt that sticks out all around", type: "skirt", category: "bottom", priceCents: 2700, seasons: "all", detail: "Bouncy tutu skirt with layers of stiff tulle that stick out all around, a satin waistband, and sparkles in the top layer." },
    { name: "jeans with a heart on the knee", type: "pants", category: "bottom", priceCents: 2900, seasons: "all", detail: "Comfy kids' jeans with a pink heart patch on one knee and an adjustable elastic waist for easy dressing." },
    { name: "pants with ruffles at the ankles", type: "pants with ruffles", category: "bottom", priceCents: 2600, seasons: "all", detail: "Soft kids' pants with a frilly row of ruffles around each ankle that bounce when they run. Labeled in the store exactly as: pants with ruffles." },
    { name: "shorts with rainbow stripes down the sides", type: "shorts", category: "bottom", priceCents: 2200, seasons: ["spring", "summer"], detail: "Play shorts with a rainbow stripe down each side, an elastic waist, and room to climb and jump. Labeled in the store exactly as: shorts." },
    { name: "ripped jeans with star patches over the rips", type: "ripped jeans", category: "bottom", priceCents: 3100, seasons: "all", detail: "Kids' ripped jeans with a cool star patch sewn over each knee rip, so they look torn but feel smooth inside. Labeled in the store exactly as: ripped jeans." },
    { name: "soft pants with an easy elastic waist", type: "pants", category: "bottom", priceCents: 2400, seasons: "all", detail: "Soft everyday pants with an easy elastic waist kids can pull on themselves, and reinforced knees for playground wear." },
    { name: "puffy winter coat with a fuzzy hood", type: "coat", category: "outerwear", priceCents: 6600, seasons: ["winter", "fall"], detail: "Super warm puffy coat with a fuzzy-trimmed hood, easy-grip zipper pull, and reflective strips for dark winter evenings." },
    { name: "denim jacket with patches all over it", type: "jacket", category: "outerwear", priceCents: 4100, seasons: ["spring", "fall"], detail: "Cool denim jacket covered in fun patches — a star, a rocket, a smiley face, and a lightning bolt — with snap buttons." },
    { name: "rain coat with ducks printed on it", type: "rain jacket", category: "outerwear", priceCents: 3800, seasons: ["spring", "fall"], detail: "Cheerful waterproof rain coat printed with yellow ducks, with a peaked hood like a little bill and easy snap closures." },
    { name: "light-up comfy flats that flash with every step", type: "comfy flats", category: "shoes", priceCents: 3900, seasons: "all", detail: "Kids' comfy flats whose soles flash rainbow lights with every step, with velcro straps — these make the soft comfy-flats walking sound." },
    { name: "rain boots with polka dots", type: "boots", category: "shoes", priceCents: 3100, seasons: ["spring", "fall", "winter"], detail: "Splash-ready rain boots covered in polka dots, with easy pull-on handles and a grippy sole for puddle jumping." },
    { name: "sandals with straps that sparkle", type: "sandals", category: "shoes", priceCents: 2300, seasons: ["spring", "summer"], detail: "Kids' sandals with sparkly straps, velcro closures they can do themselves, and a cushioned sole — these make the sandals walking sound." },
    { name: "ballet shoes with ribbons", type: "ballet flats", category: "shoes", priceCents: 2800, seasons: "all", detail: "Soft ballet shoes with satin ribbons that criss-cross up the ankle and a flexible suede sole." },
  ],
};

interface MusicItem {
  name: string;
  type: string;
  priceCents: number;
  detail: string;
  finishes: string[];
}

const MUSIC_CATALOG: MusicItem[] = [
  { name: "acoustic guitar with a warm cedar top", type: "guitar", priceCents: 12900, detail: "Full-size acoustic guitar with a warm cedar top and mahogany sides, steel strings, and a rich, mellow tone that fills a room.", finishes: ["natural wood", "sunburst", "black"] },
  { name: "electric guitar with a glossy finish and two humbuckers", type: "guitar", priceCents: 16900, detail: "Electric guitar with a glossy finish, two powerful humbucker pickups, a smooth maple neck, and a whammy bar for bending notes.", finishes: ["red", "navy blue", "black", "sunburst"] },
  { name: "ukulele with flowers painted around the sound hole", type: "ukulele", priceCents: 4900, detail: "Cheerful soprano ukulele with little painted flowers around the sound hole, light nylon strings, and a bright, happy sound.", finishes: ["natural wood", "pink", "sky blue"] },
  { name: "keyboard with 61 light-up keys", type: "keyboard", priceCents: 11900, detail: "Electronic keyboard with 61 keys that light up to teach songs, hundreds of instrument sounds, a headphone jack, and a built-in lesson mode.", finishes: ["black", "white"] },
  { name: "upright piano with polished keys", type: "piano", priceCents: 18900, detail: "A real upright piano with polished white and black keys, three pedals, and a deep, warm tone — the centerpiece of any living room.", finishes: ["black", "white", "natural wood"] },
  { name: "violin with a carved scroll and rosined bow", type: "violin", priceCents: 14900, detail: "Hand-finished violin with a carved scroll, spruce top, maple back, and a rosined horsehair bow in a velvet-lined case.", finishes: ["warm brown", "golden brown"] },
  { name: "flute that shines like silver", type: "flute", priceCents: 11900, detail: "Silver-plated flute with smooth, fast keys and a clear, singing tone, in a padded case with a cleaning rod.", finishes: ["silver", "gold"] },
  { name: "trumpet with polished brass bells and valves", type: "trumpet", priceCents: 15900, detail: "Brass trumpet with polished valves that move like butter, a bright shining bell, and a bold, joyful sound.", finishes: ["gold", "silver"] },
  { name: "saxophone with mother-of-pearl keys", type: "saxophone", priceCents: 17900, detail: "Alto saxophone in golden lacquer with mother-of-pearl touch keys, a smooth smoky tone, neck strap, and padded case.", finishes: ["gold", "black"] },
  { name: "clarinet with smooth dark wood", type: "clarinet", priceCents: 12900, detail: "Clarinet made of smooth dark grenadilla wood with silver keys and a warm, woody tone that blends beautifully.", finishes: ["black", "brown"] },
  { name: "drum set with cymbals that shimmer", type: "drum set", priceCents: 17900, detail: "Five-piece drum set with a deep bass drum, snare, three toms, and brass cymbals that shimmer and crash — plus sticks and a stool.", finishes: ["red", "black", "royal blue"] },
  { name: "cello with a deep warm voice", type: "cello", priceCents: 18900, detail: "Full-size cello with a spruce top and flamed maple back, a deep warm singing voice, bow, and soft padded case.", finishes: ["warm brown", "golden brown"] },
  { name: "harp with golden pillars", type: "harp", priceCents: 18900, detail: "Lever harp with a golden pillar, 34 strings, and a heavenly gliding sound — every pluck rings like a bell.", finishes: ["natural wood", "gold", "white"] },
  { name: "accordion with pearl buttons", type: "accordion", priceCents: 14900, detail: "Piano accordion with pearl-style buttons and keys, leather straps, and a full, festive squeezebox sound.", finishes: ["red", "black", "cream"] },
  { name: "banjo with a bright ringing tone", type: "banjo", priceCents: 10900, detail: "Five-string banjo with a bright, ringing tone, a smooth drum-like head, and geared tuners that hold their pitch.", finishes: ["natural wood", "brown"] },
  { name: "music box that plays a gentle tune when you wind it", type: "music box", priceCents: 3900, detail: "Wooden music box with a little brass key — wind it up and it plays a gentle tinkling tune while a tiny dancer turns on top.", finishes: ["natural wood", "cream", "pink"] },
  { name: "microphone on a stand for singing", type: "microphone", priceCents: 5900, detail: "Studio-style microphone on an adjustable stand, with a pop filter and a warm, clear sound for singing and recording.", finishes: ["black", "silver"] },
  { name: "headphones with soft cushioned ears", type: "headphones", priceCents: 4900, detail: "Over-ear headphones with soft cushioned ear cups, deep bass, and a fold-flat design — perfect for listening in private.", finishes: ["black", "white", "purple"] },
  { name: "grand piano with a glossy finish, gold pedals, and a concert sound", type: "grand piano", priceCents: 1250000, detail: "A very nice, very expensive grand piano: a long glossy body on three elegant legs, a lid that props open to throw the sound across the room, gold pedals, ivory-feeling keys, and a huge concert sound that goes from a whisper to thunder. The showpiece of the music shop.", finishes: ["glossy black", "polished white", "rich mahogany"] },
  { name: "baby grand piano with a curved side and soft-close lid", type: "baby grand piano", priceCents: 790000, detail: "A baby grand piano — smaller than a concert grand but just as elegant, with the classic curved side, a soft-close lid that can never slam, and a warm, singing tone made for a living room.", finishes: ["glossy black", "polished white", "walnut"] },
  { name: "concert grand piano, nine feet long, built for a concert hall", type: "concert grand piano", priceCents: 2400000, detail: "A nine-foot concert grand piano, the biggest and most expensive piano in the shop: hand-built, with a cast-iron frame, keys that respond to the lightest touch, and a sound powerful enough to fill a concert hall with no microphone at all.", finishes: ["glossy black", "polished white"] },
  { name: "tall upright piano in polished walnut with brass pedals", type: "piano", priceCents: 320000, detail: "A tall, expensive upright piano in polished walnut with brass pedals, a slow-close fallboard over the keys, and a deep, full tone that rivals a baby grand.", finishes: ["polished walnut", "glossy black", "mahogany"] },
  { name: "digital piano with fully weighted keys that feel like a real grand", type: "digital piano", priceCents: 189900, detail: "A digital piano with 88 fully weighted keys graded to feel like a real grand piano, hundreds of sampled piano and instrument sounds, a wooden stand with three pedals, and a headphone jack for quiet practice.", finishes: ["black", "white", "rosewood"] },
  { name: "hand-carved violin modeled on a Stradivarius, with a singing tone", type: "violin", priceCents: 480000, detail: "A master violin hand-carved in the style of a Stradivarius: flamed maple back that ripples in the light, a fine spruce top, hand-applied varnish, and a clear, singing tone that carries to the back of a hall. Comes with a fine bow and an oblong case.", finishes: ["deep amber", "golden brown", "reddish brown"] },
  { name: "master cello with flamed maple and a huge warm voice", type: "cello", priceCents: 650000, detail: "A master cello with a flamed maple back, hand-graduated spruce top, and a huge, warm voice that you feel in your chest. Fitted with fine tuners, a carbon endpin, bow, and a hard protective case.", finishes: ["deep amber", "warm brown", "golden brown"] },
  { name: "viola with a rich, mellow middle voice", type: "viola", priceCents: 210000, detail: "A viola — bigger and mellower than a violin, with the rich middle voice of the string family — hand-finished with a spruce top, maple back, bow, and shaped case.", finishes: ["warm brown", "golden brown"] },
  { name: "double bass, tall and deep, with a rolling low voice", type: "double bass", priceCents: 540000, detail: "A double bass that stands taller than most people: carved top, deep ribs, and a rolling low voice that anchors a whole orchestra. Comes with a French-style bow and a padded travel bag.", finishes: ["warm brown", "golden brown"] },
  { name: "oboe with sweet grenadilla wood and silver keys", type: "oboe", priceCents: 260000, detail: "An oboe made of sweet-toned grenadilla wood with silver-plated keys and a double reed that gives it its plaintive, singing voice — the instrument that tunes the orchestra.", finishes: ["black", "brown"] },
  { name: "bassoon with warm maple wood and a gentle deep voice", type: "bassoon", priceCents: 390000, detail: "A bassoon of warm figured maple: a long folded tube with many keys, and a gentle, deep, slightly comical voice. Comes with reeds, a seat strap, and a hard case.", finishes: ["warm brown", "reddish brown"] },
  { name: "French horn with shining coiled brass and a mellow voice", type: "French horn", priceCents: 340000, detail: "A French horn of shining coiled brass tubing with rotary valves worked by the left hand, and a mellow, noble voice. The right hand rests inside the big flared bell.", finishes: ["gold", "silver"] },
  { name: "trombone with a long smooth slide", type: "trombone", priceCents: 175000, detail: "A trombone with a long, smooth-as-glass slide, a bright brass bell, and a bold voice that glides between notes like no other instrument.", finishes: ["gold", "silver"] },
  { name: "tuba, the biggest brass, with a deep round voice", type: "tuba", priceCents: 420000, detail: "A tuba — the biggest instrument in the brass family — with yards of coiled tubing, four valves, a huge upright bell, and a deep, round voice you feel in the floor.", finishes: ["gold", "silver"] },
  { name: "classical guitar with nylon strings and a cedar top", type: "guitar", priceCents: 145000, detail: "A classical guitar with soft nylon strings, a warm cedar top, rosewood back and sides, and a wide neck made for fingerstyle playing — gentle and mellow.", finishes: ["natural wood", "warm cedar"] },
  { name: "mandolin with a teardrop body and bright trembling tone", type: "mandolin", priceCents: 98000, detail: "A mandolin with a teardrop body, eight steel strings in pairs, and a bright, trembling tone made for folk tunes and Italian serenades.", finishes: ["sunburst", "natural wood", "black"] },
  { name: "electric violin with a sleek body for playing loud", type: "electric violin", priceCents: 165000, detail: "An electric violin with a sleek sculpted body, a built-in pickup and headphone jack — practice silently, or plug into an amp and play loud. Bow and case included.", finishes: ["black", "red", "white", "purple"] },
  { name: "flute in solid silver with open holes and a singing tone", type: "flute", priceCents: 230000, detail: "A concert flute in solid silver with open-hole keys, a hand-cut headjoint, and a clear, singing tone that floats over an orchestra. Padded case and cleaning rod included.", finishes: ["silver", "gold"] },
];

// --- The rest of Selena's planned city -------------------------------------
// Every other place on the map has a small, real catalog in the same shape
// as the clothing/music stock: tap an item to open it, pick a color/finish,
// then add it to the same shopping cart and check out the same way.
// `type` doubles as a mall sub-store tag for the mall (mall-clothing etc.).
interface PlaceItem { name: string; type: string; category: Category; priceCents: number; colors: string[]; detail: string; }
const PI = (name: string, type: string, category: Category, priceCents: number, colors: string[], detail: string): PlaceItem => ({ name, type, category, priceCents, colors, detail });

export const PLACE_KEYS = ["mall", "cafe", "restaurant", "bakery", "grocery", "furniture", "bookstore", "carshop", "antique", "thrift", "phone", "daycare", "library", "bank", "dmv", "hospital", "park", "cityhall", "leasing", "cuddly", "bulk", "seashop", "oddsends", "selfcare", "beach", "pier", "castingdock", "houses", "atm", "adoption", "bath", "pharmacy", "shoestore", "babystore", "fancystore", "foodcourt", "toystore", "tank"] as const;
export type PlaceKey2 = (typeof PLACE_KEYS)[number];


// Menu helper for the café / bakery / Bulk Supplies catalogs: one group
// (the `type`, used as the menu section in the client) with many items
// sharing a price, a pick-one list (toppings, add-ins, frosting, slice
// or whole — stored in `colors`, the pick-one field), and a description.
const MENU = (type: string, priceCents: number, choices: string[], detail: string, names: string[]): PlaceItem[] =>
  names.map((name) => PI(name, type, "food", priceCents, choices, `${detail} This one: ${name}.`));
const SUPPLY_MENU = (type: string, priceCents: number, choices: string[], detail: string, names: string[]): PlaceItem[] =>
  names.map((name) => PI(name, type, "supply", priceCents, choices, `${detail} This one: ${name}.`));

const PLACE_CATALOGS: Record<PlaceKey2, PlaceItem[]> = {
  tank: [],
  mall: [
    PI("dress covered in red roses", "mall-clothing", "dress", 8400, ["red", "pink", "white"], "From the clothing store: a knee-length dress printed all over with big red roses, a fitted waist, and a skirt that twirls."),
    PI("sweater with a big snowflake on the front", "mall-clothing", "top", 4900, ["cream", "red", "navy blue"], "From the clothing store: a thick, cozy Christmas sweater with one big snowflake knitted across the front."),
    PI("pants with ruffles down both sides", "mall-clothing", "bottom", 5400, ["black", "purple", "cranberry red"], "From the clothing store: soft, swishy pants with ruffles down both sides — labeled exactly as: pants with ruffles."),
    PI("ripped jeans with rips at both knees", "mall-clothing", "bottom", 5800, ["light blue", "black", "white"], "From the clothing store: ripped jeans with a real torn rip across each knee — labeled exactly as: ripped jeans."),
    PI("shorts with soft lace trim", "mall-clothing", "bottom", 3200, ["white", "pink", "sky blue"], "From the clothing store: breezy shorts with soft lace trim — labeled exactly as: shorts."),
    PI("high heel shoes with sparkly straps", "mall-shoes", "shoes", 6800, ["silver", "gold", "black"], "From the shoe store: elegant high heels with sparkly crystal straps — these make the heels walking sound."),
    PI("comfy flats covered in glitter", "mall-shoes", "shoes", 5800, ["pink", "silver", "purple"], "From the shoe store: comfy flats covered in fine glitter with a soft padded sole — these make the soft comfy-flats walking sound."),
    PI("fancy heel sandals with rhinestones", "mall-shoes", "shoes", 5900, ["gold", "silver", "red"], "From the shoe store: fancy heeled sandals edged in rhinestones — these make the sandals walking sound."),
    PI("baby onesie with tiny snowflakes", "mall-baby", "top", 1800, ["white", "light pink", "sky blue"], "From the baby store: a soft baby onesie printed with tiny snowflakes, with easy snap buttons."),
    PI("baby blanket, soft and fleecy", "mall-baby", "other", 2400, ["cream", "light pink", "mint green"], "From the baby store: a cloud-soft fleecy baby blanket, warm and light."),
    PI("plush teddy bear that squeaks when hugged", "mall-baby", "toy", 2100, ["brown", "cream", "pink"], "From the baby store: a plush teddy bear that squeaks softly when you hug it."),
    // The full baby store (v37): everything for babies, toddlers, and
    // kids — feeding, diapering, sleeping, riding, bathing, clothes
    // by age, shoes, toys, books, and safety.
    PI("pack of newborn diapers, size newborn", "mall-baby", "other", 1299, ["newborn size", "size 1", "size 2", "size 3", "size 4", "size 5", "size 6"], "From the baby store: a big pack of soft disposable diapers — pick the size, newborn through size 6."),
    PI("pack of cloth diapers with snap covers", "mall-baby", "other", 3499, ["white", "pastel rainbow", "ocean print"], "From the baby store: washable cloth diapers with adjustable snap covers, gentle on skin."),
    PI("baby wipes, a big refill pack", "mall-baby", "other", 899, ["sensitive, unscented", "aloe"], "From the baby store: thick, soft baby wipes in a big refill pack."),
    PI("diaper rash cream", "mall-baby", "other", 749, ["sensitive skin"], "From the baby store: soothing diaper rash cream for sore little bottoms."),
    PI("changing pad with a washable cover", "mall-baby", "other", 2499, ["cream", "sky blue", "light pink", "sage green"], "From the baby store: a contoured changing pad with a soft washable cover."),
    PI("diaper bag with lots of pockets", "mall-baby", "other", 5999, ["gray", "navy blue", "floral", "black"], "From the baby store: a roomy diaper bag with insulated bottle pockets and a changing mat inside."),
    PI("baby bottles, a set of four anti-colic bottles", "mall-baby", "other", 2199, ["clear", "light pink", "sky blue"], "From the baby store: four anti-colic baby bottles with slow-flow nipples."),
    PI("baby formula, one big can", "mall-baby", "food", 3299, ["gentle formula", "sensitive formula", "soy formula"], "From the baby store: a big can of baby formula — pick gentle, sensitive, or soy."),
    PI("breast pump, quiet electric", "mall-baby", "other", 12999, ["white and gray"], "From the baby store: a quiet electric breast pump with a carrying case and storage bottles."),
    PI("nursing pillow, crescent shaped", "mall-baby", "other", 3999, ["cream", "floral", "sky blue"], "From the baby store: a firm crescent nursing pillow that supports baby and arms."),
    PI("bibs, a pack of eight soft bibs", "mall-baby", "other", 1499, ["rainbow colors", "pastels", "animals print"], "From the baby store: eight soft absorbent bibs with snap closures."),
    PI("sippy cups, a set of three spill-proof cups", "mall-baby", "other", 1299, ["bright colors", "pastels"], "From the baby store: three spill-proof sippy cups for toddlers learning to drink."),
    PI("baby food jars, a variety case", "mall-baby", "food", 1899, ["fruits", "vegetables", "mixed variety"], "From the baby store: a case of baby food jars — fruits, vegetables, or a mixed variety."),
    PI("baby cereal, iron-fortified oat cereal", "mall-baby", "food", 499, ["oat", "rice", "multigrain"], "From the baby store: iron-fortified baby cereal, baby's first spoon food."),
    PI("high chair that folds flat", "mall-baby", "furniture", 8999, ["gray", "cream", "wood"], "From the baby store: a sturdy high chair with a removable tray that folds flat for storage."),
    PI("booster seat for the table", "mall-baby", "furniture", 3499, ["gray", "pink", "blue"], "From the baby store: a booster seat that straps onto a dining chair so toddlers sit at the table."),
    PI("convertible crib that becomes a toddler bed", "mall-baby", "furniture", 24999, ["white", "natural wood", "gray"], "From the baby store: a convertible crib that grows with your child into a toddler bed."),
    PI("crib mattress, firm and breathable", "mall-baby", "furniture", 7999, ["white"], "From the baby store: a firm, breathable crib mattress, waterproof on the toddler side."),
    PI("crib sheets, a set of three fitted sheets", "mall-baby", "other", 2999, ["stars print", "pastels", "white", "ocean print"], "From the baby store: three soft fitted crib sheets."),
    PI("bassinet that rocks gently", "mall-baby", "furniture", 11999, ["cream", "gray"], "From the baby store: a bedside bassinet that rocks gently and has a storage basket underneath."),
    PI("swaddle blankets, a pack of three muslin swaddles", "mall-baby", "other", 2499, ["pastels", "animals print", "stars print"], "From the baby store: three breathable muslin swaddle blankets for snug wrapping."),
    PI("sleep sack wearable blanket", "mall-baby", "other", 2799, ["0 to 6 months", "6 to 12 months", "12 to 18 months", "18 to 24 months"], "From the baby store: a wearable sleep-sack blanket — pick the age size, so baby stays covered and safe."),
    PI("white noise machine with a night light", "mall-baby", "other", 3499, ["white"], "From the baby store: a white noise machine with ocean sounds and a soft night light for sleep."),
    PI("baby monitor with a camera and sound", "mall-baby", "other", 9999, ["white"], "From the baby store: a baby monitor with a camera, clear sound, and a talk-back button."),
    PI("stroller that folds with one hand", "mall-baby", "other", 17999, ["gray", "black", "navy blue", "sage green"], "From the baby store: a smooth-rolling stroller that folds with one hand and has a big storage basket."),
    PI("double stroller for two kids", "mall-baby", "other", 29999, ["gray", "black"], "From the baby store: a double stroller, side by side, for twins or siblings close in age."),
    PI("infant car seat with a stay-in-car base", "mall-baby", "other", 14999, ["gray", "black", "navy blue"], "From the baby store: a rear-facing infant car seat that clicks into its base."),
    PI("convertible car seat, baby to big kid", "mall-baby", "other", 19999, ["gray", "black", "purple"], "From the baby store: a convertible car seat that rear-faces, forward-faces, and becomes a booster as your child grows."),
    PI("baby carrier wrap, soft and stretchy", "mall-baby", "other", 4499, ["gray", "floral", "navy blue", "terracotta"], "From the baby store: a soft stretchy wrap carrier for wearing baby close, hands free."),
    PI("structured baby carrier with hip seat", "mall-baby", "other", 8999, ["gray", "black", "denim blue"], "From the baby store: a structured carrier with a hip seat and padded straps, for babies and toddlers."),
    PI("playpen play yard with a bassinet insert", "mall-baby", "furniture", 10999, ["gray", "cream", "navy blue"], "From the baby store: a folding play yard with a bassinet insert and a toy bar."),
    PI("baby bouncer seat that vibrates gently", "mall-baby", "furniture", 5999, ["gray", "pastel rainbow"], "From the baby store: a bouncer seat with gentle vibration and hanging soft toys."),
    PI("baby swing with music", "mall-baby", "furniture", 12999, ["cream", "gray"], "From the baby store: a baby swing that sways side to side and plays soft lullabies."),
    PI("activity gym play mat with hanging toys", "mall-baby", "toy", 4999, ["ocean print", "rainbow", "woodland animals"], "From the baby store: a padded play mat with an arch of hanging toys for tummy time."),
    PI("baby bathtub with a newborn sling", "mall-baby", "other", 2999, ["white", "sky blue", "light pink"], "From the baby store: a baby bathtub with a newborn sling and a drain plug."),
    PI("hooded baby towels, a set of two", "mall-baby", "other", 1999, ["white with bear ears", "sky blue with duck", "light pink with bunny ears"], "From the baby store: two hooded towels, soft and thick, with cute animal hoods."),
    PI("baby shampoo and wash, tear-free", "mall-baby", "other", 899, ["gentle lavender", "unscented"], "From the baby store: tear-free baby shampoo and body wash."),
    PI("baby lotion, gentle moisturizing", "mall-baby", "other", 799, ["gentle", "oatmeal"], "From the baby store: gentle baby lotion for soft skin after bath."),
    PI("baby thermometer, forehead and ear", "mall-baby", "other", 2499, ["white"], "From the baby store: a quick forehead-and-ear thermometer that beeps when the reading is done."),
    PI("pacifiers, a pack of four", "mall-baby", "other", 999, ["0 to 6 months", "6 to 18 months"], "From the baby store: four orthodontic pacifiers — pick the age size."),
    PI("teething rings, a set of three textured teethers", "mall-baby", "toy", 1199, ["bright colors", "pastels"], "From the baby store: three textured teething rings to soothe sore gums."),
    PI("baby clothes set, five onesies and pants", "mall-baby", "top", 3499, ["newborn", "0 to 3 months", "3 to 6 months", "6 to 9 months", "9 to 12 months", "12 to 18 months", "18 to 24 months"], "From the baby store: a five-piece baby clothes set — onesies and soft pants, pick the age size."),
    PI("toddler outfit, shirt and shorts set", "mall-baby", "top", 2499, ["2T", "3T", "4T", "5T"], "From the baby store: a toddler shirt-and-shorts outfit — pick 2T, 3T, 4T, or 5T."),
    PI("toddler pajamas, two-piece snug fit", "mall-baby", "top", 1999, ["2T", "3T", "4T", "5T"], "From the baby store: soft two-piece toddler pajamas with stars all over."),
    PI("kids outfit, shirt and jeans set", "mall-baby", "top", 3499, ["size 6", "size 7", "size 8", "size 10", "size 12"], "From the baby store: a big-kid shirt and jeans set — pick the size."),
    PI("baby shoes, soft-sole first walkers", "mall-baby", "shoes", 2499, ["white", "light pink", "sky blue", "tan"], "From the baby store: soft-sole first-walker baby shoes that bend with tiny feet."),
    PI("toddler sneakers with hook-and-loop straps", "mall-baby", "shoes", 3499, ["pink", "blue", "gray", "rainbow"], "From the baby store: sturdy toddler sneakers with easy hook-and-loop straps — no laces to tie."),
    PI("kids rain boots with handles", "mall-baby", "shoes", 2999, ["yellow", "pink", "blue with sharks", "purple"], "From the baby store: kids rain boots with pull handles for puddle jumping."),
    PI("stacking rings toy", "mall-baby", "toy", 1499, ["rainbow colors"], "From the baby store: classic stacking rings, big to small, on a wobbly base."),
    PI("soft blocks, a set of twelve squishy blocks", "mall-baby", "toy", 2499, ["pastels", "bright colors"], "From the baby store: twelve squishy soft blocks with numbers and animals, safe to chew and throw."),
    PI("musical plush toy that plays lullabies", "mall-baby", "toy", 2999, ["cream bunny", "gray elephant", "pink bear"], "From the baby store: a musical plush that plays gentle lullabies when hugged."),
    PI("push walker toy with activities", "mall-baby", "toy", 3999, ["bright colors"], "From the baby store: a push walker with buttons, sounds, and a shape sorter for first steps."),
    PI("board books for babies, a set of six", "mall-baby", "book", 2499, ["animals set", "first words set"], "From the baby store: six sturdy board books — animals or first words — made for little hands."),
    PI("picture books for kids, a set of four", "mall-baby", "book", 2999, ["bedtime stories", "ocean adventures", "kindness stories"], "From the baby store: four picture books to read together at bedtime."),
    PI("baby safety gate for stairs and doorways", "mall-baby", "other", 4999, ["white", "gray"], "From the baby store: a pressure-mounted safety gate for stairs and doorways."),
    PI("outlet covers and cabinet locks, a safety kit", "mall-baby", "other", 1499, ["white"], "From the baby store: a home safety kit — outlet covers, cabinet locks, and corner guards."),
    PI("potty training seat with steps", "mall-baby", "other", 3499, ["white and gray", "light pink", "sky blue"], "From the baby store: a potty seat with steps and handles so toddlers can climb up themselves."),
    PI("training pants, a pack of six", "mall-baby", "other", 1599, ["2T to 3T", "3T to 4T", "4T to 5T"], "From the baby store: absorbent training pants for potty-learning toddlers."),
    PI("kids backpack, small size for daycare and school", "mall-baby", "other", 2999, ["dinosaurs", "unicorns", "ocean", "rainbow"], "From the baby store: a small kids backpack with a chest strap, sized for daycare and school."),
    PI("kids lunch box with an ice pack", "mall-baby", "other", 1999, ["dinosaurs", "unicorns", "ocean", "rainbow"], "From the baby store: an insulated kids lunch box with a reusable ice pack."),
    PI("baby memory book, first year", "mall-baby", "book", 2799, ["cream", "sky blue", "light pink", "sage green"], "From the baby store: a first-year baby memory book with pages for milestones, photos, and handprints."),
    PI("sequin evening gown that sparkles from top to bottom", "mall-fancy", "dress", 24900, ["silver", "gold", "cranberry red"], "From the fancy clothing store — the expensive one: a floor-length evening gown completely covered in sequins, with a satin lining. Genuinely fancy, priced like it."),
    PI("cashmere coat, soft as a cloud", "mall-fancy", "outerwear", 28900, ["cream", "camel", "charcoal gray"], "From the fancy clothing store: a long cashmere coat, impossibly soft, with horn buttons and a silk lining."),
    PI("silk scarf with hand-rolled edges", "mall-fancy", "other", 8900, ["burgundy", "navy blue", "emerald green"], "From the fancy clothing store: a pure silk scarf with hand-rolled edges and a painterly swirl pattern."),
    PI("designer handbag in smooth leather", "mall-fancy", "other", 19900, ["tan", "black", "cranberry red"], "From the fancy clothing store: a structured designer handbag in smooth leather with gold hardware and a suede lining."),
    PI("warm cinnamon pretzel from the food court", "mall-food", "food", 650, ["cinnamon sugar", "plain salted"], "From the food court: a warm, soft pretzel rolled in cinnamon sugar, fresh from the oven."),
    PI("hot chocolate with whipped cream from the food court", "mall-food", "food", 550, ["classic", "peppermint"], "From the food court: rich hot chocolate with a swirl of whipped cream."),
    PI("slice of pepperoni pizza from the food court", "mall-food", "food", 725, ["pepperoni", "cheese", "veggie"], "From the food court: a big slice of pizza with bubbling cheese and a crisp crust."),
  ],
  cafe: [
    // Pet-friendly café: cats and dogs are welcome inside (see the
    // café panel). Menu sections are the `type` groups; the pick-one
    // list is toppings / add-ins / cream cheese, never a color.
    ...MENU("cafe-hot-chocolate", 575, ["marshmallows", "whipped cream", "peppermint", "crushed peanuts", "chocolate shavings", "caramel drizzle", "a dusting of cinnamon", "plain, nothing on top"], "Hot chocolate at the café, made to order — pick your topping.", ["classic hot chocolate", "double chocolate hot chocolate", "Mexican hot chocolate with cinnamon", "white hot chocolate", "peppermint hot chocolate", "salted caramel hot chocolate", "peanut butter hot chocolate", "cookies and cream hot chocolate", "toasted marshmallow hot chocolate", "spicy chili hot chocolate"]),
    ...MENU("cafe-coffee", 595, ["whole milk", "oat milk", "almond milk", "sugar", "honey", "vanilla syrup", "caramel syrup", "an extra shot of espresso", "decaf", "black, nothing added"], "Coffee at the café, brewed and steamed to order — pick what goes in it.", ["espresso", "cappuccino", "café latte", "mocha coffee", "peppermint mocha coffee", "americano coffee", "flat white coffee", "cortado coffee", "macchiato coffee", "caramel latte", "vanilla latte", "hazelnut latte", "cold brew coffee", "iced coffee", "café con leche", "Turkish coffee"]),
    ...MENU("cafe-boba", 650, ["tapioca pearls", "popping boba", "fruit jelly", "less sweet", "extra sweet", "oat milk", "no pearls"], "Boba tea at the café, shaken fresh — pick your pearls and sweetness.", ["classic milk tea boba", "taro boba tea", "matcha boba tea", "Thai tea boba", "brown sugar boba tea", "strawberry boba tea", "mango boba tea", "honeydew boba tea", "coconut boba tea", "coffee boba tea"]),
    ...MENU("cafe-tea", 450, ["honey", "lemon", "honey and lemon", "milk", "sugar", "fresh ginger", "fresh mint", "plain, nothing added"], "Tea at the café, steeped to order — pick your add-ins, honey and lemon and more.", ["black tea", "green tea", "Earl Grey tea", "chamomile tea", "peppermint tea", "ginger tea", "chai tea", "jasmine tea", "hibiscus tea", "lemon tea", "peach tea", "cinnamon tea"]),
    ...MENU("cafe-bagels", 525, ["plain cream cheese", "strawberry cream cheese", "blueberry cream cheese", "chive cream cheese", "veggie cream cheese", "honey walnut cream cheese", "lox spread", "butter", "no spread"], "A café bagel, toasted for you — pick your cream cheese.", ["plain bagel", "sesame bagel", "everything bagel", "cinnamon raisin bagel", "blueberry bagel", "onion bagel", "garlic bagel", "poppy seed bagel", "whole wheat bagel", "jalapeño cheddar bagel"]),
    ...MENU("cafe-sandwiches", 895, ["toasted", "not toasted", "extra cheese", "no tomato", "with a pickle on the side"], "A café sandwich, made fresh behind the counter.", ["sausage, egg, and cheese sandwich", "sausage sandwich", "veggie sandwich with mushrooms, bell peppers, and a veggie patty", "bacon, egg, and cheese sandwich", "ham and cheese croissant sandwich", "turkey and cheese sandwich", "grilled cheese sandwich", "BLT sandwich — bacon, lettuce, and tomato", "chicken salad sandwich", "tuna salad sandwich", "peanut butter and jelly sandwich"]),
    ...MENU("cafe-pastries", 475, ["warmed up", "just as it is"], "A café pastry from the case, baked this morning.", ["butter croissant", "blueberry muffin", "banana bread slice", "warm cinnamon roll", "lemon scone", "plain scone", "glazed donut", "chocolate donut", "powdered donut", "jelly donut", "donut holes, a little bag"]),
    ...MENU("cafe-juice", 450, ["with pulp", "no pulp", "over ice", "no ice"], "Juice at the café, poured cold and fresh.", ["orange juice", "apple juice", "cranberry juice", "grape juice", "pineapple juice", "mango juice", "lemonade", "strawberry lemonade", "watermelon juice", "carrot and orange juice"]),
  ],
  restaurant: [
    ...MENU("restaurant-pizza", 1695, ["thin crust", "thick crust", "extra cheese", "light cheese"], "A whole restaurant pizza, baked bubbling and brought to your booth.", ["cheese pizza", "pepperoni pizza", "sausage pizza", "veggie pizza", "supreme pizza", "Hawaiian pizza with ham and pineapple", "BBQ chicken pizza", "mushroom pizza", "meat lovers pizza", "margherita pizza", "white pizza with garlic sauce", "buffalo chicken pizza"]),
    ...MENU("restaurant-burgers", 1495, ["with fries", "with onion rings", "extra cheese", "no onion", "lettuce wrapped"], "A restaurant burger cooked to order, served in your booth.", ["classic cheeseburger", "double cheeseburger", "bacon cheeseburger", "mushroom Swiss burger", "BBQ burger", "jalapeño burger", "avocado burger", "veggie burger", "turkey burger", "chicken sandwich burger", "fish sandwich", "patty melt"]),
    ...MENU("restaurant-mains", 1895, ["regular", "extra sauce", "on the side"], "A full restaurant main dish, brought hot to your booth.", ["roast dinner with mashed potatoes and gravy", "grilled chicken with rice and vegetables", "fried chicken with mashed potatoes", "steak with baked potato", "grilled salmon with lemon butter", "shrimp scampi", "chicken Alfredo pasta", "spaghetti and meatballs", "lasagna", "macaroni and cheese with a crispy top", "creamy tomato soup with a grilled cheese sandwich", "chicken tenders with fries", "fish and chips", "tacos, a plate of three", "burrito with rice and beans", "breakfast plate with eggs, bacon, and toast"]),
    ...MENU("restaurant-sides", 695, ["regular", "extra crispy", "with dipping sauce"], "A restaurant side dish for your booth table.", ["French fries", "curly fries", "onion rings", "garlic bread", "side salad", "Caesar salad", "coleslaw", "mashed potatoes", "baked potato", "macaroni and cheese cup", "soup of the day", "mozzarella sticks"]),
    ...MENU("restaurant-desserts", 795, ["with vanilla ice cream", "just as it is", "extra whipped cream"], "A restaurant dessert to finish your meal in the booth.", ["slice of warm apple pie", "chocolate cake slice", "cheesecake slice", "brownie sundae", "ice cream sundae", "milkshake, chocolate", "milkshake, vanilla", "milkshake, strawberry", "churros with chocolate sauce", "flan, a caramel custard cup"]),
    ...MENU("restaurant-drinks", 450, ["over ice", "no ice", "with lemon"], "A restaurant drink, poured cold.", ["soda, cola", "soda, lemon-lime", "soda, root beer", "iced tea, sweet", "iced tea, unsweet", "lemonade", "orange juice", "coffee", "hot chocolate", "milk"]),
  ],
  bakery: [
    // The Mexican-style bakery: conchas and pan dulce alongside donuts,
    // churros, éclairs, pies, and cakes to order. Menu sections are the
    // `type` groups; pick-one lists are fillings, frostings, designs,
    // slice-or-whole, and the like. Plushy booths for sitting, a shop
    // bell over the door, and the working shift behind the counter.
    ...MENU("bakery-donuts", 425, ["glazed", "chocolate frosted", "powdered sugar", "rainbow sprinkles", "plain"], "A fresh donut from the bakery case.", ["glazed donut", "chocolate frosted donut", "powdered donut", "jelly filled donut", "Boston cream donut", "maple donut", "strawberry frosted donut", "vanilla frosted donut", "old fashioned donut", "cake donut", "apple fritter", "donut holes, a bag of twelve"]),
    ...MENU("bakery-churros", 575, ["extra cinnamon sugar", "chocolate dipping sauce", "caramel dipping sauce", "just as it is"], "A warm churro, rolled in cinnamon sugar.", ["plain churro with cinnamon sugar", "chocolate stuffed churro", "caramel stuffed churro", "vanilla filled churro", "churro with chocolate dipping sauce", "mini churros, a bag"]),
    ...MENU("bakery-eclairs", 650, ["chocolate top", "extra filling", "just as it is"], "An éclair, filled fresh and glossy on top.", ["chocolate éclair", "vanilla éclair", "coffee éclair", "strawberry éclair", "caramel éclair", "cookies and cream éclair"]),
    ...MENU("bakery-croissants", 595, ["warmed up", "just as it is"], "A flaky, buttery croissant from the morning bake.", ["butter croissant", "chocolate croissant", "almond croissant", "ham and cheese croissant", "strawberry croissant", "pistachio croissant", "cinnamon croissant"]),
    ...MENU("bakery-pan-dulce", 475, ["warmed up", "just as it is", "with a cup of coffee"], "Pan dulce, Mexican sweet bread from the bakery racks — pick it with tongs, the way everyone does.", ["vanilla concha", "chocolate concha", "strawberry concha", "pineapple empanada", "apple empanada", "sweet potato empanada", "cuernito — a sweet croissant horn", "polvorón, pink", "polvorón, white", "polvorón, chocolate", "marranito — gingerbread pig", "orejita — a crisp palmier ear", "beso — two sweet buns kissing", "campechana — flaky and caramelized"]),
    ...MENU("bakery-slices", 695, ["with whipped cream", "just as it is"], "A slice or a cup from the cold case.", ["tres leches cake slice", "flan, a caramel custard cup", "fruit cocktail jello cup — cut-up jello, fruit cocktail, chopped nuts, and condensed milk", "cheesecake slice", "chocolate cake slice", "carrot cake slice", "red velvet cake slice"]),
    ...MENU("bakery-cookies", 375, ["one cookie", "a box of six"], "A bakery cookie, crisp at the edges and soft in the middle.", ["chocolate chip cookie", "oatmeal raisin cookie", "sugar cookie with icing", "snickerdoodle cookie", "peanut butter cookie", "double chocolate cookie", "French macaron", "biscotti", "gingerbread cookie", "shortbread cookie"]),
    ...MENU("bakery-cupcakes", 575, ["chocolate frosting", "vanilla frosting", "buttercream frosting", "strawberry frosting", "cream cheese frosting", "vanilla frosting with rainbow sprinkles", "chocolate frosting with chocolate sprinkles", "buttercream with gold sprinkles"], "A cupcake from the case — pick your frosting and sprinkles.", ["vanilla cupcake", "chocolate cupcake", "red velvet cupcake", "lemon cupcake", "carrot cupcake", "strawberry cupcake", "cookies and cream cupcake", "tres leches cupcake"]),
    ...MENU("bakery-pies", 795, ["one slice", "the whole pie"], "A bakery pie — take a slice, or the whole pie in a cardboard box.", ["apple pie", "cherry pie", "blueberry pie", "pecan pie", "pumpkin pie", "key lime pie", "lemon meringue pie", "coconut cream pie", "chocolate cream pie", "peach pie"]),
    ...MENU("bakery-rolls", 625, ["warmed up", "extra icing", "just as it is"], "A sweet roll, warm and sticky in the best way.", ["cinnamon roll", "sticky bun", "pecan sticky bun", "orange roll"]),
    ...MENU("bakery-bagels", 650, ["plain cream cheese", "strawberry cream cheese", "blueberry cream cheese", "chive cream cheese", "veggie cream cheese", "honey walnut cream cheese", "butter", "no spread"], "A bakery bagel, toasted for you — pick your cream cheese.", ["plain bagel", "sesame bagel", "everything bagel", "cinnamon raisin bagel", "blueberry bagel", "onion bagel", "garlic bagel", "poppy seed bagel", "whole wheat bagel", "jalapeño cheddar bagel"]),
    ...MENU("bakery-bread", 850, ["the full loaf", "half a loaf, sliced for you"], "A fresh bread loaf — full, or half a loaf sliced while you listen.", ["French bread loaf", "brioche loaf", "sourdough loaf", "whole wheat loaf", "bolillo rolls, a bag of six", "telera rolls, a bag of six"]),
    ...MENU("bakery-cake-orders", 7500, ["roses design", "sunflowers design", "snowflakes design", "butterflies design", "stars design", "hearts design", "rainbow design", "ocean waves design", "garden flowers design", "chocolate drip design", "rainbow sprinkles all over", "pearl dots design", "ribbon bows design", "cute cartoon animals design", "elegant plain design"], "A cake to order for any occasion — pick a design here, then tell the counter your frosting (chocolate, vanilla, or buttercream), your sprinkles (any kind and color, or none), and the exact words or message to write on it. It goes in the order book and is ready the next day.", ["custom birthday cake to order", "custom anniversary cake to order", "custom baby shower cake to order", "custom quinceañera cake to order", "custom graduation cake to order", "custom holiday cake to order", "custom just-because cake to order"]),
    PI("custom wedding cake to order", "bakery-cake-orders", "food", 16500, ["roses design", "sunflowers design", "snowflakes design", "butterflies design", "hearts design", "pearl dots design", "ribbon bows design", "elegant plain design"], "A wedding cake to order, made in the back with great care — pick a design here, then tell the counter your frosting (chocolate, vanilla, or buttercream), your sprinkles (any kind and color, or none), and the exact words or message to write on it. It goes in the order book and is ready the next day."),
    ...MENU("bakery-drinks", 450, ["black, nothing in it", "sweetened — one sugar packet", "sweetened — two sugar packets", "sweetened — three sugar packets", "with creamer", "sugar and creamer"], "A bakery drink. The coffee is basic and good: regular, black or sweetened the way you say — sugar packets and creamer handed to you, and you stir it yourself.", ["basic coffee, regular", "milk, a cold glass", "chocolate milk", "strawberry milk", "orange juice", "apple juice", "mango juice"]),
  ],
  // The grocery store is stocked like a REAL grocery store — produce
  // (fruits and vegetables), meat, dairy and eggs, bread, drinks,
  // snacks and pantry staples, frozen food, and cleaning/laundry
  // supplies. Groceries have NO colors and no kinds to pick: the
  // colors list is empty, and the store's flow is just "choose how
  // many, tap Add" — the food goes straight into the cart.
  grocery: [
    PI("fresh bananas, a bunch of six", "produce", "food", 329, [], "A bunch of six ripe bananas — sweet, filling, and ready to eat or slice over cereal."),
    PI("crisp apples, a bag of six", "produce", "food", 549, [], "Six crisp, juicy apples with a good snap, straight from the orchard bin in the produce aisle."),
    PI("sweet oranges, a bag of four", "produce", "food", 499, [], "Four heavy, sweet oranges — the kind that make the whole kitchen smell bright when you peel one."),
    PI("fresh strawberries, one basket", "produce", "food", 449, [], "A basket of fresh strawberries, deep red and fragrant, picked at their sweetest."),
    PI("seedless grapes, one bag", "produce", "food", 399, [], "A bag of plump seedless grapes — easy snacking, no seeds to worry about."),
    PI("ripe avocados, a bag of four", "produce", "food", 599, [], "Four ripe avocados, soft to a gentle squeeze — ready for toast, salads, or guacamole."),
    PI("fresh lemons, a bag of four", "produce", "food", 349, [], "Four bright lemons for cooking, baking, and lemonade."),
    PI("fresh broccoli crowns, a pack of two", "produce", "food", 349, [], "Two firm broccoli crowns with tight green florets — steam them, roast them, or dip them raw."),
    PI("baby carrots, one bag", "produce", "food", 229, [], "A bag of sweet baby carrots, peeled and ready — crunchy for snacking or easy for soups."),
    PI("romaine lettuce hearts, a pack of three", "produce", "food", 379, [], "Three crisp romaine hearts, the crunchy backbone of any salad or sandwich."),
    PI("tomatoes on the vine, a pack of four", "produce", "food", 429, [], "Four ripe tomatoes still on the vine, smelling like a summer garden."),
    PI("sweet corn, four ears", "produce", "food", 299, [], "Four ears of sweet corn in their husks — boil, butter, and a little salt is all they need."),
    PI("fresh green beans, one bag", "produce", "food", 279, [], "A bag of fresh green beans that snap when you bend them — a sign they're good and fresh."),
    PI("bell peppers, a pack of three", "produce", "food", 399, [], "Three crunchy bell peppers for stir-fries, salads, and stuffing."),
    PI("russet potatoes, a five-pound bag", "produce", "food", 449, [], "A five-pound bag of russet potatoes — bake them, mash them, fry them, they do it all."),
    PI("yellow onions, a three-pound bag", "produce", "food", 329, [], "A three-pound bag of yellow onions, the start of almost every good dinner."),
    PI("chicken breasts, two pounds", "meat", "food", 899, [], "Two pounds of boneless chicken breasts from the meat counter — lean, fresh, and ready to cook tonight."),
    PI("ground beef, one pound", "meat", "food", 649, [], "One pound of fresh ground beef, ground in-store this morning — burgers, tacos, or meatballs."),
    PI("pork chops, a pack of four", "meat", "food", 799, [], "Four thick pork chops from the meat counter, well-trimmed and ready for the pan."),
    PI("bacon, one pack", "meat", "food", 549, [], "A pack of sliced bacon — it sizzles up crisp and makes breakfast smell like breakfast."),
    PI("sliced deli turkey, half a pound", "meat", "food", 499, [], "Half a pound of turkey sliced fresh at the deli counter, stacked neatly in its paper."),
    PI("salmon fillet, one pound", "meat", "food", 1099, [], "A one-pound salmon fillet, fresh and firm, with skin that crisps beautifully in a hot pan."),
    PI("whole milk, one gallon", "dairy and eggs", "food", 429, [], "A gallon of whole milk, cold from the dairy case — for cereal, coffee, cooking, and cocoa."),
    PI("eggs, one dozen", "dairy and eggs", "food", 389, [], "A dozen eggs in a sturdy carton — the checker opened it at the register and every egg is whole."),
    PI("cheddar cheese block", "dairy and eggs", "food", 349, [], "A block of cheddar cheese — slice it for sandwiches, grate it for everything else."),
    PI("butter, a pack of four sticks", "dairy and eggs", "food", 479, [], "Four sticks of real butter — for toast, baking, and making vegetables taste like a treat."),
    PI("Greek yogurt cups, a pack of four", "dairy and eggs", "food", 429, [], "Four cups of thick Greek yogurt — creamy, tangy, and good with fruit or honey."),
    PI("sandwich bread, one loaf", "bread", "food", 279, [], "A soft loaf of sandwich bread, sliced and ready for toast and sandwiches all week."),
    PI("flour tortillas, a pack of ten", "bread", "food", 329, [], "Ten soft flour tortillas — warm them in a dry pan and they puff and fold like a dream."),
    PI("bagels, a pack of six", "bread", "food", 399, [], "Six chewy bagels from the bakery shelf, ready to toast and spread."),
    PI("orange juice, half a gallon", "drinks", "food", 399, [], "Half a gallon of orange juice, pulp and all — breakfast in a glass."),
    PI("apple juice, half a gallon", "drinks", "food", 379, [], "Half a gallon of apple juice, clear and sweet, tasting like fall orchards."),
    PI("cola, a pack of six cans", "drinks", "food", 449, [], "Six cans of cola, best served very cold over a lot of ice."),
    PI("coffee beans, one bag", "coffee", "food", 999, [], "Whole coffee beans for the coffee machine at home."),
    PI("coffee creamer, one bottle", "coffee", "food", 349, [], "Creamy coffee creamer for your home coffee machine."),
    PI("sugar packets, a box", "coffee", "food", 249, [], "Sugar packets for coffee and tea."),
    PI("tea bags, a box", "coffee", "food", 399, [], "Tea bags for a warm mug at home."),
    PI("hot cocoa mix, a tub", "coffee", "food", 499, [], "Hot cocoa mix for cozy nights."),
    PI("ground coffee, one bag", "coffee", "food", 899, [], "A bag of ground coffee — open it and the whole bag breathes out that rich coffee smell."),
    PI("tortilla chips, one bag", "snacks", "food", 349, [], "A big bag of crunchy tortilla chips, sturdy enough for serious dipping."),
    PI("salsa, one jar", "snacks", "food", 329, [], "A jar of chunky salsa with a gentle kick — chips required, dancing optional."),
    PI("chocolate chip cookies, one pack", "snacks", "food", 379, [], "A pack of chocolate chip cookies from the snack aisle — soft in the middle, loaded with chips."),
    PI("spaghetti, one box", "pantry", "food", 179, [], "A box of spaghetti — dinner's easiest promise: ten minutes to a plate of pasta."),
    PI("marinara sauce, one jar", "pantry", "food", 299, [], "A jar of marinara sauce, rich with tomatoes and basil, made to meet that spaghetti halfway."),
    PI("peanut butter, one jar", "pantry", "food", 399, [], "A jar of creamy peanut butter — sandwiches, cookies, or straight off the spoon."),
    PI("peppermint ice cream, one tub", "frozen", "food", 575, [], "A tub of peppermint ice cream from the freezer aisle, frosty and pink-swirled, ready for dessert."),
    PI("laundry detergent, big bottle", "laundry supplies", "supply", 1199, [], "A big bottle of laundry detergent — enough for many loads at the laundromat or at home."),
    PI("fabric softener sheets, one box", "laundry supplies", "supply", 549, [], "A box of fabric softener sheets that leave clothes soft and smelling clean."),
    PI("floor cleaner for tile floors, big bottle", "cleaning supplies", "supply", 899, [], "A big bottle of floor cleaner made for tile floors — the kind every Marina Coast apartment has. Mop it on and the tiles shine."),
    PI("shower cleaner spray", "cleaning supplies", "supply", 599, [], "A spray bottle of shower cleaner that cuts through soap scum and leaves the waterfall shower sparkling."),
    PI("bathroom cleaner with a fresh scent", "cleaning supplies", "supply", 599, [], "Bathroom cleaner for sinks, tubs, and bidets — the double sinks come up gleaming."),
    PI("rolling laundry basket on wheels", "laundry supplies", "supply", 3499, [], "A tall rolling laundry basket on smooth wheels — load it up and roll it to the washer, in your unit or down at the shared laundromat."),
    PI("carry laundry basket with two handles", "laundry supplies", "supply", 1899, [], "A sturdy carry laundry basket with a handle on each side, shaped to rest on your hip while you carry it."),
    PI("all-purpose cleaning spray", "cleaning supplies", "supply", 499, [], "A spray bottle of all-purpose cleaner for counters, sinks, and tables."),
    PI("dish soap and sponge set", "cleaning supplies", "supply", 649, [], "Dish soap with two soft sponges — everything the kitchen sink needs."),
    PI("paper towels, pack of six rolls", "cleaning supplies", "supply", 899, [], "Six rolls of strong paper towels for spills and tidying up."),
    PI("trash bags, a box of forty", "cleaning supplies", "supply", 799, [], "A box of forty sturdy kitchen trash bags with ties that actually hold."),
    // More grocery: every cereal kind, popcorn, and every ingredient
    // type a cook could want — baking, Mexican cooking, café drinks,
    // and can-opening pantry staples.
    ...MENU("cereal", 429, [], "A box of cereal from the cereal aisle — pour it into a bowl and listen to it sing in the milk.", ["crispy rice cereal, Rice Krispies style", "chocolate crispy rice cereal, Choco Krispies style", "raisin bran cereal", "toasted oat rings cereal, Cheerios style", "cocoa pebble cereal", "fruity pebble cereal", "corn flakes cereal", "frosted flakes cereal", "honey oat cereal", "granola, a bag", "oatmeal packets, a box"]),
    ...MENU("snacks", 399, [], "Popcorn and crunchy snacks from the snack aisle.", ["microwave popcorn, a box of bags", "popcorn kernels, a jar for popping", "popped popcorn, a big bag", "potato chips, a big bag", "cheese puffs, a bag", "pretzels, a bag", "mixed nuts, a jar", "peanuts, a bag"]),
    ...MENU("baking", 449, [], "Baking ingredients from the baking aisle — flour, sugar, and everything that makes a cake rise.", ["all-purpose flour, a five-pound bag", "cake flour, a bag", "granulated sugar, a four-pound bag", "brown sugar, a bag", "powdered sugar, a bag", "baking powder, a can", "baking soda, a box", "active dry yeast, a jar", "vanilla extract, a bottle", "ground cinnamon, a jar", "cocoa powder, a tub", "chocolate chips, a bag", "rainbow sprinkles, a jar", "cake mix, a box", "frosting, a tub", "chopped nuts, a bag", "marshmallows, a bag", "gelatin jello mix, boxes", "cornstarch, a box", "canola oil, a bottle", "olive oil, a bottle"]),
    ...MENU("pantry", 329, [], "Pantry staples — cans to open, beans to fry, and sauces for everything.", ["refried beans, a can", "black beans, a can", "pinto beans, a can", "long grain rice, a bag", "penne pasta, a box", "elbow macaroni, a box", "spaghetti noodles, a box", "canned tuna", "canned chicken", "fruit cocktail, a can", "condensed milk, a can", "evaporated milk, a can", "chicken broth, a carton", "tomato soup, a can", "jam, a jar", "jelly, a jar", "maple syrup, a bottle", "honey, a bear bottle", "pancake mix, a box", "salt, a canister", "black pepper, a grinder", "garlic powder, a jar", "chili powder, a jar", "ground cumin, a jar", "paprika, a jar", "hot sauce, a bottle"]),
    ...MENU("dairy and eggs", 449, [], "More from the dairy case.", ["cream cheese, a block", "sour cream, a tub", "heavy cream, a carton", "whipped cream, a spray can", "chocolate milk, half a gallon", "strawberry milk, half a gallon", "sliced American cheese, a pack", "mozzarella cheese, a bag of shreds", "parmesan cheese, a tub"]),
    ...MENU("meat", 649, [], "More from the meat counter and deli.", ["sliced deli ham, half a pound", "breakfast sausage links, a pack", "sausage patties, a pack", "hot dogs, a pack", "ground turkey, one pound", "chicken thighs, two pounds", "steak, one pound"]),
    ...MENU("frozen", 449, [], "From the freezer aisle.", ["hash brown patties, a bag", "frozen french fries, a bag", "frozen mixed vegetables, a bag", "frozen berries, a bag", "ice cream sandwiches, a box"]),
    ...MENU("produce", 349, [], "More fresh produce.", ["fresh pears, a bag of four", "fresh peaches, a bag of four", "ripe mangoes, two", "a whole pineapple", "a small watermelon", "cucumbers, a pack of three", "zucchini, a pack of three", "fresh mushrooms, a basket", "garlic, a bag of bulbs", "fresh ginger root", "fresh cilantro, a bunch", "jalapeño peppers, a bag", "fresh limes, a bag of six", "sweet potatoes, a bag"]),
    ...MENU("drinks", 499, [], "More drinks — teas, cocoa, boba, and fizz.", ["tea bags, an assortment box", "hot chocolate mix, a tub", "boba tapioca pearls, a bag", "lemonade, half a gallon", "sparkling water, a pack of cans", "root beer, a pack of cans", "ginger ale, a pack of cans", "lemon juice, a bottle"]),
    ...MENU("bread", 399, [], "More from the bread shelf.", ["bolillo rolls, a bag of six", "hamburger buns, a pack", "hot dog buns, a pack", "corn tortillas, a pack of twelve", "croissants, a pack of four", "English muffins, a pack"]),
    // A LOT more ingredients and varieties (Selena, Dec 2026): more
    // fruit and vegetable varieties, more meats and seafood, cheeses,
    // breads, drinks, snacks, pantry, baking, and frozen — plus new
    // aisles for Mexican ingredients, spices and sauces, and the deli.
    // Appended at the end so existing stock keys never shift.
    ...MENU("produce", 449, [], "More fruit varieties from the produce aisle — ripe, fragrant, and ready to eat or cook with.", ["Honeycrisp apples, a bag of four", "Gala apples, a bag of six", "Fuji apples, a bag of six", "Granny Smith apples, a bag of four", "plantains, a bunch of four", "kiwis, a bag of six", "fresh blueberries, one basket", "fresh raspberries, one basket", "fresh blackberries, one basket", "fresh cherries, one bag", "fresh plums, a bag of six", "fresh nectarines, a bag of four", "grapefruits, a bag of three", "tangerines, a bag of six", "a whole pomegranate", "a fresh coconut", "cantaloupe melon, whole", "honeydew melon, whole"]),
    ...MENU("produce", 379, [], "More vegetable varieties from the produce aisle — fresh, firm, and full of flavor.", ["fresh spinach, one bag", "fresh kale, one bunch", "green cabbage, one head", "cauliflower, one head", "fresh asparagus, one bunch", "celery, one bunch", "radishes, one bunch", "fresh beets, one bunch", "butternut squash, whole", "eggplant, two", "fresh okra, one bag", "tomatillos, one bag", "poblano peppers, a pack of four", "serrano peppers, one bag", "fresh nopales cactus paddles, a pack", "chayote squash, two", "jicama, whole", "green onions, two bunches", "leeks, a bunch of three", "shallots, one bag", "red onions, a three-pound bag", "white onions, a three-pound bag", "red potatoes, a five-pound bag", "Yukon gold potatoes, a five-pound bag", "fresh basil, one bunch", "fresh parsley, one bunch", "fresh mint, one bunch", "fresh rosemary, one pack", "fresh thyme, one pack", "fresh oregano, one pack"]),
    ...MENU("meat", 899, [], "More from the meat counter — different cuts and kinds for every dinner.", ["chicken wings, two pounds", "chicken drumsticks, two pounds", "whole chicken, ready to roast", "ground chicken, one pound", "ground pork, one pound", "pork shoulder roast", "pork ribs, one rack", "beef stew meat, one pound", "beef chuck roast", "ribeye steak, one pound", "sirloin steak, one pound", "lamb chops, a pack of four", "Italian sausage links, a pack", "chorizo sausage, one pack", "kielbasa sausage, one pack", "sliced deli roast beef, half a pound", "sliced deli chicken, half a pound", "sliced deli salami, half a pound", "pepperoni slices, one pack", "turkey bacon, one pack"]),
    ...MENU("meat", 1099, [], "Fresh seafood from the seafood counter, on ice and smelling like the ocean in the best way.", ["shrimp, one pound, peeled", "tilapia fillets, one pound", "catfish fillets, one pound", "cod fillets, one pound", "tuna steaks, one pound", "crab legs, one pound", "scallops, half a pound", "mussels, one pound", "clams, one pound"]),
    ...MENU("dairy and eggs", 449, [], "More cheeses and dairy varieties from the dairy case.", ["shredded Mexican blend cheese, a bag", "shredded cheddar cheese, a bag", "pepper jack cheese block", "Monterey Jack cheese block", "queso fresco cheese, a round", "cotija cheese, a wedge", "Oaxaca cheese, a ball", "string cheese, a pack of twelve", "babybel cheese rounds, a net bag", "feta cheese crumbles, a tub", "blue cheese crumbles, a tub", "Swiss cheese slices, a pack", "provolone cheese slices, a pack", "buttermilk, half a gallon", "half and half, a carton", "flavored coffee creamer, a bottle", "plain yogurt, a big tub", "vanilla yogurt cups, a pack of four", "kefir, a bottle", "egg whites, a carton", "brown eggs, one dozen", "salted butter, a pack of four sticks", "unsalted butter, a pack of four sticks", "margarine, a tub", "cottage cheese, a tub", "ricotta cheese, a tub"]),
    ...MENU("bread", 399, [], "More bread varieties from the bread shelf — soft, crusty, sweet, and seeded.", ["whole wheat sandwich bread, one loaf", "white sandwich bread, one loaf", "sourdough bread, one loaf", "rye bread, one loaf", "brioche bread, one loaf", "French bread, one loaf", "Italian bread, one loaf", "dinner rolls, a pack of twelve", "Hawaiian sweet rolls, a pack of twelve", "potato rolls, a pack of eight", "ciabatta rolls, a pack of four", "pita bread, a pack of six", "naan bread, a pack of four", "telera rolls, a bag of six", "conchas pan dulce, a pack of four", "cinnamon raisin bread, one loaf", "banana bread loaf", "zucchini bread loaf", "blueberry muffins, a pack of four", "cornbread muffins, a pack of four"]),
    ...MENU("drinks", 449, [], "More drink varieties — juices, sodas, teas, and milks of every kind.", ["cranberry juice, half a gallon", "grape juice, half a gallon", "pineapple juice, half a gallon", "mango juice, half a gallon", "tomato juice, a bottle", "vegetable juice, a bottle", "coconut water, a carton", "almond milk, half a gallon", "oat milk, half a gallon", "soy milk, half a gallon", "chocolate almond milk, half a gallon", "orange soda, a pack of six cans", "lemon-lime soda, a pack of six cans", "cream soda, a pack of six cans", "iced tea, half a gallon", "sweet tea, half a gallon", "green tea bottles, a pack of six", "sports drink, a pack of six bottles", "bottled water, a case of twenty-four", "whole coffee beans, one bag", "decaf ground coffee, one bag", "espresso ground coffee, one bag", "chamomile tea bags, a box", "peppermint tea bags, a box", "chai tea bags, a box", "hibiscus tea bags, a box — jamaica"]),
    ...MENU("snacks", 399, [], "More snack varieties — crunchy, salty, sweet, and chewy.", ["tortilla chips, restaurant style, one bag", "blue corn tortilla chips, one bag", "sour cream and onion potato chips, one bag", "barbecue potato chips, one bag", "cheddar cheese crackers, one box", "saltine crackers, one box", "graham crackers, one box", "animal crackers, one bag", "fig bars, one pack", "granola bars, a box of twelve", "protein bars, a box of six", "trail mix, one bag", "roasted almonds, one bag", "cashews, one bag", "pistachios, one bag", "sunflower seeds, one bag", "pumpkin seeds, one bag", "beef jerky, one bag", "fruit snacks, a box of pouches", "gummy bears, one bag", "jelly beans, one bag", "lollipops, one bag", "chocolate bars, a pack of six", "peanut butter cups, one bag"]),
    ...MENU("pantry", 349, [], "More pantry varieties — pastas, rices, beans, cans, and jars for every recipe.", ["angel hair pasta, one box", "fettuccine pasta, one box", "rotini pasta, one box", "lasagna noodles, one box", "egg noodles, one bag", "jasmine rice, one bag", "basmati rice, one bag", "brown rice, one bag", "wild rice blend, one bag", "quinoa, one bag", "couscous, one bag", "dry pinto beans, one bag", "dry black beans, one bag", "dry lentils, one bag", "split peas, one bag", "canned corn", "canned green beans", "canned peas", "canned carrots", "canned diced tomatoes", "canned crushed tomatoes", "tomato paste, one can", "canned mushrooms", "canned pineapple chunks", "canned peaches", "canned pears", "canned mandarin oranges", "applesauce, one jar", "vegetable broth, one carton", "beef broth, one carton", "cream of mushroom soup, one can", "cream of chicken soup, one can", "chicken noodle soup, one can", "minestrone soup, one can"]),
    ...MENU("baking", 449, [], "More baking varieties — flours, sugars, flavors, and mix-ins for every bake.", ["bread flour, a five-pound bag", "whole wheat flour, a five-pound bag", "self-rising flour, a bag", "almond flour, one bag", "masa harina corn flour, one bag", "cornmeal, one bag", "turbinado sugar, one bag", "coconut sugar, one bag", "dark brown sugar, one bag", "light brown sugar, one bag", "molasses, one bottle", "corn syrup, one bottle", "agave syrup, one bottle", "almond extract, one bottle", "lemon extract, one bottle", "peppermint extract, one bottle", "maple extract, one bottle", "white chocolate chips, one bag", "dark chocolate chunks, one bag", "peanut butter chips, one bag", "butterscotch chips, one bag", "shredded coconut, one bag", "raisins, one bag", "dried cranberries, one bag", "dried apricots, one bag", "candied cherries, one jar", "pie crust, a pack of two", "graham cracker crust, one", "brownie mix, one box", "cornbread mix, one box", "muffin mix, one box", "pudding mix, boxes", "food coloring, a set of bottles", "cupcake liners, a pack", "parchment paper, one roll", "aluminum foil, one roll"]),
    ...MENU("frozen", 499, [], "More frozen varieties — meals, vegetables, fruit, and desserts from the freezer aisle.", ["frozen pizza, pepperoni", "frozen pizza, cheese", "frozen burritos, a pack of eight", "frozen tamales, a pack of six", "frozen chicken nuggets, one bag", "frozen fish sticks, one box", "frozen meatballs, one bag", "frozen lasagna, one tray", "frozen macaroni and cheese, one tray", "frozen waffles, one box", "frozen pancakes, one box", "frozen corn, one bag", "frozen peas, one bag", "frozen broccoli, one bag", "frozen spinach, one box", "frozen mango chunks, one bag", "frozen strawberries, one bag", "frozen blueberries, one bag", "vanilla ice cream, one tub", "chocolate ice cream, one tub", "strawberry ice cream, one tub", "cookies and cream ice cream, one tub", "ice cream bars, one box", "fruit popsicles, one box"]),
    ...MENU("mexican ingredients", 399, [], "Mexican cooking ingredients — for tortas, tacos, tamales, pozole, and more.", ["dried guajillo chiles, one bag", "dried ancho chiles, one bag", "dried chiles de árbol, one bag", "chipotle peppers in adobo, one can", "pickled jalapeños, one jar", "salsa verde, one jar", "salsa roja, one jar", "taco seasoning, one packet", "fajita seasoning, one packet", "Mexican oregano, one jar", "ground achiote, one jar", "epazote, dried, one jar", "dried corn husks for tamales, one bag", "hominy for pozole, one big can", "crema Mexicana, one bottle", "queso dip, one jar", "nacho cheese sauce, one jar", "tostada shells, one pack", "hard taco shells, one box", "mini street taco tortillas, one pack", "flour tortillas, burrito size, one pack", "whole wheat tortillas, one pack", "chicharrones pork rinds, one bag", "Mexican chocolate tablets, one box", "cajeta caramel sauce, one jar", "dulce de leche, one can", "tamarind candy, one bag", "chamoy sauce, one bottle", "tajín seasoning, one bottle", "Valentina hot sauce, one bottle", "chamoy and mango lollipops, one bag"]),
    ...MENU("spices and sauces", 379, [], "Spices, sauces, oils, and vinegars — the flavor aisle.", ["onion powder, one jar", "dried oregano, one jar", "dried basil, one jar", "Italian seasoning, one jar", "curry powder, one jar", "ground ginger, one jar", "ground nutmeg, one jar", "ground cloves, one jar", "allspice, one jar", "cardamom, one jar", "bay leaves, one jar", "red pepper flakes, one jar", "cayenne pepper, one jar", "smoked paprika, one jar", "lemon pepper seasoning, one jar", "seasoned salt, one jar", "ketchup, one bottle", "mustard, one bottle", "mayonnaise, one jar", "ranch dressing, one bottle", "Italian dressing, one bottle", "barbecue sauce, one bottle", "soy sauce, one bottle", "Worcestershire sauce, one bottle", "apple cider vinegar, one bottle", "white vinegar, one bottle", "balsamic vinegar, one bottle", "vegetable oil, one bottle", "avocado oil, one bottle", "sesame oil, one bottle", "cooking spray, one can"]),
    ...MENU("deli and prepared", 649, [], "Deli and prepared foods — ready to eat, just warm and serve.", ["rotisserie chicken, whole and warm", "deli potato salad, one tub", "deli coleslaw, one tub", "deli macaroni salad, one tub", "fresh guacamole, one tub", "fresh pico de gallo, one tub", "hummus, one tub", "spinach dip, one tub", "prepared meatloaf, one tray", "prepared enchiladas, one tray", "prepared lasagna, one tray", "fresh pasta, one pack", "fresh ravioli, one pack", "sushi rolls, one tray", "garden salad kit, one bag", "Caesar salad kit, one bag"]),
    ...SUPPLY_MENU("cleaning supplies", 599, [], "More cleaning and household supplies for a spotless home.", ["glass cleaner spray", "toilet bowl cleaner", "bleach, one bottle", "disinfecting wipes, one tub", "sponges, a pack of six", "rubber gloves, one pair", "broom and dustpan set", "mop with a bucket", "toilet paper, a pack of twelve rolls", "facial tissues, a box", "aluminum foil pans, a pack", "plastic storage containers, a set", "zipper storage bags, a box", "sandwich bags, a box", "hand soap, one bottle", "body wash, one bottle", "shampoo, one bottle", "conditioner, one bottle", "toothpaste, one tube", "deodorant, one stick"]),
    // Fresh and Go (Selena, Dec 2026): the candy aisle and the
    // basket aisle — gift baskets and shell baskets live HERE, in
    // Fresh and Go, sorted into their own aisles like everything else.
    ...MENU("candy", 299, [], "From the candy aisle at Fresh and Go — sweet things in crinkly wrappers.", ["milk chocolate bar", "dark chocolate bar", "chocolate truffles, a small box", "peanut butter cups, a pack", "candy-coated chocolates, a bag", "gummy bears, a bag", "sour gummy worms, a bag", "jelly beans, a bag", "fruit chews, a pack", "lollipops, a bunch", "rock candy sticks, a pack", "saltwater taffy, a bag", "caramels, a bag", "licorice twists, a bag", "peppermint candies, a bag", "candy canes, a box", "gumdrops, a bag", "peanut brittle, a box", "chocolate fudge, a slab", "marshmallow candies, a bag", "bubble gum, a pack", "cinnamon candies, a bag", "butterscotch candies, a bag", "gummy sea creatures, a bag"]),
    PI("gift basket full of fresh fruit", "basket", "other", 3499, [], "From the basket aisle at Fresh and Go: a woven gift basket filled with fresh fruit — apples, oranges, pears, and grapes, tied with a ribbon. Keep it at home, fill it for visiting friends, or send it to a friend by house number."),
    PI("gift basket of chocolates and sweets", "basket", "other", 3999, [], "From the basket aisle: a gift basket of chocolates, caramels, and sweet things, wrapped in crinkly cellophane with a bow."),
    PI("gift basket for a cozy spa day", "basket", "other", 4499, [], "From the basket aisle: a spa gift basket with bath salts, a soft washcloth, scented soap, and a candle."),
    PI("gift basket for the beach", "basket", "other", 3799, [], "From the basket aisle: a beach gift basket with sunscreen, a rolled beach towel, and room for shells."),
    PI("gift basket for a new baby", "basket", "other", 4299, [], "From the basket aisle: a soft gift basket for a new baby, with a plush toy and a tiny blanket."),
    PI("gift basket of coffee and cocoa", "basket", "other", 3599, [], "From the basket aisle: coffee, cocoa, and marshmallows in a gift basket with two mugs."),
    PI("gift basket of teas and honey", "basket", "other", 3399, [], "From the basket aisle: assorted teas and a jar of honey in a gift basket."),
    PI("gift basket of snacks for movie night", "basket", "other", 3299, [], "From the basket aisle: popcorn, candy, and salty snacks in a movie-night gift basket."),
    PI("gift basket of flowers", "basket", "other", 4599, [], "From the basket aisle: fresh flowers arranged in a gift basket, bright and fragrant."),
    PI("thank-you gift basket", "basket", "other", 3699, [], "From the basket aisle: a thank-you gift basket with jam, crackers, cheese, and a card that says thank you."),
    PI("birthday gift basket", "basket", "other", 3999, [], "From the basket aisle: a birthday gift basket with cake mix, candles, candy, and confetti."),
    PI("welcome-home gift basket", "basket", "other", 4199, [], "From the basket aisle: a welcome-home gift basket with bread, jam, fruit, and a little plant."),
    PI("shell basket with a woven handle, small", "basket", "supply", 1499, [], "From the basket aisle: a small woven shell basket with a handle — grab it and take it with you when you go to the beach, and your shells ride home safe. Equip it from your linen closet."),
    PI("shell basket with a woven handle, large", "basket", "supply", 2199, [], "From the basket aisle: a large woven shell basket with a sturdy handle, for serious shell collecting along the endless beach. Equip it from your linen closet."),
    PI("divided shell basket with little compartments", "basket", "supply", 2499, [], "From the basket aisle: a shell basket divided into little compartments, so plain shells, rare shells, and cool shells each get their own spot."),
    PI("mesh shell-collecting basket that shakes the sand out", "basket", "supply", 1799, [], "From the basket aisle: a mesh shell basket — the sand shakes right out through the mesh and only the shells stay."),
    PI("picnic basket with plates and cups inside", "basket", "supply", 4999, [], "From the basket aisle: a classic picnic basket with plates, cups, and room for sandwiches and lemonade."),
    PI("shopping basket with two handles", "basket", "supply", 1999, [], "From the basket aisle: a sturdy shopping basket with two handles for market trips."),
    PI("storage basket for blankets and cozy things", "basket", "supply", 2799, [], "From the basket aisle: a big soft storage basket, perfect for blankets and cozy things at home."),
    PI("empty gift basket ready to fill yourself", "basket", "supply", 1299, [], "From the basket aisle: an empty gift basket with ribbon, ready for you to fill with whatever a friend would love."),
    // Herb section (Selena, 2027-01-01): every herb in one aisle,
    // fresh and dried. Appended last so existing stock keys never shift.
    ...MENU("herbs", 249, [], "From the herb section at Fresh and Go — fresh bunches and dried jars of every herb, ready for cooking.", ["fresh cilantro, a big bunch", "fresh basil, a big bunch", "fresh parsley, a big bunch", "fresh mint, a big bunch", "fresh rosemary, one pack", "fresh thyme, one pack", "fresh oregano, one pack", "fresh dill, a big bunch", "fresh sage, one pack", "fresh chives, a big bunch", "fresh tarragon, one pack", "fresh bay leaves, one pack", "fresh lemongrass, one pack", "fresh epazote, a big bunch", "fresh marjoram, one pack", "dried oregano, one jar", "dried basil, one jar", "dried thyme, one jar", "dried rosemary, one jar", "dried parsley flakes, one jar", "dried dill weed, one jar", "dried sage, one jar", "dried mint, one jar", "dried cilantro, one jar", "dried chives, one jar", "dried tarragon, one jar", "dried marjoram, one jar", "dried bay leaves, one jar", "Italian herb blend, one jar", "herbes de Provence blend, one jar", "poultry herb blend, one jar", "Mexican oregano, one jar", "dried epazote, one jar"]),
  ],
  furniture: [
    PI("decorative bookshelf with carved snowflake ends", "bookshelf", "furniture", 18900, ["natural wood", "white", "dark walnut"], "A tall decorative bookshelf with carved snowflakes on the ends of every shelf — beautiful and sturdy, made to show off your books."),
    PI("plain sturdy bookshelf, five shelves", "bookshelf", "furniture", 9900, ["natural wood", "black", "white"], "A plain, sturdy five-shelf bookshelf that holds a whole library without wobbling."),
    PI("corner bookshelf that tucks into a corner", "bookshelf", "furniture", 12900, ["natural wood", "white"], "A corner bookshelf shaped to tuck neatly into a corner, with five triangular shelves that fan out like a quarter of a pie."),
    PI("ladder bookshelf that leans against the wall", "bookshelf", "furniture", 14900, ["natural wood", "dark walnut", "white"], "A ladder-style bookshelf that leans against the wall — the shelves get deeper toward the bottom, like steps for your books."),
    PI("glass-door bookcase with brass knobs", "bookshelf", "furniture", 26900, ["dark walnut", "black"], "An elegant bookcase with glass doors and little brass knobs — your books stay dust-free behind the glass, on display like treasures."),
    PI("low wide bookshelf, three long shelves", "bookshelf", "furniture", 11900, ["natural wood", "white", "black"], "A low, wide bookshelf with three long shelves — it doubles as a bench under a window or a stand for plants and photos."),
    PI("rotating bookshelf that spins all the way around", "bookshelf", "furniture", 21900, ["natural wood", "dark walnut"], "A rotating bookshelf on a smooth swivel base: shelves on all four sides, and it spins all the way around with one gentle push."),
    PI("wall-mounted floating shelves, set of three", "bookshelf", "furniture", 7900, ["natural wood", "white"], "Three floating shelves that mount on the wall with hidden brackets — books and treasures appear to float."),
    PI("rolling laundry basket on wheels", "basket", "supply", 3499, ["white", "gray"], "From the furniture store's home section: a tall rolling laundry basket on smooth wheels — roll it to the washer, in your unit or down at the shared laundromat."),
    PI("carry laundry basket with two handles", "basket", "supply", 1899, ["white", "sky blue"], "A sturdy carry laundry basket with a handle on each side, shaped to rest on your hip."),
    PI("cozy armchair with deep cushions", "chair", "furniture", 24900, ["cranberry red", "sage green", "cream"], "A cozy armchair with deep, sink-in cushions and wide arms — the reading chair of dreams."),
    PI("wooden coffee table with a lower shelf", "table", "furniture", 13900, ["natural wood", "dark walnut"], "A solid wooden coffee table with a lower shelf for books and blankets."),
    PI("soft area rug with a pine-tree pattern", "rug", "furniture", 8900, ["green and cream", "red and cream", "blue and white"], "A soft, thick area rug woven with a border of pine trees — warm under bare feet."),
    PI("table lamp with a warm glowing shade", "lamp", "furniture", 4900, ["cream shade", "red shade"], "A table lamp with a warm, glowing fabric shade and a switch that's easy to find by touch."),
    PI("dresser with six smooth drawers", "dresser", "furniture", 29900, ["natural wood", "white"], "A six-drawer dresser with smooth-gliding drawers and round wooden knobs."),
    ...SUPPLY_MENU("beds", 49900, ["natural oak","dark walnut","white painted wood","sage green upholstery","dusty blue upholstery","blush pink velvet","cream linen","charcoal gray"], "Comfort Overall — furniture shop bed, extremely descriptive. Tap, pick your color, Buy or Add to cart; after checkout it waits in your garage labeled by color and item, ready to place wherever you want. Stock rotates about every two minutes.", ["twin bed with a padded headboard","full bed with storage drawers underneath","queen bed with a tall tufted headboard","king bed, grand and wide with a carved headboard","canopy bed with sheer curtains","daybed that doubles as a sofa","bunk bed with a ladder and guard rails","adjustable bed that raises your head and feet"]),
    ...SUPPLY_MENU("sofas-loveseats", 69900, ["ocean teal velvet","dusty blue","sage green","cream bouclé","cranberry red","charcoal gray","blush pink","mustard gold","navy blue","forest green"], "Comfort Overall — furniture shop sofa or loveseat (a loveseat is a small two-person sofa), extremely descriptive. Pick your color; after checkout it waits in your garage labeled, like blue sofa, ready to place wherever you want.", ["three-seat sofa with deep cushions","loveseat, a small two-person sofa","sectional sofa with a chaise lounge end","sofa bed that folds out for guests","reclining sofa with cup holders","curved sofa, elegant and modern","leather sofa, buttery soft","sleeper loveseat for a guest room"]),
    ...SUPPLY_MENU("dining-sets", 89900, ["clear glass top with brass legs","frosted glass top with chrome legs","smoked glass top with black legs","solid oak wood","dark walnut wood","whitewashed pine wood","marble-look top with gold legs"], "Comfort Overall — furniture shop dining set, extremely descriptive glass and woods. Pick your finish; after checkout it waits in your garage labeled, ready to place wherever you want.", ["glass dining set for four, chairs with padded seats","glass dining set for six, chairs with curved backs","wooden dining set for six, bench on one side","round dining set for four, pedestal base","extendable dining set that grows for holidays","bistro dining set for two, cozy and small"]),
    ...SUPPLY_MENU("kitchenware-cutlery-tablecloths", 4999, ["stainless steel with walnut handles","stainless steel with black handles","gold-tone cutlery","butterflies in coral and gold on ivory","ocean waves in teal and seafoam","roses in blush and burgundy on cream","plaid in cranberry and cream","snowflakes in silver on navy"], "Comfort Overall — furniture shop kitchen and kitchenware section: cutlery and tablecloths live here with dining, extremely descriptive. After checkout they wait in your garage labeled, ready to place.", ["cutlery set for eight, forks knives and spoons","chef knife set in a wooden block","steak knives, a set of six","serving utensils set","tablecloth, rectangular, wrinkle-free","tablecloth, round, with a lace edge","table runner for the center of the table","cloth napkins, a set of eight"]),
    ...SUPPLY_MENU("kitchenware-plates", 2499, ["butterflies in coral and gold on ivory","ocean waves in teal and seafoam on white","roses in blush and burgundy on cream","snowflakes in silver on navy blue","lemons and green leaves on sunny yellow","seashells in peach and pearl on sand","plaid in cranberry and cream","stars in gold on midnight blue","plain glossy white","speckled stoneware in warm gray"], "Comfort Overall — furniture shop kitchenware: plates, extremely descriptive patterns and colors. After checkout they auto-put away in your kitchen cabinets, ready for your table.", ["dinner plates, a set of eight","salad plates, a set of eight","dessert plates, a set of eight","soup plates with a wide rim, a set of four","oval serving platter, large","round serving platter with handles","charger plates for fancy dinners, a set of four","kids divided plates, a set of four","pasta bowls, wide and shallow, a set of four","cereal bowls, deep and cozy, a set of eight"]),
    ...SUPPLY_MENU("kitchenware-bowls", 1999, ["ocean waves in teal and seafoam on white","butterflies in coral and gold on ivory","roses in blush and burgundy on cream","lemons and green leaves on sunny yellow","snowflakes in silver on navy blue","speckled stoneware in warm gray","plain glossy white","rainbow stripes on cream"], "Comfort Overall — furniture shop kitchenware: bowls, extremely descriptive. Auto-put away in your kitchen cabinets after checkout.", ["mixing bowls, a nesting set of five","serving bowl, large and deep","salad bowl with wooden servers","fruit bowl for the counter","ramen bowls with chopstick rests, a set of four","ice cream bowls, a set of six","popcorn bowl, extra large for movie night","salsa and dip bowls, a set of three"]),
    ...SUPPLY_MENU("kitchenware-cups-glasses-mugs", 1799, ["butterflies in coral and gold on ivory","ocean waves in teal and seafoam","roses in blush and burgundy on cream","snowflakes in silver on navy blue","lemons on sunny yellow","seashells in peach and pearl","clear glass with gold rim","frosted glass, seafoam green","speckled stoneware in warm gray","hearts in cranberry on cream"], "Comfort Overall — furniture shop kitchenware: cups, glasses, and mugs, extremely descriptive. Auto-put away in your kitchen cabinets after checkout.", ["coffee mugs, a set of eight","tea cups with saucers, a set of six","drinking glasses, tall, a set of eight","drinking glasses, short tumblers, a set of eight","wine glasses, a set of six","champagne flutes, a set of six","juice glasses, a set of six","espresso cups, tiny and cute, a set of four","hot chocolate mugs, extra large, a set of four","water pitcher with matching glasses","kids sippy cups with lids, a set of four","travel mugs with lids, a set of two"]),
    ...SUPPLY_MENU("kitchenware-cutlery-more", 2999, ["stainless steel with walnut handles","stainless steel with black handles","gold-tone cutlery","rose-gold cutlery","butterfly handles in coral and gold","ocean wave handles in teal","rainbow titanium cutlery"], "Comfort Overall — furniture shop kitchenware: more cutlery, extremely descriptive. Auto-put away in your kitchen cabinets after checkout.", ["dinner forks, a set of eight","salad forks, a set of eight","tablespoons, a set of eight","teaspoons, a set of eight","butter knives, a set of eight","soup spoons, a set of eight","serving spoons and forks, a set of four","chopsticks, a set of eight pairs","kids cutlery set with rounded edges","cutlery organizer tray for the drawer"]),
  ],
  bookstore: [
    PI("cozy winter mystery novel in print", "book", "book", 1699, ["paperback", "hardcover"], "A cozy mystery set in a snowy town — print edition, with a ribbon bookmark in the hardcover."),
    PI("braille edition of a classic Christmas story collection", "book", "book", 2400, ["braille"], "A braille edition of classic Christmas stories, embossed on thick, crisp braille paper — yours to keep and re-read."),
    PI("cookbook of holiday baking recipes in print", "book", "book", 1999, ["paperback", "hardcover"], "A holiday baking cookbook full of cookies, cakes, and pies, with step-by-step instructions."),
    PI("large-print book of winter poems", "book", "book", 1499, ["large print"], "A large-print collection of winter poems — snow, stars, and fireside evenings."),
    ...["gardening","ocean","science","history","literature","music","space","animals","cooking","art","geography","weather","inventions","sports","fashion","plants","human body","cars","movies","languages","holidays","famous people","baking","pets"].map((t)=>PI(`book about ${t} — read about ${t} on your bookshelf`, "book", "book", 1499, ["hardcover","paperback","braille","large print"], `Supreme Reads — bookstore: a real book about ${t}. Buy it, it goes on your bookshelf at home, tap your bookshelf, Read about ${t}, and learn real facts — different facts from the library, and your ${t} intelligence grows.`)),
  ],
  library: [
    PI("library card — free", "library card", "service", 0, ["standard"], "Your Marina Coast library card. It's free, and it lets you borrow books, braille books, and audiobooks."),
  ],
  carshop: [
    PI("reliable sedan car, good on snowy roads", "car", "car", 1850000, ["silver", "red", "navy blue", "white"], "A reliable four-door sedan with heated seats, great snow tires, and a smooth, quiet ride — the sensible Marina Coast car."),
    PI("cozy SUV car with room for the whole family", "car", "car", 2690000, ["black", "forest green", "burgundy", "silver"], "A roomy SUV with all-wheel drive, a big trunk, and seats that fold flat — built for family trips and winter roads."),
    PI("little hatchback car, easy to park", "car", "car", 1490000, ["sky blue", "red", "yellow", "white"], "A cheerful little hatchback — easy to park, great on gas, and warmer than it looks."),
    PI("pickup truck with a covered bed", "car", "car", 2390000, ["black", "white", "dark blue"], "A sturdy pickup truck with a covered bed for hauling furniture, trees, and everything else."),
    PI("family minivan with sliding doors", "car", "car", 2490000, ["silver", "burgundy", "white"], "A family minivan with sliding doors on both sides, three rows of seats, and room for kids, pets, and groceries all at once."),
    PI("convertible with a soft top that folds down", "car", "car", 2890000, ["red", "sky blue", "cream"], "A convertible with a soft top that folds down at the touch of a button — for summer drives with the wind in your hair."),
    PI("quiet electric car that charges at home", "car", "car", 2790000, ["white", "silver", "teal"], "A quiet electric car — no engine roar, just a soft hum — that charges overnight at the complex and glides around town."),
    PI("big diesel truck for hauling and deliveries", "truck", "car", 3290000, ["black", "dark blue", "white"], "A big diesel truck, the kind delivery and hauling jobs run on: a deep diesel rumble, a tall cab, and a bed that swallows furniture whole. This is the truck a commercial license lets you drive for work."),
  ],
  antique: [
    PI("antique brass pocket watch that still ticks", "collectible", "other", 14500, ["brass"], "A real antique: a brass pocket watch, heavy in the hand, that still ticks when you wind it. A collector's piece."),
    PI("antique porcelain doll in a velvet dress", "collectible", "other", 9800, ["velvet dress"], "An antique porcelain doll with a hand-painted face and a deep red velvet dress — delicate and collectible."),
    PI("antique wooden music box that plays a waltz", "collectible", "other", 17500, ["dark walnut"], "An antique wooden music box: wind the key and it plays a slow, beautiful waltz on real metal tines."),
    PI("antique silver locket on a chain", "collectible", "other", 8200, ["silver"], "An antique silver locket with flowers engraved on the front, opening to hold two tiny photos."),
    PI("old-school musical jewelry box with a turning dancer", "collectible", "other", 15900, ["rosewood"], "A collector's treasure that only turns up now and then: an old-school musical jewelry box in rosewood. Lift the lid and a tiny dancer turns slowly while the mechanism plays a delicate waltz, and the velvet trays inside hold rings and earrings."),
    PI("antique toy train with a door sensor — it sounds when someone comes to your house", "collectible", "other", 18900, ["green and brass"], "A rare collector's find: a heavy antique toy train, engine and three cars, with a little sensor you set by your front door. Place it in your home and when someone comes up to the house, the train makes a real train sound — chuffing and a soft whistle — to let you know a visitor is near."),
    PI("fine antique cutlery set in a velvet-lined case", "collectible", "other", 12400, ["silver"], "A collector's cutlery set: twelve place settings of fine silverware with carved handles, nested in a velvet-lined wooden case. For dinners that matter."),
  ],
  thrift: [
    PI("gently used winter coat, warm and clean", "coat", "outerwear", 2200, ["red", "black", "teal"], "A thrift-shop treasure: a gently used winter coat, freshly cleaned, warm and sturdy — a fraction of the new price."),
    PI("gently used sweater with a snowflake pattern", "sweater", "top", 950, ["cream", "gray", "burgundy"], "A soft, gently used sweater with a snowflake pattern, checked and cleaned by the thrift shop."),
    PI("secondhand board game, all pieces counted", "game", "toy", 700, ["classic edition"], "A secondhand board game — the thrift shop counted every piece, so it's complete and ready to play."),
    PI("vintage vinyl record of Christmas carols", "record", "other", 1200, ["classic carols"], "A vintage vinyl record of Christmas carols in good playing condition — crackle and all."),
    PI("secondhand wooden bookshelf, sturdy and scrubbed clean", "bookshelf", "furniture", 3900, ["natural wood"], "A thrift-shop bookshelf: solid wood, scrubbed clean, with one honest scratch on the side and years of life left in it."),
    PI("gently used table lamp with a warm shade", "lamp", "furniture", 1100, ["cream shade"], "A gently used table lamp, tested and working, with a warm fabric shade — a few dollars for a cozier room."),
  ],
  phone: [
    PI("modern smartphone with a big bright screen and voice assistant", "phone", "phone", 79900, ["black", "white", "purple", "sky blue"], "A modern smartphone: big bright screen, a friendly voice assistant, a great camera, and accessibility features built in from the first setup screen."),
    PI("smartphone with the biggest screen and longest battery", "phone", "phone", 109900, ["black", "white", "gold"], "The flagship phone: the biggest screen in the shop, a battery that lasts two days, and the fastest chip they make."),
    PI("simple flip phone with big buttons", "phone", "phone", 9900, ["black", "red"], "A simple flip phone with big, easy-to-feel buttons and a loud, clear speaker."),
    PI("phone case with a snowflake design", "case", "phone", 2499, ["clear with snowflakes", "red", "navy blue"], "A sturdy phone case decorated with snowflakes — pretty and protective."),
  ],
  daycare: [
    PI("one day of daycare with lunch and nap time", "daycare day", "service", 4500, ["weekday"], "A full day at the Marina Coast daycare: play time, a hot lunch, story time, and a cozy nap — for your little one while you work or shop."),
    PI("wooden toy train set from the daycare shop corner", "toy train", "toy", 3400, ["natural wood"], "A wooden toy train set with smooth tracks and magnetic cars, from the little shop corner at the daycare."),
  ],
  bank: [
    PI("bank account starter kit — free to open", "account", "service", 0, ["checking"], "Open a Harbor Bank checking account: a debit card, an account number, and friendly tellers. Free to open."),
  ],
  dmv: [
    PI("state ID card application fee", "id card", "service", 2500, ["standard"], "The fee for a Marina Coast state ID card at the DMV — photo, signature, and the card mailed to your home."),
  ],
  hospital: [
    PI("warm hospital blanket from the gift shop", "blanket", "other", 1800, ["white", "light blue"], "A warm, soft blanket from the hospital gift shop — the cozy kind they wrap around patients."),
    PI("get-well flower bouquet from the gift shop", "flowers", "other", 2900, ["mixed winter flowers", "red roses", "white lilies"], "A fresh get-well bouquet from the hospital gift shop, arranged this morning."),
  ],
  leasing: [
    PI("apartment complex brochure — free", "brochure", "book", 0, ["standard"], "A free brochure from the leasing office: every apartment style in the complex, the amenities on the first floor, and the pet policy, all in one friendly booklet."),
  ],
  cityhall: [
    PI("printed list of today's job postings — free", "job postings", "service", 0, ["standard"], "A printed list of every job posted on the Job Center job board today — take it home free and apply from the Jobs list, or apply right here at the Job Center."),
    PI("city services guide — free", "guide", "book", 0, ["standard"], "A free guide to Marina Coast's city services: the library, the DMV, the bank, permits, and who to call for what."),
  ],
  park: [
    PI("bag of birdseed for the park ducks", "birdseed", "other", 400, ["regular"], "A small bag of birdseed from the park kiosk — the ducks and sparrows will love you."),
    PI("hot roasted chestnuts from the park cart", "snack", "food", 600, ["regular"], "A paper cone of hot roasted chestnuts from the park cart — warm in your hands on a cold day."),
  ],
  // Bulk Supplies — bulk supplies store (Selena's name, plain label
  // underneath). Massive bags and cases for the bakery and café.
  // Buying here and finishing checkout sends the supplies straight to
  // the bakery's back room automatically (see finishCheckout) — they
  // never land in your wardrobe.
  bulk: [
    ...SUPPLY_MENU("bulk-baking", 2899, [], "A massive bulk bag for the bakery back room — twenty pounds and bigger. It goes to the bakery automatically when you check out.", ["25-pound bag of all-purpose flour", "50-pound bag of all-purpose flour", "25-pound bag of granulated sugar", "20-pound bag of powdered sugar", "20-pound bag of brown sugar", "25-pound bag of cake flour", "big tub of cocoa powder", "big can of baking powder", "big box of baking soda", "brick of baker's yeast", "big bottle of vanilla extract", "big jar of ground cinnamon", "case of butter", "case of eggs, flats stacked high", "crate of milk", "case of cream cheese", "case of heavy cream", "case of condensed milk", "case of evaporated milk", "big bag of chocolate chips", "big bag of chopped nuts", "case of fruit cocktail cans", "case of jello gelatin mix", "big bag of marshmallows"]),
    ...SUPPLY_MENU("bulk-sprinkles", 1499, [], "A big jar of sprinkles for the bakery — every kind and color. It goes to the bakery automatically when you check out.", ["big jar of rainbow sprinkles", "big jar of chocolate sprinkles", "big jar of pink sprinkles", "big jar of blue sprinkles", "big jar of red sprinkles", "big jar of green sprinkles", "big jar of gold sprinkles", "big jar of silver sprinkles", "big jar of pastel sprinkles", "big jar of star-shaped sprinkles", "big jar of heart-shaped sprinkles", "big jar of snowflake sprinkles", "big jar of Christmas sprinkles", "big jar of Halloween sprinkles"]),
    ...SUPPLY_MENU("bulk-cafe", 3499, [], "Bulk café supplies — coffee, tea, boba, and cocoa by the case. It goes to the bakery automatically when you check out.", ["20-pound bag of coffee beans", "20-pound bag of espresso beans", "case of assorted teas", "big bag of boba tapioca pearls", "big jug of honey", "case of lemon juice bottles", "big tub of hot chocolate mix", "case of whipped cream cans", "big bottle of peppermint syrup", "big bottle of caramel syrup", "case of café cups and lids", "case of straws"]),
    ...SUPPLY_MENU("bulk-supplies", 1999, [], "Bakery working supplies by the case. It goes to the bakery automatically when you check out.", ["case of cupcake liners", "case of cake boxes", "case of pie tins", "box of piping bags", "rolls of parchment paper", "case of bakery bags", "case of takeout trays"]),
    // ALL the baking and restaurant supplies, in bulk (Selena, Dec
    // 2026): every flour, sugar, flavor, filling, dairy case, café
    // case, restaurant staple, and working supply a bakery or
    // restaurant needs. Appended so existing stock keys never shift;
    // checkout delivers everything to the bakery back room.
    ...SUPPLY_MENU("bulk-flours", 2699, [], "Bulk flour varieties for the bakery back room — big bags, delivered automatically at checkout.", ["50-pound bag of bread flour", "25-pound bag of whole wheat flour", "25-pound bag of masa harina corn flour", "25-pound bag of cornmeal", "25-pound bag of self-rising flour", "big bag of almond flour", "big bag of pastry flour", "big bag of gluten-free flour blend", "20-pound bag of turbinado sugar", "big bag of dark brown sugar", "big bag of light brown sugar", "big bag of confectioners powdered sugar", "case of molasses bottles", "case of corn syrup bottles", "case of agave syrup bottles", "big bag of kosher salt", "big canister of table salt", "big box of cornstarch", "case of shortening tubs", "big tub of lard", "big jug of canola oil", "case of olive oil bottles", "big jug of vegetable oil"]),
    ...SUPPLY_MENU("bulk-flavors", 1899, [], "Bulk flavors, spices, and leaveners for the bakery — big jars and cases, delivered automatically at checkout.", ["big bottle of almond extract", "big bottle of lemon extract", "big bottle of orange extract", "big bottle of peppermint extract", "big bottle of maple extract", "big bottle of rose water", "big bottle of orange blossom water", "big jar of ground nutmeg", "big jar of ground ginger", "big jar of ground cloves", "big jar of allspice", "big jar of cardamom", "big jar of cream of tartar", "big box of pectin", "big box of gelatin sheets", "big bag of cinnamon sticks", "brick of instant yeast", "case of active dry yeast packets", "big bag of cocoa nibs"]),
    ...SUPPLY_MENU("bulk-fillings", 3299, [], "Bulk chocolate, fillings, fruit, and nuts for the bakery — cases and big bags, delivered automatically at checkout.", ["big bag of white chocolate chips", "big bag of dark chocolate chunks", "big bag of chocolate melting wafers", "case of chocolate almond bark", "case of apple pie filling cans", "case of cherry pie filling cans", "case of blueberry pie filling cans", "case of lemon curd jars", "case of dulce de leche cans", "case of cajeta caramel jars", "case of hazelnut spread tubs", "case of peanut butter tubs", "case of strawberry jam jars", "big bag of raisins", "big bag of dried cranberries", "big bag of dried apricots", "big bag of shredded coconut", "big jar of candied cherries", "case of canned pumpkin", "case of applesauce jars", "big bag of sliced almonds", "big bag of pecan halves", "big bag of walnut pieces", "big bag of shelled peanuts", "big tub of vanilla frosting", "big tub of chocolate frosting", "big tub of buttercream frosting"]),
    ...SUPPLY_MENU("bulk-dairy", 3799, [], "Bulk dairy and eggs for the bakery and restaurant — cases from the cold room, delivered automatically at checkout.", ["case of sour cream tubs", "case of plain yogurt tubs", "crate of buttermilk", "case of half and half cartons", "case of shredded mozzarella cheese", "case of shredded cheddar cheese", "case of shredded Mexican blend cheese", "big tub of grated parmesan cheese", "case of queso fresco rounds", "case of sliced American cheese", "case of salted butter", "case of unsalted butter", "flats of brown eggs, stacked high"]),
    ...SUPPLY_MENU("bulk-cafe-cases", 2999, [], "More bulk café supplies — cases for the coffee and tea counter, delivered automatically at checkout.", ["case of sugar packets", "case of sweetener packets", "case of creamer cups", "case of flavored coffee creamer bottles", "big bottle of vanilla syrup", "big bottle of hazelnut syrup", "case of chamomile tea boxes", "case of peppermint tea boxes", "case of chai tea boxes", "case of hibiscus tea boxes", "big bag of matcha powder", "case of oat milk cartons", "case of almond milk cartons", "case of orange juice bottles", "case of lemonade bottles", "case of bottled water", "case of coffee sleeves", "case of stir sticks"]),
    ...SUPPLY_MENU("bulk-restaurant", 3999, [], "Bulk restaurant staples — rice, pasta, beans, tortillas, and sauces by the case, delivered automatically at checkout.", ["25-pound bag of long grain rice", "25-pound bag of jasmine rice", "case of penne pasta", "case of spaghetti pasta", "case of elbow macaroni pasta", "case of lasagna noodles", "25-pound bag of dry pinto beans", "25-pound bag of dry black beans", "case of canned refried beans", "case of canned black beans", "case of flour tortillas, burrito size", "case of corn tortillas", "case of tostada shells", "case of canned diced tomatoes", "case of tomato sauce cans", "case of marinara sauce jars", "case of salsa roja jars", "case of salsa verde jars", "case of pickled jalapeños jars", "big bag of dried guajillo chiles", "big bag of dried ancho chiles", "case of chipotle peppers in adobo", "case of chicken broth cartons", "case of vegetable broth cartons"]),
    ...SUPPLY_MENU("bulk-meats", 4999, [], "Bulk restaurant meats, seafood, and frozen cases — delivered automatically at checkout.", ["case of frozen chicken breasts", "case of frozen chicken wings", "case of ground beef patties", "case of burger patties", "case of bacon packs", "case of breakfast sausage links", "case of chorizo sausage", "case of sliced deli ham", "case of sliced deli turkey", "case of pepperoni slices", "case of hot dogs", "case of frozen shrimp", "case of salmon fillets", "case of tilapia fillets", "case of frozen french fries", "case of hash browns patties", "case of frozen mixed vegetables", "case of pizza dough balls", "case of pizza sauce cans"]),
    ...SUPPLY_MENU("bulk-condiments", 2499, [], "Bulk condiments and dressings for the restaurant — cases and jugs, delivered automatically at checkout.", ["case of ketchup bottles", "case of mustard bottles", "case of mayonnaise jars", "case of ranch dressing bottles", "case of Italian dressing bottles", "case of barbecue sauce bottles", "case of soy sauce bottles", "case of apple cider vinegar bottles", "case of white vinegar jugs", "case of hot sauce bottles", "big jug of frying oil", "case of cooking spray cans"]),
    ...SUPPLY_MENU("bulk-working", 2199, [], "Bakery and restaurant working supplies — pans, paper, gloves, and cleaning by the case, delivered automatically at checkout.", ["rolls of aluminum foil", "rolls of plastic wrap", "case of sheet pans", "case of muffin tins", "case of loaf pans", "case of round cake pans", "set of big mixing bowls", "box of whisks", "box of spatulas", "box of piping tips", "set of rolling pins", "set of measuring cups and spoons"]),
    ...SUPPLY_MENU("bulk-paper-cleaning", 2199, [], "Paper goods, gloves, and cleaning cases for the bakery and restaurant, delivered automatically at checkout.", ["case of paper doilies", "case of napkins", "case of paper plates", "case of cutlery sets", "case of to-go containers", "case of soup cups with lids", "box of disposable gloves", "case of aprons", "box of hair nets", "case of hand sanitizer bottles", "big jug of dish soap", "big jug of floor cleaner", "case of trash bags", "case of paper towels"]),
  ],
  // the pet shop (named by Selena, exactly "the pet shop"). The pets
  // themselves are adopted through adoptPetFromCuddly below so they land
  // in the saved pets system; this catalog is the food and supplies,
  // bought with the same cart and checkout as every other shop. `type`
  // doubles as the shelf group in the shop (food, comfort, walks, fish
  // and aquarium, bird and turtle homes).
  cuddly: [
    PI("cat food, a big bag of crunchy kibble", "pet-food", "supply", 1899, ["chicken", "salmon"], "A big bag of crunchy cat kibble from the pet shop. It rattles happily when you shake it, and every cat in earshot comes running."),
    PI("dog food, a big bag of hearty kibble", "pet-food", "supply", 2499, ["chicken and rice", "beef"], "A big, hearty bag of dog kibble from the pet shop, enough for many happy dinners."),
    PI("cat treats, a pouch of soft little bites", "pet-food", "supply", 649, ["salmon", "chicken"], "A pouch of soft cat treats — shake the pouch and your cat will appear like magic."),
    PI("dog treats, a bag of chewy biscuits", "pet-food", "supply", 799, ["peanut butter", "bacon"], "A bag of chewy dog biscuits, perfect for training, tricks, and being a very good dog."),
    PI("bird seed mix, a bag for budgies and cockatiels", "pet-food", "supply", 849, ["classic mix", "millet spray pack"], "A bag of bird seed mix with millet, oats, and sunflower — a little feast for a budgie or cockatiel."),
    PI("tropical fish flakes, a tub", "pet-food", "supply", 699, ["tropical flakes", "goldfish flakes"], "A tub of fish flakes. A pinch on the water and the whole tank comes up to dinner."),
    PI("turtle pellets, a tub of floating food", "pet-food", "supply", 999, ["classic pellets"], "A tub of floating turtle pellets, sized for a little turtle's mouth and packed with good things."),
    PI("ceramic food and water bowl set, two heavy bowls", "pet-comfort", "supply", 1699, ["sky blue", "cream", "sage green", "cranberry red"], "Two heavy ceramic bowls — one for food, one for water — with paw prints around the rim. Heavy enough that no pet tips them over."),
    PI("plush round pet bed, soft and squishy", "pet-comfort", "other", 3499, ["cream", "dusty blue", "sage green", "blush pink"], "A plush, round pet bed with a squishy raised edge to rest a chin on. Cats and small dogs sink in and sigh."),
    PI("cozy fleece pet blanket", "pet-comfort", "other", 1499, ["dusty blue", "cream", "sage green"], "A soft fleece blanket just for your pet — for the bed, the couch, or a lap that needs warming."),
    PI("cat scratching post wrapped in sisal rope", "pet-comfort", "other", 3999, ["natural rope", "gray"], "A sturdy scratching post wrapped in rough sisal rope, with a dangling toy on top. Saves your furniture and makes a cat very proud."),
    PI("catnip mouse toy that crinkles", "pet-comfort", "toy", 599, ["gray", "pink", "purple"], "A little mouse toy stuffed with catnip that crinkles when batted — a cat's favorite kind of trouble."),
    PI("squeaky plush dog toy", "pet-comfort", "toy", 899, ["bone shape", "duck shape", "ball shape"], "A soft plush dog toy with a squeaker inside. Squeeze, squeak, throw, repeat — pure dog joy."),
    PI("litter box with a scoop and a bag of litter", "pet-comfort", "supply", 2799, ["gray", "sky blue"], "Everything a cat needs: a roomy litter box, a scoop, and a first bag of litter."),
    PI("pet carrier with a soft blanket inside", "pet-comfort", "supply", 4499, ["gray", "sky blue", "blush pink"], "A sturdy pet carrier with air holes, a handle on top, and a soft blanket inside — for trips to the vet and everywhere else."),
    PI("gentle pet shampoo and grooming brush set", "pet-comfort", "supply", 1599, ["oatmeal", "lavender"], "Gentle pet shampoo with a soft grooming brush — bath day, made calm and sweet-smelling."),
    PI("padded dog leash, six feet long", "pet-walk", "supply", 1799, ["cranberry red", "navy blue", "sage green", "purple"], "A padded six-foot dog leash with a soft handle that doesn't dig into your hand and a sturdy clip that clicks shut."),
    PI("adjustable dog collar with a name tag", "pet-walk", "supply", 1299, ["cranberry red", "navy blue", "sage green", "purple"], "An adjustable dog collar with a jingly name tag, so everyone knows whose good dog this is."),
    PI("cat collar with a little bell", "pet-walk", "supply", 999, ["pink", "sky blue", "purple", "red"], "A soft breakaway cat collar with a tiny bell that tinkles as your cat pads around the apartment."),
    PI("cat harness and leash set for gentle walks", "pet-walk", "supply", 2199, ["sage green", "blush pink", "sky blue"], "A gentle cat harness with its own leash, for brave cats who want to explore the park with you."),
    PI("glass aquarium tank, twenty gallons, with a lighted lid", "pet-fish", "other", 7999, ["clear glass"], "A twenty-gallon glass aquarium with a lighted lid — a whole glowing underwater world for your fish, if your apartment doesn't already have a built-in aquarium."),
    PI("aquarium filter that keeps the water clear", "pet-fish", "supply", 2999, ["standard"], "A quiet aquarium filter that keeps the water clear and healthy, humming softly in the corner of the tank."),
    PI("aquarium gravel and silk plant decoration set", "pet-fish", "supply", 1999, ["river stones", "rainbow gravel"], "Gravel for the tank floor plus silk plants and a little castle for fish to swim through and hide in."),
    PI("aquarium water conditioner, a bottle", "pet-fish", "supply", 899, ["standard"], "Water conditioner that makes tap water safe for fish — a few drops with every water change."),
    PI("roomy bird cage with perches and food cups", "pet-homes", "other", 6499, ["white", "black", "sage green"], "A roomy bird cage with wooden perches, food and water cups, and a swing — a proper home for a budgie or cockatiel."),
    PI("bird perch swing with a little bell", "pet-homes", "toy", 1199, ["natural wood"], "A wooden perch swing with a little bell — birds love to swing, sing, and ring it."),
    PI("turtle habitat tank with a basking rock and lamp", "pet-homes", "other", 8999, ["clear glass"], "A turtle habitat: a wide tank with water on one side, a basking rock to climb out on, and a warm lamp to bask under like royalty."),
    PI("turtle basking lamp bulb, a spare", "pet-homes", "supply", 1299, ["warm white"], "A spare basking lamp bulb for your turtle's habitat, so the sunny spot never goes dark."),
    PI("bunny food pellets, a big bag", "pet-food", "supply", 1499, ["classic pellets", "garden mix"], "A big bag of bunny pellets from the pet shop. Shake the bag and a bunny will come hopping — boing, boing."),
    PI("timothy hay for bunnies, a big bale bag", "pet-food", "supply", 1699, ["classic hay"], "A big bag of sweet-smelling timothy hay — the heart of a bunny's diet and their favorite thing to munch."),
    PI("bunny treats, a pouch of dried apple bites", "pet-food", "supply", 649, ["apple", "carrot"], "A pouch of bunny treats for training, trust, and very happy hopping."),
    PI("cozy bunny hutch with a ramp and a hidey house", "pet-homes", "other", 8999, ["natural wood", "white"], "A cozy bunny hutch with a ramp, a hidey house to nap in, and room to hop — boing — from one end to the other."),
    PI("bunny chew sticks and a willow ball", "pet-comfort", "toy", 899, ["willow", "apple wood"], "Chew sticks and a willow ball for a bunny's ever-growing teeth — gnawing is bunny joy."),
    PI("bunny litter box with paper litter", "pet-comfort", "supply", 1999, ["gray", "sage green"], "A low bunny litter box with soft paper litter — bunnies learn it fast, especially near the hay."),
  ],
  // The odds-and-ends shop (Selena, Dec 2026): baskets and useful things (nets are sold at Fresh and Go);
  // useful things that do not belong in the mall or in Fresh and Go.
  // Casting nets themselves are bought in the nets panel at the top
  // of the shop (buyNet), so they land in the nets system; the
  // shelves below are the useful odds and ends.
  oddsends: [
    ...SUPPLY_MENU("linens-throw-blankets", 3499, ["dusty blue solid plush","blue geometric diamonds on cream","butterflies in coral, teal, and gold on ivory","honeybees and wildflowers on sage green","ocean waves in deep teal and seafoam","sunset stripes in coral, peach, and plum","snowflakes in silver on midnight blue","roses in blush pink and burgundy on cream","seashells in sand, pearl, and aqua","plaid in cranberry, forest green, and cream"], "Cozy Linens — linen shop throw blanket, extremely descriptive pattern and colors, thick and soft. Stock rotates every minute and a half to two minutes.", ["plush throw blanket, thick and cloud-soft","knitted throw blanket with tassels","fleece throw blanket, extra large","woven throw blanket with a fringe edge","weighted cozy throw blanket","reversible throw blanket, pattern on both sides","chenille throw blanket, velvety soft","cotton throw blanket for warm nights"]),
    ...SUPPLY_MENU("linens-scarves", 1999, ["butterflies in coral and gold","honeybees on sage green","ocean waves in teal and seafoam","roses in blush and burgundy","plaid in cranberry and cream","snowflakes in silver on navy","seashells in sand and aqua","sunset ombre coral to plum"], "Cozy Linens — linen shop scarf, extremely descriptive pattern and colors. Scarves rotate like the blankets.", ["soft knit scarf","silky scarf that drapes","chunky winter scarf","light spring scarf","infinity scarf, a cozy loop","fringed scarf, long and warm"]),
    ...SUPPLY_MENU("linens-rugs", 7999, ["ocean waves in teal, seafoam, and sand","butterflies and honeybees on ivory","geometric diamonds in dusty blue and cream","roses and vines in blush and sage","sunset medallion in coral and plum"], "Cozy Linens — linen shop rug, extremely descriptive pattern and colors.", ["decorative area rug, thick and soft","runner rug for a hallway","round rug with a medallion center","bath mat, plush and absorbent","bath mat with seashells","kitchen rug, cushioned for standing"]),
    ...SUPPLY_MENU("linens-sheets", 5999, ["twin size","full size","queen size","king size"], "Cozy Linens — linen shop sheet set. Pick your bed size: if you have that size bed, the right-size sheets go on your bed. Patterns extremely descriptive.", ["butterfly and honeybee fitted sheet set — coral and gold butterflies, tiny golden honeybees, and wildflowers on ivory","ocean wave sheet set — deep teal waves with seafoam crests on pearl white","rose garden sheet set — blush pink and burgundy roses with sage leaves on cream","starry night sheet set — silver stars and moons on midnight blue","seashell sheet set — sand, pearl, and aqua shells scattered on soft white","sunset stripe sheet set — coral, peach, and plum stripes fading into each other"]),
    ...SUPPLY_MENU("linens-pillows-curtains-towels-quilts", 3999, ["butterflies in coral and gold on ivory","honeybees and wildflowers on sage","ocean waves in teal and seafoam","roses in blush and burgundy","snowflakes in silver on navy","plaid in cranberry and cream"], "Cozy Linens — linen shop, extremely descriptive pattern and colors. Towels go to your bathroom; blankets and quilts to your room.", ["decorative pillow, plump and soft","decorative pillow with tassels","curtains, a pair, light-filtering","curtains, a pair, blackout for sleepy mornings","bath towels, a thick set of two","hand towels, a set of four","quilt, hand-stitched look, warm and heavy","quilt, light summer weight"]),
  ],
  selfcare: [
    ...SUPPLY_MENU("selfcare-teeth-hairbrushes", 999, ["soft bristles","medium bristles","bamboo handle","ocean blue","blush pink"], "Self care — self-care store. It goes to your bathroom at home; move it any time from its popup.", ["toothbrush, soft and gentle","electric toothbrush with a timer","hairbrush, cushioned for detangling","wide-tooth comb for wet hair","boar bristle hairbrush for shine","detangling brush for curly hair"]),
    ...SUPPLY_MENU("selfcare-hair-women", 1499, ["coconut","argan oil","rose","vanilla","unscented"], "Self care — self-care store hair care for women. Goes to your bathroom.", ["hair serum for shine and frizz","leave-in conditioner spray","hair mask, deep repair","heat protectant spray","curl cream for defined curls","dry shampoo for busy mornings","hair oil for dry ends"]),
    ...SUPPLY_MENU("selfcare-hair-men", 1399, ["cedarwood","mint","sandalwood","unscented"], "Self care — self-care store hair care for men. Goes to your bathroom.", ["men's hair pomade, medium hold","men's hair gel, strong hold","beard oil, softening","beard balm","men's 2-in-1 shampoo and conditioner","scalp scrub for men"]),
    ...SUPPLY_MENU("selfcare-skin-beauty", 1799, ["rose","aloe vera","cucumber","vitamin C","hyaluronic acid"], "Self care — self-care store skin care and beauty. Goes to your bathroom.", ["gentle face cleanser","moisturizing face cream","face mask, hydrating sheet mask","face mask, clay mask in a jar","sunscreen for face, SPF 50","lip balm with shea butter","body lotion, rich and creamy","hand cream for dry hands","eye cream for tired eyes","toner, alcohol-free and gentle"]),
  ],
  seashop: [],
  beach: [],
  pier: [],
  castingdock: [],
  houses: [],
  atm: [],
  adoption: [
    PI("welcome-home basket for a newly adopted child", "adoption-supplies", "other", 3999, ["cream", "sky blue", "light pink", "sage green"], "From the Marina Family Center — adoption center: a welcome-home basket with a soft blanket, a plush toy, a picture book, and a framed family certificate."),
    PI("family photo album, our story together", "adoption-supplies", "book", 2499, ["cream", "navy blue", "burgundy"], "From the Marina Family Center — adoption center: a family photo album for your story together, first page ready for adoption day."),
    PI("growth chart for the wall, ocean animals", "adoption-supplies", "other", 1999, ["ocean animals", "stars", "rainbow"], "From the Marina Family Center — adoption center: a wall growth chart to mark how tall your child grows, year by year."),
  ],
  bath: [
    ...SUPPLY_MENU("bath-shampoo", 1299, ["lavender", "coconut", "ocean breeze", "vanilla", "unscented"], "Shampoo from All Things Bath — bath shop.", ["moisturizing shampoo", "clarifying shampoo", "curly hair shampoo", "color-safe shampoo", "dandruff shampoo", "kids tear-free shampoo", "shampoo bar, solid"]),
    ...SUPPLY_MENU("bath-conditioner", 1299, ["lavender", "coconut", "ocean breeze", "vanilla", "unscented"], "Conditioner from All Things Bath — bath shop.", ["moisturizing conditioner", "deep conditioner mask", "leave-in conditioner", "curly hair conditioner", "detangling spray conditioner", "conditioner bar, solid"]),
    ...SUPPLY_MENU("bath-body-wash", 1199, ["lavender", "coconut", "ocean breeze", "vanilla bean", "eucalyptus mint", "unscented"], "Body wash from All Things Bath — bath shop.", ["creamy body wash", "foaming body wash", "exfoliating body wash", "sensitive skin body wash", "kids bubble body wash", "body wash with shea butter"]),
    ...SUPPLY_MENU("bath-soap-bars", 899, ["lavender", "oatmeal honey", "charcoal", "rose", "sea salt", "unscented"], "A soap bar from All Things Bath — bath shop.", ["handmade soap bar", "oatmeal soap bar", "charcoal soap bar", "goat milk soap bar", "sea salt soap bar", "soap bar gift set of three"]),
    ...SUPPLY_MENU("bath-scrubbers", 999, ["pink", "blue", "cream", "sage green", "lavender"], "A scrubber or loofah from All Things Bath — bath shop.", ["loofah sponge", "exfoliating bath mitt", "back scrubber brush", "silicone body scrubber", "natural sea sponge", "pumice stone for feet", "body brush with a long handle", "washcloths, a set of six"]),
    ...SUPPLY_MENU("bath-salts", 1499, ["lavender", "eucalyptus", "rose", "ocean breeze", "vanilla"], "Bath salts from All Things Bath — bath shop.", ["Epsom bath salts", "sea salt bath soak", "muscle relief bath salts", "sleepy lavender bath salts", "bath salt gift jar"]),
    ...SUPPLY_MENU("bath-bombs", 799, ["lavender", "rose", "ocean blue", "rainbow", "vanilla cupcake"], "A bath bomb from All Things Bath — bath shop; it fizzes and colors the water.", ["fizzy bath bomb", "bath bomb with a surprise toy inside", "bath bomb gift set of six", "shower steamers, a pack of six"]),
    ...SUPPLY_MENU("bath-bubbles", 1199, ["lavender", "vanilla", "strawberry", "ocean breeze", "unscented"], "Bubble bath from All Things Bath — bath shop, for a tub full of bubbles.", ["bubble bath, big bottle", "kids bubble bath", "moisturizing bubble bath", "bubble bath gift set"]),
    ...SUPPLY_MENU("bath-aromatherapy", 1699, ["lavender", "eucalyptus", "peppermint", "vanilla", "sandalwood"], "Aromatherapy from All Things Bath — bath shop: calming scents for bath and bedroom.", ["aromatherapy essential oil", "aromatherapy candle", "reed diffuser for the bathroom", "linen and pillow spray", "aromatherapy shower mist"]),
    ...SUPPLY_MENU("bath-decor", 2499, ["ocean blue", "cream", "sage green", "blush pink", "white"], "Bathroom decoration from All Things Bath — bath shop.", ["bath mat, soft and thick", "shower curtain with ocean waves", "towel set, bath towels and hand towels", "soap dish, ceramic", "toothbrush holder", "bathroom storage basket", "shell-shaped bathroom mirror", "bath caddy tray across the tub", "non-slip bath stickers, seashells", "bathroom wall art, beach scene"]),
  ],
  pharmacy: [
    ...SUPPLY_MENU("pharmacy-medicines", 899, [], "Medicine from the pharmacy — pharmacy. It goes in your medicine cabinet at home when you check out.", ["pain reliever tablets, a bottle","ibuprofen tablets, a bottle","acetaminophen tablets, a bottle","cold and flu medicine","cough syrup, a bottle","cough drops, a bag","allergy medicine, a box","antacid tablets, a bottle","stomach relief medicine","anti-diarrhea medicine","laxative tablets, a box","sleep aid tablets, a box","melatonin gummies, a bottle","vitamin D gummies, a bottle","multivitamins, a bottle","vitamin C tablets, a bottle","iron tablets, a bottle","calcium tablets, a bottle","probiotic capsules, a bottle","eye drops, a small bottle","ear drops, a small bottle","nasal spray, a bottle","saline nose spray","sore throat spray","fever reducer for kids","children's cough syrup","electrolyte drink packets, a box","motion sickness tablets","heartburn medicine, a box","gas relief tablets"]),
    ...SUPPLY_MENU("pharmacy-first-aid", 699, [], "First aid from the pharmacy — pharmacy. It goes in your medicine cabinet at home when you check out.", ["adhesive bandages, a big box","gauze pads, a box","medical tape, a roll","antibiotic ointment, a tube","hydrogen peroxide, a bottle","rubbing alcohol, a bottle","antiseptic spray","hydrocortisone cream, a tube","anti-itch cream, a tube","burn relief gel, a tube","aloe vera gel, a bottle","elastic bandage wrap","instant cold pack","heating pad","digital thermometer","blood pressure cuff for home","pulse oximeter","cotton balls, a bag","cotton swabs, a box","tweezers and nail clippers set"]),
    ...SUPPLY_MENU("pharmacy-wipes", 599, [], "Wipes and disinfecting basics from the pharmacy — pharmacy. They go in your bathroom at home when you check out.", ["disinfecting wipes, a packet","disinfecting wipes, a big tub","antibacterial hand wipes, a packet","baby wipes, a packet","flushable wipes, a packet","makeup remover wipes, a packet","hand sanitizer, a bottle","disinfectant spray, a bottle","surface disinfectant cleaner","toilet bowl disinfectant","bleach wipes, a packet","glass cleaning wipes, a packet"]),
    ...SUPPLY_MENU("pharmacy-personal", 799, [], "Everyday basics from the pharmacy — pharmacy. They go in your bathroom at home when you check out.", ["toothpaste, a tube","toothbrush, a pack of two","mouthwash, a bottle","dental floss, a pack","deodorant, a stick","shampoo, a bottle","conditioner, a bottle","body wash, a bottle","hand soap, a bottle","lotion, a bottle","sunscreen, a bottle","lip balm, a pack","facial tissues, a box","toilet paper, a pack","paper towels, a pack","laundry detergent, a bottle","dish soap, a bottle","trash bags, a box","batteries, a pack","reading glasses"]),
    ...MENU("pharmacy-candy", 249, [], "Candy by the pharmacy counter — a little treat while you shop.", ["milk chocolate bar","dark chocolate bar","gummy bears, a bag","sour gummy worms, a bag","jelly beans, a bag","lollipops, a bunch","peppermint candies, a bag","caramels, a bag","peanut butter cups, a pack","bubble gum, a pack","fruit chews, a pack","licorice twists, a bag"]),
  ],
  shoestore: [],
  toystore: [],
  babystore: [],
  fancystore: [],
  foodcourt: [],
};

// Wonder Toys — toy store (Selena, 2026-12-30): a crap ton of toys,
// massive descriptive catalog by age group, kids' books that grow a
// child's intelligence per subject, and backyard play things.
const TOY_COLORS = ["rainbow", "sky blue", "sunny yellow", "bubblegum pink", "mint green", "lavender purple", "coral orange", "ocean teal", "cherry red", "cloud white"];
function toyGroup(type: string, category: "toy" | "book" | "furniture", base: number, names: string[], detail: string): PlaceItem[] {
  return names.map((name, i) => PI(name, type, category, base + ((i * 137) % 1800), TOY_COLORS.slice(i % 4, (i % 4) + 4), detail));
}
PLACE_CATALOGS.toystore = [
  ...toyGroup("baby toys ages 0 to 2", "toy", 599, ["soft crinkle elephant plush with big floppy ears", "stacking rings tower with a smiling sun on top", "musical plush turtle that plays gentle lullabies", "squishy bath ducks family of five", "peekaboo cloth book with crinkly pages", "rolling rattle ball with bells inside", "plush bunny lovey blanket with satin ears", "shape sorter cube with chunky pieces", "tummy-time mirror with soft padded frame", "teething ring set in fruit shapes", "plush caterpillar with squeaky segments", "soft blocks set with numbers and animals", "musical mobile with stars and moons", "push-along puppy with wobbly wheels", "water play mat with floating sea creatures", "cuddly plush lamb with a heartbeat sound"], "Baby and toddler toy, soft and safe, made for little hands and big giggles."),
  ...toyGroup("plush friends ages 3 and up", "toy", 899, ["giant huggable teddy bear with a velvet bow", "floppy-eared plush bunny in a polka-dot dress", "plush sea turtle with a shell like ocean waves", "sleepy plush sloth that hugs your arm", "plush unicorn with a rainbow mane and sparkly horn", "plush penguin with a cozy scarf", "plush fox with a big bushy tail", "plush panda holding a bamboo snack", "plush elephant with crinkly ears", "plush kitten that purrs when you squeeze it", "plush dinosaur with soft rounded spikes", "plush octopus with eight huggable arms", "plush whale that sings ocean sounds", "plush monkey with long swinging arms", "plush owl with sleepy embroidered eyes", "plush dragon with shimmery wings", "plush frog prince with a tiny crown", "plush hedgehog with soft fuzzy spines", "plush flamingo with long bendy legs", "plush axolotl with feathery pink gills"], "A plush friend to hug, carry everywhere, and sleep with every night."),
  ...toyGroup("dolls and figures ages 4 and up", "toy", 1199, ["fashion doll with three mix-and-match outfits", "baby doll with a bottle and a soft blanket", "mermaid doll with color-changing hair", "superhero figure set of six with capes", "princess doll with a sparkly ballgown", "doctor doll with a tiny medical kit", "chef doll with a mini kitchen set", "dancer doll with a twirling tutu", "astronaut figure with a moon rover", "firefighter figure with a ladder truck", "ballerina music box doll that spins", "twin dolls with matching pajamas", "knight and dragon figure set", "singer doll with a microphone and stage", "vet doll with three rescue puppies", "teacher doll with a tiny classroom"], "Dolls and figures for endless pretend stories and dress-up days."),
  ...toyGroup("building and creating ages 5 and up", "toy", 1499, ["rainbow building blocks mega set, 250 pieces", "magnetic tiles castle set with glowing windows", "wooden train track set with bridges and tunnels", "build-your-own robot kit with moving arms", "marble run tower with spirals and funnels", "LEGO-style beach house building set", "crystal growing science kit", "volcano eruption experiment kit", "solar system model building kit", "wooden dollhouse kit with furniture", "race car building set with pull-back motor", "fort building kit with rods and connectors", "pottery wheel for kids with clay and paints", "jewelry making bead studio, 1000 beads", "tie-dye art kit with shirts and dyes", "sewing kit for kids with felt animals", "origami paper set, 500 sheets with guide book", "slime making lab with glitter and scents"], "Build it, make it, show it off — creative toys that keep hands and brains busy."),
  ...toyGroup("games and puzzles ages 6 and up", "toy", 999, ["ocean animals 500-piece puzzle", "treasure island board game", "silly charades family card game", "memory matching game with beach pictures", "strategy chess and checkers wooden set", "word-building letter tile game", "mystery detective board game", "stacking tower balance game", "guess-the-drawing party game", "race-around-the-world board game", "card game of matching sea creatures", "logic puzzle cube set of six", "giant floor puzzle of Marina Coast town", "trivia game for kids with 1000 questions", "cooperative rescue-the-puppies board game", " domino rally set with bridges and stairs", "magnetic travel games set of four", "story dice set for making up tales"], "Games and puzzles for family nights, rainy days, and friendly rematches."),
  ...toyGroup("pretend play ages 3 and up", "toy", 1299, ["play kitchen set with pots, pans, and pretend food", "doctor kit with stethoscope and bandages", "grocery store play set with a working register", "bakery play set with cupcakes and a display case", "tool bench with safe plastic tools", "dress-up trunk with costumes and hats", "tea party set with a musical teapot", "vet clinic play set with plush patients", "ice cream stand play set with scoops and cones", "mail carrier play set with letters and a bag", "beauty salon play set with brushes and mirrors", "campfire play set with pretend s'mores", "pirate treasure chest with maps and coins", "superhero cape and mask set", "gardening play set with tools and pots", "school play set with a chalkboard and desk"], "Pretend play that turns any room into a bakery, a clinic, or a whole town."),
  ...toyGroup("music and art ages 4 and up", "toy", 1099, ["kids keyboard with animal sound buttons", "rainbow xylophone with two mallets", "toy guitar with real strings, kid size", "drum set for kids with sticks and stool", "watercolor art case with 48 colors", "colored pencil tin, 72 pencils", "sketchbook and marker studio set", "sing-along microphone with echo effect", "hand drum and shaker rhythm set", "paint-by-number beach scene kit", "clay sculpting studio with tools", "sticker book mega collection, 2000 stickers", "calligraphy and lettering starter kit", "ukulele for kids with a songbook"], "Music and art toys for little singers, drummers, and artists."),
  ...toyGroup("sports and outdoor ages 6 and up", "toy", 899, ["soft foam soccer ball, beach colors", "basketball with a mini hoop for the door", "jump rope with counting handles", "hula hoop with glitter inside", "kite shaped like a rainbow butterfly", "water blaster for beach days", "badminton set with net and shuttlecocks", "catch ball set with velcro mitts", "scooter with light-up wheels", "roller skates with adjustable sizing", "skateboard with ocean wave art", "fishing game set with magnetic fish", "bubble machine with giant bubble wands", "frisbee that glows in the dark", "pogo stick with a safety handle", "balance bike for little riders", "beach volleyball with a carry net", "spike ball backyard game set"], "Outdoor toys for running, jumping, splashing, and playing until dinner."),
  ...toyGroup("backyard play", "furniture", 4999, ["backyard swing set with two swings and a glider", "backyard slide with a climbing ladder", "round trampoline with a safety net, gentle bounce", "sandbox with a lid that becomes benches", "playhouse cottage with a doorbell and flower boxes", "climbing dome for the backyard", "inflatable splash pool with a slide", "seesaw for two with soft seats", "tree swing with a round nest seat", "mini basketball hoop stand for the driveway", "water table with cups and waterfalls", "garden play kitchen for mud pies"], "Big backyard play things — delivered to your backyard, ready for outside play."),
  ...toyGroup("kids room decor", "furniture", 1599, ["star projector night light with ocean sounds", "bean bag chair, giant and squishy", "rainbow rug for a kids room", "bookshelf shaped like a tree", "toy storage bins with animal faces", "canopy tent for reading corners", "glow-in-the-dark stars ceiling set", "plush floor cushion shaped like a shell", "kids desk and chair set, ocean blue", "wall decals of sea creatures", "cozy reading nook cushion set", "growth chart ruler for the wall"], "Make a child's room cozy, personal, and theirs."),
  ...["gardening","ocean","science","history","literature","music","space","animals","cooking","art","geography","weather","inventions","sports","fashion","plants","human body","cars","movies","languages","holidays","famous people","baking","pets"].flatMap((s) => [
    PI(`kids' book about ${s} — Wonder Tales`, "kids books", "book", 799, TOY_COLORS.slice(0, 3), `A kids' book about ${s} with big friendly facts. Children read it and gain ${s} intelligence.`),
    PI(`kids' activity book about ${s}`, "kids books", "book", 699, TOY_COLORS.slice(3, 6), `Puzzles, questions, and fun facts about ${s} for kids. Reading grows ${s} intelligence.`),
  ]),
];

// No mall anymore (Selena, 2026-12-29): old mall sub-stores are separate stores, grouped by category on the Map.
PLACE_CATALOGS.shoestore = PLACE_CATALOGS.mall.filter((i) => i.type === "mall-shoes");
PLACE_CATALOGS.babystore = PLACE_CATALOGS.mall.filter((i) => i.type === "mall-baby");
PLACE_CATALOGS.fancystore = PLACE_CATALOGS.mall.filter((i) => i.type === "mall-fancy");
PLACE_CATALOGS.foodcourt = PLACE_CATALOGS.mall.filter((i) => i.type === "mall-food");

/** Fresh and Go aisle for one grocery item (Selena, Dec 2026):
 *  everything categorized into its own aisle — produce, meats,
 *  seafood, candy, baskets, and the rest — wherever it needs to be. */
function groceryAisleFor(item: PlaceItem): string {
  const n = item.name.toLowerCase();
  if (item.type === "basket" || item.type === "candy") return item.type;
  const seafood = ["shrimp", "salmon", "tilapia", "catfish", "cod", "tuna", "crab", "lobster", "clam", "oyster", "scallop", "squid", "octopus", "mussel", "trout", "sea bass", "snapper", "fish fillet", "fish sticks", "anchov", "sardine", "mackerel"];
  if (seafood.some((w) => n.includes(w))) return "seafood";
  const candy = ["chocolate bar", "gummy", "gummies", "lollipop", "jelly bean", "licorice", "caramel candies", "peppermint candies", "candy cane", "rock candy", "taffy", "gumdrop", "peanut brittle", "bubble gum", "fruit chews", "candy-coated"];
  if (candy.some((w) => n.includes(w))) return "candy";
  return item.type;
}

function placeStockFor(place: PlaceKey2): StockItem[] {
  return PLACE_CATALOGS[place].map((item, index) => ({
    key: `${place}-${index}`,
    name: item.name,
    type: place === "grocery" ? groceryAisleFor(item) : item.type,
    category: item.category,
    // Selena (2026-12-29): Fresh and Go prices came down again —
    // about 30% under the original catalog across every aisle
    // (rounded to a friendly price ending in 9). Other places keep
    // their prices.
    priceCents: place === "grocery" && item.priceCents > 0
      ? Math.max(39, Math.round((item.priceCents * 0.7) / 10) * 10 - 1)
      : item.priceCents,
    colors: item.colors,
    detail: item.detail,
  }));
}

export const DELIVERY_SHOPS = ["grocery","cafe","restaurant","bakery","store","bookstore","furniture","oddsends","selfcare","bath","pharmacy","cuddly","bulk","music","shoestore","babystore","fancystore","foodcourt","seashop","phone","carshop","antique","thrift","toystore"] as const;
export type DeliveryShop = (typeof DELIVERY_SHOPS)[number];
function deliveryCatalogFor(shop: DeliveryShop, season: Season): StockItem[] {
  if (shop === "store") {
    const seen = new Set<string>(); const out: StockItem[] = [];
    for (const section of ["women","men","kids"] as const) for (const item of stockFor(section, season, rotationNow())) {
      const k = item.name.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(item); }
    }
    return out;
  }
  if (shop === "music") return musicStockFor(rotationNow());
  if (shop === "seashop") return SEA_SPECIES.map((sp, i) => ({ key: `seashop-${i}`, name: sp.label, type: "sea creature", category: "other" as Category, priceCents: sp.priceCents, colors: [], detail: sp.detail }));
  return placeStockFor(shop as PlaceKey2);
}

const COLORS = [
  "red", "cranberry red", "pink", "light pink", "white", "cream", "black",
  "charcoal gray", "light gray", "navy blue", "sky blue", "royal blue",
  "teal", "emerald green", "sage green", "purple", "lavender", "gold",
  "silver", "brown", "tan", "burgundy", "mustard yellow", "coral",
];

// Deterministic PRNG so every client sees the same racks in a window.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StockItem {
  key: string;
  name: string;
  type: string;
  category: Category;
  priceCents: number;
  colors: string[];
  detail: string;
}

function stockFor(section: "women" | "men" | "kids", season: Season, rotation: number): StockItem[] {
  const pool = CATALOG[section].filter(
    (item) => item.seasons === "all" || item.seasons.includes(season),
  );
  const rand = mulberry32(rotation * 7919 + section.length * 131 + season.length * 17 + 42);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  const bottoms = shuffled.filter((i) => i.category === "bottom");
  const rest = shuffled.filter((i) => i.category !== "bottom");
  const picked = [...bottoms.slice(0, 3), ...rest].slice(0, 10);
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = picked[i]!;
    picked[i] = picked[j]!;
    picked[j] = tmp;
  }
  return picked.map((item, index) => {
    const colorPool = [...COLORS];
    const colors: string[] = [];
    for (let k = 0; k < 3; k++) {
      const pick = Math.floor(rand() * colorPool.length);
      colors.push(colorPool.splice(pick, 1)[0]!);
    }
    return {
      key: `${section}-${rotation}-${index}`,
      name: item.name,
      type: item.type,
      category: item.category,
      priceCents: item.priceCents,
      colors,
      detail: item.detail,
    };
  });
}

function musicStockFor(rotation: number): StockItem[] {
  const rand = mulberry32(rotation * 104729 + 777);
  const shuffled = [...MUSIC_CATALOG];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  const pianos = shuffled.filter((i) => i.type.includes("piano"));
  const restMusic = shuffled.filter((i) => !i.type.includes("piano"));
  const pickedMusic = [...pianos.slice(0, 2), ...restMusic].slice(0, 10);
  for (let i = pickedMusic.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pickedMusic[i]!;
    pickedMusic[i] = pickedMusic[j]!;
    pickedMusic[j] = tmp;
  }
  return pickedMusic.map((item, index) => ({
    key: `music-${rotation}-${index}`,
    name: item.name,
    type: item.type,
    category: "instrument" as Category,
    priceCents: item.priceCents,
    colors: item.finishes,
    detail: item.detail,
  }));
}

const rotationNow = () => Math.floor(Date.now() / 180000);

/** Where furniture can be put in the player's own home. The player
 *  picks a room and spot when buying (or later at home); delivery is
 *  automatic to their own apartment or beach house — the game knows
 *  which home is theirs, so no house number is typed. */
export const FURNITURE_PLACEMENTS = [
  "living room, by the window",
  "living room, against the wall",
  "living room, in the corner",
  "bedroom, beside the bed",
  "bedroom, by the window",
  "bedroom, in the corner",
  "linen closet, along the wall",
  "kitchen, in the corner",
  "kitchen, by the table",
  "bathroom, by the sinks",
  "bathroom, in the corner",
  "aquarium room, beside the tank",
  "balcony, by the railing",
  "nursery, by the crib",
  "nursery, in the corner",
  "kids' room, beside the bed",
  "kids' room, by the window",
  "dining area, by the table",
  "entryway, beside the front door",
  "garage, along the wall",
  "garage, in the corner",
  "balcony storage unit, on the shelf",
  "kitchen cabinets, on the shelf",
  "pantry, on the shelf",
] as const;

/** Plain name for the player's own home, for delivery narration. */
function homeLabelFor(p: { homeKind: string; houseNumber: number | null }): string {
  return p.homeKind === "house" && p.houseNumber
    ? `your beach house, House ${p.houseNumber} in Marina Bay`
    : "your apartment at Harbor Complex — apartment complex";
}

const playerShape = z.object({
  name: z.string(),
  bodyType: z.string(),
  season: z.enum(SEASONS),
  moneyCents: z.number(),
  hunger: z.number(),
  energy: z.number(),
  hygiene: z.number(),
  temperatureF: z.number(),
  wornTop: z.string().nullable(),
  wornBottom: z.string().nullable(),
  wornDress: z.string().nullable(),
  wornShoes: z.string(),
  shoeSound: z.string(),
  apartmentTier: z.enum(["basic", "luxury"]),
  apartmentBedrooms: z.number(),
  apartmentBathrooms: z.number(),
  apartmentFloor: z.number(),
  apartmentSqft: z.number(),
  rentCents: z.number(),
  firstMonthFree: z.boolean(),
  petFriendly: z.boolean(),
  hasAquarium: z.boolean(),
  isCreator: z.boolean(),
  apartmentDescription: z.string(),
  currentJob: z.string().nullable(),
  currentJobLabel: z.string().nullable(),
  floorDirtiness: z.number(),
  dirtyClothes: z.number(),
  petDepositPaid: z.boolean(),
  roommateName: z.string().nullable(),
  laundryBasket: z.string().nullable(),
  mealsCooked: z.number(),
  parkVisits: z.number(),
  lookDescription: z.string(),
  lookRepickDone: z.boolean(),
  wornAccessories: z.string(),
  beachSteps: z.number(),
  homeKind: z.enum(["apartment", "house"]),
  houseNumber: z.number().nullable(),
  houseBedrooms: z.number(),
  houseHasAquarium: z.boolean(),
  houseHasPorch: z.boolean(),
  hasId: z.boolean(),
  hasDriversLicense: z.boolean(),
  hasDebitCard: z.boolean(),
  hasCreditCard: z.boolean(),
  debitBalanceCents: z.number(),
  creditLimitCents: z.number(),
  loanBalanceCents: z.number(),
  houseWallColor: z.string(),
  houseFlooring: z.string(),
  houseCountertop: z.string(),
  roomCustomizations: z.record(z.string(), z.object({ name: z.string(), kind: z.string(), wallColor: z.string().optional(), flooring: z.string().optional(), size: z.string().optional() })),
  tankCapacity: z.number(),
  knowledge: z.object({
    history: z.number(),
    cooking: z.number(),
    science: z.number(),
    music: z.number(),
    gardening: z.number(),
  }),
});

const childShape = z.object({
  id: z.number(), name: z.string(), age: z.number(),
  lookDescription: z.string(), ethnicity: z.string(), sourceId: z.string(),
  allowanceCents: z.number(), allowanceBalanceCents: z.number(),
  whereabouts: z.string(), withWhom: z.string(),
  personality: z.string(), likes: z.string(),
  kid: z.object({
    happiness: z.number(), hunger: z.number(), energy: z.number(),
    intelligence: z.record(z.string(), z.number()),
    memory: z.array(z.string()), recentAsks: z.array(z.string()), recentTalks: z.array(z.string()),
    roomPaint: z.string(), roomTheme: z.string(), pendingGifts: z.array(z.string()),
    lastAutoAt: z.number(), talks: z.number(),
  }),
});
const childRequestShape = z.object({
  id: z.number(), childId: z.number(), childName: z.string(),
  itemName: z.string(), priceCents: z.number(),
  status: z.enum(["pending", "approved", "declined"]),
  kind: z.string(), detail: z.string(), placeKey: z.string(),
});
const petShape = z.object({
  id: z.number(),
  kind: z.enum(["cat", "dog", "bird", "fish", "turtle", "bunny"]),
  name: z.string(),
  // Hospital pet area: minor illness right now (never critical),
  // whether shots are due, and plain words for both so the game can
  // tell the player at home and at the hospital.
  illness: z.string().nullable(),
  shotsDue: z.boolean(),
  healthText: z.string(),
});

const wardrobeShape = z.object({
  id: z.number(),
  name: z.string(),
  type: z.string(),
  category: z.enum(CATEGORIES),
  color: z.string(),
  priceCents: z.number(),
  equipped: z.boolean(),
  placement: z.string().nullable(),
  homePlace: z.string(),
});

const cartShape = z.object({
  id: z.number(),
  name: z.string(),
  type: z.string(),
  category: z.enum(CATEGORIES),
  color: z.string(),
  priceCents: z.number(),
  section: z.enum(SECTIONS),
  status: z.enum(["cart", "counter", "scanned", "paid", "bagged", "gift-basket", "gift-basket-paid"]),
  placement: z.string().nullable(),
});

const stateResponse = z.object({
  // One-time announcements the client speaks on load (for example
  // the $100 inconvenience gift landing).
  notices: z.array(z.string()),
  player: playerShape.nullable(),
  wardrobe: z.array(wardrobeShape),
  cart: z.array(cartShape),
  children: z.array(childShape),
  childRequests: z.array(childRequestShape),
  smallQuests: z.array(z.object({
    id: z.string(), title: z.string(), description: z.string(),
    rewardCents: z.number(), ready: z.boolean(), claimed: z.boolean(),
    place: z.string(), goLabel: z.string(),
  })),
  pets: z.array(petShape),
  completedQuestIds: z.array(z.string()),
  ownedHouses: z.array(z.object({
    houseNumber: z.number(), bedrooms: z.number(), hasAquarium: z.boolean(), hasPorch: z.boolean(),
    priceCents: z.number(), loanCents: z.number(),
  })),
  learnedFacts: z.array(z.object({ id: z.string(), topic: z.string(), text: z.string() })),
  discoveredRecipes: z.array(z.object({ id: z.number(), name: z.string(), ingredients: z.string() })),
  seaCreatures: z.array(z.object({
    id: z.number(), species: z.string(), label: z.string(), rarity: z.string(),
    size: z.string(), location: z.enum(["tank", "kitchen", "catch", "sold", "cooked"]),
    source: z.string(), sellPriceCents: z.number(),
    canTank: z.boolean(), canCook: z.boolean(), breedable: z.boolean(),
  })),
  shells: z.array(z.object({
    id: z.number(), name: z.string(), rarity: z.string(),
    status: z.enum(["basket", "kept", "sold", "crafted"]),
    sellPriceCents: z.number(), craftedInto: z.string().nullable(),
  })),
  nets: z.array(z.object({
    id: z.number(), size: z.enum(["small", "medium", "large"]),
    location: z.enum(["owned", "pier", "dock"]), equipped: z.boolean(),
  })),
  breedingJournal: z.array(z.object({
    id: z.number(), species: z.string(), label: z.string(),
    babies: z.number(), note: z.string(),
  })),
  seaShopStock: z.array(z.object({
    id: z.string(), label: z.string(), rarity: z.string(), size: z.string(),
    priceCents: z.number(), sellPriceCents: z.number(),
    canTank: z.boolean(), canCook: z.boolean(), breedable: z.boolean(), detail: z.string(),
  })),
});

// --- Quests -----------------------------------------------------------------
// Starter quests in the spirit of Selena's city: simple, clearly
// labeled, each completable ONCE, with modest cash rewards. The bank
// quest is the big one — open an account at the bank, get your debit
// card, and receive $200: quick cash while a player gets a job
// established. Readiness is always checked on the server from real
// game state (owning the card, holding a job, having cooked, ...).
function autoHomePlaceFor(r:{name:string;type:string;category:string;section:string}):string|null{
 const n=r.name.toLowerCase(), t=r.type.toLowerCase();
 if(r.section==="pharmacy"||t.startsWith("pharmacy-medicines")||t.startsWith("pharmacy-first-aid")) {
   if(t==="pharmacy-candy") return "pantry";
   if(t==="pharmacy-wipes"||t==="pharmacy-personal") return "bathroom";
   return "medicine-cabinet";
 }
 if(r.section==="selfcare"||t.startsWith("selfcare-")) return "bathroom";
 if(r.section==="oddsends"||t.startsWith("linens-")) { if(/towel|bath mat/.test(n)) return "bathroom"; if(/sheet|blanket|quilt|pillow|curtain|rug|scarf/.test(n)) return "linen-closet"; return "linen-closet"; }
 if(r.section==="toystore"){ if(t==="backyard play") return "backyard"; if(t==="kids books") return "bookshelf"; return "kids-room"; }
 if(t.startsWith("kitchenware-")) return "cabinets";
 if(r.category==="furniture") return "garage";
 if(t.startsWith("bath-")||/wipe|disinfect|toothpaste|deodorant|shampoo|conditioner|body wash|hand soap|toilet paper|facial tissues/.test(n)) return "bathroom";
 if(r.category==="book") return "bookshelf";
 if(["cafe","restaurant","bakery","foodcourt"].includes(r.section)) return "fridge";
 if(r.category!=="food") return null;
 if(/bacon|sausage|hot dog|deli|ham|turkey slices|pepperoni/.test(n)) return "fridge";
 if(/frozen|ice cream|popsicle/.test(n)||t==="frozen") return "freezer";
 if(["meat","seafood"].includes(t)||/chicken breast|ground beef|steak|pork chop|salmon fillet|shrimp|fish fillet/.test(n)) return "freezer";
 if(["produce","dairy","deli","bakery"].includes(t)||/milk|cheese|yogurt|butter|egg|cream|juice|lettuce|tomato|apple|banana|carrot|bread|tortilla/.test(n)) return "fridge";
 if(["baking","cereal","spices"].includes(t)) return "cabinets";
 if(["pantry","mexican","candy","snacks","drinks"].includes(t)) return "pantry";
 return "pantry";
}
const AUTO_PLACE_LABEL:Record<string,string>={pantry:"in the pantry",cabinets:"in the kitchen cabinets",fridge:"in the fridge",freezer:"in the freezer",bathroom:"in the bathroom","medicine-cabinet":"in the medicine cabinet next to the bathroom door",garage:"in your garage, labeled and ready to place wherever you want","linen-closet":"in your linen closet, sorted by category",bedroom:"in your bedroom, on your bed",bookshelf:"on your bookshelf, ready to Read about",backyard:"in your backyard, ready for play","kids-room":"in the kids' room"};

export const QUESTS = [
  { id: "starter-welcome", title: "Welcome to Marina Coast — starter quest", rewardCents: 5000, description: "Pick your character and move in. As soon as you start, this starter quest gives you $50. Everybody starts in a basic one-bedroom apartment and works toward bigger places and beach houses." },
  { id: "bank-card", title: "Get your bank card", rewardCents: 20000, description: "Go to Harbor Bank — bank on the map, get your free debit card or open the free bank account starter kit (it comes with your debit card), and check it out like any purchase — it costs nothing. Then claim this quest: the bank adds a $200 welcome bonus to get you started while you find a job." },
  { id: "first-job", title: "Apply for your first job", rewardCents: 7500, description: "Apply for any job — cashier, shop assistant, truck driver, delivery driver, doctor, nurse, cleaner, daycare teacher, or restaurant server — from the Jobs list at home or at the hospital or daycare. Claiming this quest pays a $75 signing bonus." },
  { id: "cook-a-meal", title: "Buy groceries and cook a meal", rewardCents: 4000, description: "Buy food at the grocery store, bring it home, and cook a meal from your groceries in your kitchen at home. Claiming this quest pays $40." },
  { id: "dmv-id", title: "Get your ID at the Job Center", rewardCents: 5000, description: "Go to Job Center — job center and get your ID card there. You can get your driver's license there too. Claiming this quest pays $50 toward the paperwork." },
  { id: "visit-park", title: "Visit the park", rewardCents: 2500, description: "Go outside, tap Map, tap Auto Walk to the park, and go in. Fresh air pays $25 here." },
] as const;
export type QuestId = (typeof QUESTS)[number]["id"];

// --- Random small money quests (v37) ----------------------------------------
// Three small quests a day, picked at random (seeded by the day, so
// they are the same all day and new ones come tomorrow), paying a little
// money — $5 to $20. Readiness is checked from real game state, the
// same as the starter quests. Cooking your FIRST meal at home is
// special: until a player has cooked once, that is their small quest
// every day, so nobody misses it in the rotation; it pays once, ever.
export const SMALL_QUESTS = [
  { id: "first-cooked-meal", title: "Cook your first meal at home", rewardCents: 1500, description: "Buy groceries at Fresh and Go — grocery store, bring them home, and cook your very first meal in your kitchen. This small quest pays $15.", place: "home", goLabel: "Go home to your kitchen" },
  { id: "small-park", title: "Fresh air at the park", rewardCents: 1000, description: "Visit the park — Auto Walk there from the Map and go in. This small quest pays $10.", place: "park", goLabel: "Go to the park" },
  { id: "small-beach", title: "Walk the beach at Harbor Bay", rewardCents: 1000, description: "Walk along the beach at Harbor Bay and collect shells in your basket. This small quest pays $10.", place: "beach", goLabel: "Go to the beach at Harbor Bay" },
  { id: "small-read", title: "Read and learn something", rewardCents: 800, description: "Read a book — at home in Your life, at the library, or at Supreme Reads — bookstore — and learn a fact. This small quest pays $8.", place: "bookstore", goLabel: "Go to Supreme Reads — bookstore" },
  { id: "small-cook", title: "Cook a meal at home", rewardCents: 1200, description: "Cook a meal from your groceries in your kitchen at home. This small quest pays $12.", place: "home", goLabel: "Go home to your kitchen" },
  { id: "small-shell", title: "Keep a shell from the beach", rewardCents: 800, description: "Find a shell walking the beach at Harbor Bay and choose to keep it. This small quest pays $8.", place: "beach", goLabel: "Go to the beach at Harbor Bay" },
  { id: "small-wardrobe", title: "Build your wardrobe", rewardCents: 1000, description: "Own at least five things in your closets — clothes, shoes, bows, useful things, anything. This small quest pays $10.", place: "home", goLabel: "Go home to your closets" },
  { id: "small-bank", title: "Banking basics", rewardCents: 1000, description: "Have your free Harbor Bank debit card. Get one at Harbor Bank — bank if you don't. This small quest pays $10.", place: "bank", goLabel: "Go to Harbor Bank — bank" },
  { id: "small-job", title: "Hold a job in town", rewardCents: 1500, description: "Hold any job — apply from the Jobs list at home or the Job Center job board. This small quest pays $15.", place: "cityhall", goLabel: "Go to Job Center — job center" },
  { id: "small-pet", title: "A pet of your own", rewardCents: 1500, description: "Adopt a pet at the pet shop and give them a home. This small quest pays $15.", place: "cuddly", goLabel: "Go to the pet shop" },
  { id: "small-family", title: "Family in Marina Coast", rewardCents: 2000, description: "Welcome a child into your family — the Marina Family Center — adoption center has infants, toddlers, pre-teens, and teens waiting. This small quest pays $20.", place: "adoption", goLabel: "Go to Marina Family Center — adoption center" },
  { id: "small-aquarium", title: "Life in your aquarium", rewardCents: 1200, description: "Have a sea creature living in your home aquarium — catch one in a net or buy one at the Sea Shop. This small quest pays $12.", place: "seashop", goLabel: "Go to Sea Shop — sea creature shop" },
  { id: "small-clean", title: "Spotless floors", rewardCents: 500, description: "Mop your tile floors until they are spotless — cleaning supplies are at Fresh and Go — grocery store. This small quest pays $5.", place: "grocery", goLabel: "Go to Fresh and Go — grocery store" },
  { id: "visit-bank", title: "Go to the bank and earn $25", rewardCents: 2500, description: "Tap Go to Harbor Bank — bank in Quests and the game takes you to Harbor Bank — bank. Walk in and the $25 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "bank", goLabel: "Go to Harbor Bank — bank" },
  { id: "visit-bakery", title: "Go to the bakery and earn $15", rewardCents: 1500, description: "Tap Go to the bakery in Quests and the game takes you to the bakery. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "bakery", goLabel: "Go to the bakery" },
  { id: "visit-foodcourt", title: "Go to the food court and earn $20", rewardCents: 2000, description: "Tap Go to the mall in Quests and the game takes you to the mall. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "foodcourt", goLabel: "Go to the food court" },
  { id: "visit-grocery", title: "Go to Fresh and Go and earn $15", rewardCents: 1500, description: "Tap Go to Fresh and Go — grocery store in Quests and the game takes you to Fresh and Go — grocery store. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "grocery", goLabel: "Go to Fresh and Go — grocery store" },
  { id: "visit-bookstore", title: "Go to Supreme Reads and earn $15", rewardCents: 1500, description: "Tap Go to Supreme Reads — bookstore in Quests and the game takes you to Supreme Reads — bookstore. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "bookstore", goLabel: "Go to Supreme Reads — bookstore" },
  { id: "visit-petshop", title: "Go to the pet shop and earn $15", rewardCents: 1500, description: "Tap Go to the pet shop in Quests and the game takes you to the pet shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "cuddly", goLabel: "Go to the pet shop" },
  { id: "visit-cafe", title: "Go to the café and earn $15", rewardCents: 1500, description: "Tap Go to Snowflake Café — café in Quests and the game takes you to Snowflake Café — café. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "cafe", goLabel: "Go to Snowflake Café — café" },
  { id: "visit-furniture", title: "Go to Comfort Overall and earn $15", rewardCents: 1500, description: "Tap Go to Comfort Overall — furniture shop in Quests and the game takes you to Comfort Overall — furniture shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "furniture", goLabel: "Go to Comfort Overall — furniture shop" },
  { id: "visit-clothing", title: "Go to the clothing store and earn $15", rewardCents: 1500, description: "Tap Go to the clothing store in Quests and the game takes you to the clothing store. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "store", goLabel: "Go to the clothing store" },
  { id: "visit-music", title: "Go to the music shop and earn $15", rewardCents: 1500, description: "Tap Go to the music shop in Quests and the game takes you to the music shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "music", goLabel: "Go to the music shop" },
  { id: "visit-restaurant", title: "Go to the restaurant and earn $15", rewardCents: 1500, description: "Tap Go to the restaurant in Quests and the game takes you to the restaurant. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "restaurant", goLabel: "Go to the restaurant" },
  { id: "visit-library", title: "Go to the library and earn $15", rewardCents: 1500, description: "Tap Go to the library in Quests and the game takes you to the library. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "library", goLabel: "Go to the library" },
  { id: "visit-jobcenter", title: "Go to the Job Center and earn $20", rewardCents: 2000, description: "Tap Go to Job Center — job center in Quests and the game takes you to Job Center — job center. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "cityhall", goLabel: "Go to Job Center — job center" },
  { id: "visit-seashop", title: "Go to the Sea Shop and earn $20", rewardCents: 2000, description: "Tap Go to Sea Shop — sea creature shop in Quests and the game takes you to Sea Shop — sea creature shop. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "seashop", goLabel: "Go to Sea Shop — sea creature shop" },
  { id: "visit-bulk", title: "Go to Bulk Supplies and earn $15", rewardCents: 1500, description: "Tap Go to Bulk Supplies — bulk supplies store in Quests and the game takes you to Bulk Supplies — bulk supplies store. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "bulk", goLabel: "Go to Bulk Supplies — bulk supplies store" },
  { id: "visit-oddsends", title: "Go to Cozy Linens and earn $15", rewardCents: 1500, description: "Tap Go to Cozy Linens — linen shop in Quests and the game takes you to Cozy Linens — linen shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "oddsends", goLabel: "Go to Cozy Linens — linen shop" },
  { id: "visit-antique", title: "Go to the antique shop and earn $15", rewardCents: 1500, description: "Tap Go to the antique shop in Quests and the game takes you to the antique shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "antique", goLabel: "Go to the antique shop" },
  { id: "visit-thrift", title: "Go to the thrift shop and earn $15", rewardCents: 1500, description: "Tap Go to the thrift shop in Quests and the game takes you to the thrift shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "thrift", goLabel: "Go to the thrift shop" },
  { id: "visit-phone", title: "Go to the phone shop and earn $15", rewardCents: 1500, description: "Tap Go to the phone shop in Quests and the game takes you to the phone shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "phone", goLabel: "Go to the phone shop" },
  { id: "visit-carshop", title: "Go to the car shop and earn $15", rewardCents: 1500, description: "Tap Go to the car shop in Quests and the game takes you to the car shop. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "carshop", goLabel: "Go to the car shop" },
  { id: "visit-hospital", title: "Go to the hospital and earn $20", rewardCents: 2000, description: "Tap Go to the hospital in Quests and the game takes you to the hospital. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "hospital", goLabel: "Go to the hospital" },
  { id: "visit-daycare", title: "Go to the daycare and earn $15", rewardCents: 1500, description: "Tap Go to the daycare in Quests and the game takes you to the daycare. Walk in and the $15 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "daycare", goLabel: "Go to the daycare" },
  { id: "visit-adoption", title: "Go to Marina Family Center — adoption center and earn $20", rewardCents: 2000, description: "Tap Go to Marina Family Center — adoption center in Quests and the game takes you to Marina Family Center — adoption center. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "adoption", goLabel: "Go to Marina Family Center — adoption center" },
  { id: "visit-pier", title: "Go to the pier and earn $20", rewardCents: 2000, description: "Tap Go to the pier at Harbor Bay in Quests and the game takes you to the pier at Harbor Bay — pier. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "pier", goLabel: "Go to the pier at Harbor Bay" },
  { id: "visit-castingdock", title: "Go to the Casting Dock and earn $20", rewardCents: 2000, description: "Tap Go to Casting Dock — dock for leaving nets in Quests and the game takes you to Casting Dock — dock for leaving nets. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "castingdock", goLabel: "Go to Casting Dock — dock for leaving nets" },
  { id: "visit-houses", title: "Go to Marina Bay houses and earn $20", rewardCents: 2000, description: "Tap Go to Marina Bay houses — numbered beach houses in Quests and the game takes you to Marina Bay houses — numbered beach houses. Walk in and the $20 is paid automatically — no Claim button. A good way to learn every place in Marina Coast.", place: "houses", goLabel: "Go to Marina Bay houses — numbered beach houses" },
] as const;
export type SmallQuestId = (typeof SMALL_QUESTS)[number]["id"];

interface SmallQuestFacts {
  mealsCooked: number; parkVisits: number; beachSteps: number;
  knowledgeTotal: number; keptShells: number; wardrobeCount: number;
  hasDebitCard: boolean; hasJob: boolean; petCount: number;
  childCount: number; tankCount: number; floorDirtiness: number;
}
function smallQuestReady(id: string, f: SmallQuestFacts): boolean {
  switch (id) {
    case "first-cooked-meal": return f.mealsCooked >= 1;
    case "small-cook": return f.mealsCooked >= 1;
    case "small-park": return f.parkVisits >= 1;
    case "small-beach": return f.beachSteps >= 1;
    case "small-read": return f.knowledgeTotal >= 1;
    case "small-shell": return f.keptShells >= 1;
    case "small-wardrobe": return f.wardrobeCount >= 5;
    case "small-bank": return f.hasDebitCard;
    case "small-job": return f.hasJob;
    case "small-pet": return f.petCount >= 1;
    case "small-family": return f.childCount >= 1;
    case "small-aquarium": return f.tankCount >= 1;
    case "small-clean": return f.floorDirtiness <= 10;
    default: return false;
  }
}
/** Today's THREE small quests (Selena: more than one quest a day so
 *  players can keep adding money). Deterministic per day, all distinct.
 *  Until the first meal is cooked, that quest holds the first slot and
 *  two daily quests fill the other slots; after that, three daily picks.
 *  The first pick keeps the old single-quest rotation, so a quest a
 *  player already claimed today stays claimed (same claim id). */
function smallQuestsForDay(dayIndex: number, firstMealClaimed: boolean) {
  const pool = SMALL_QUESTS.slice(1);
  const picks: (typeof SMALL_QUESTS)[number][] = [];
  for (let slot = 0; picks.length < (firstMealClaimed ? 3 : 2); slot++) {
    const pick = Math.abs(Math.imul(dayIndex + 1 + slot * 7919, 2654435761)) % pool.length;
    let idx = pick;
    while (picks.some((q) => q.id === pool[idx]!.id)) idx = (idx + 1) % pool.length;
    picks.push(pool[idx]!);
  }
  return firstMealClaimed ? picks : [SMALL_QUESTS[0], ...picks];
}
const smallQuestClaimId = (dayIndex: number, id: string) =>
  id === "first-cooked-meal" ? "small-quest:first-cooked-meal" : `small-quest:${dayIndex}:${id}`;

// --- Adoption Center children (v37) -----------------------------------------
// Infants, toddlers, pre-teens, and teens waiting for a family, each
// with their age, how they look, and their ethnicity/background told
// plainly and kindly. Adopting is free — papers, hugs, and home.
export const ADOPTION_CHILDREN = [
  { id: "baby-luna", name: "Luna", age: 0, group: "infant", ethnicity: "Mexican", look: "warm brown skin, a tuft of black hair, and big dark brown eyes", personality: "a calm baby who loves being rocked and falls asleep to soft singing" },
  { id: "baby-noah", name: "Noah", age: 1, group: "infant", ethnicity: "African American", look: "deep brown skin, tight black curls, and a gummy grin with two new teeth", personality: "a giggly baby who claps at peekaboo and loves bath time splashing" },
  { id: "baby-mei", name: "Mei", age: 0, group: "infant", ethnicity: "Chinese American", look: "light golden skin, straight black hair, and dark almond-shaped eyes", personality: "a quiet, watchful baby who studies faces and loves soft blankets" },
  { id: "baby-eli", name: "Eli", age: 1, group: "infant", ethnicity: "Caucasian", look: "fair skin with rosy cheeks, wispy blond hair, and blue eyes", personality: "a busy baby, crawling everywhere and pulling up on every chair" },
  { id: "toddler-sofia", name: "Sofia", age: 3, group: "toddler", ethnicity: "Mexican", look: "warm tan skin, long dark brown hair in two braids, and brown eyes", personality: "a cheerful toddler who loves dancing, bubbles, and naming every animal she sees" },
  { id: "toddler-jamal", name: "Jamal", age: 2, group: "toddler", ethnicity: "African American", look: "rich brown skin, short black curls, and a dimpled smile", personality: "a sweet toddler who carries a stuffed elephant everywhere and loves story time" },
  { id: "toddler-hana", name: "Hana", age: 4, group: "toddler", ethnicity: "Korean American", look: "light skin, straight black hair with bangs, and dark brown eyes", personality: "a gentle toddler who loves drawing, stickers, and helping water plants" },
  { id: "toddler-owen", name: "Owen", age: 3, group: "toddler", ethnicity: "Caucasian", look: "fair freckled skin, curly red hair, and green eyes", personality: "an energetic toddler who loves trucks, puddles, and running at the park" },
  { id: "preteen-valentina", name: "Valentina", age: 11, group: "pre-teen", ethnicity: "Mexican", look: "warm brown skin, long wavy black hair, and dark brown eyes", personality: "a kind pre-teen who loves baking conchas, singing, and looking after younger kids" },
  { id: "preteen-marcus", name: "Marcus", age: 10, group: "pre-teen", ethnicity: "African American", look: "deep brown skin, short black hair, and brown eyes behind round glasses", personality: "a curious pre-teen who loves science books, chess, and building model boats" },
  { id: "preteen-priya", name: "Priya", age: 12, group: "pre-teen", ethnicity: "Indian American", look: "golden brown skin, long black hair in a ponytail, and dark brown eyes", personality: "a bright pre-teen who loves math puzzles, swimming, and spicy food" },
  { id: "preteen-emma", name: "Emma", age: 9, group: "pre-teen", ethnicity: "Caucasian", look: "fair skin, shoulder-length light brown hair, and hazel eyes", personality: "a thoughtful pre-teen who loves horses, drawing, and library days" },
  { id: "teen-diego", name: "Diego", age: 15, group: "teen", ethnicity: "Mexican", look: "tan skin, thick black hair, and brown eyes", personality: "a friendly teen who loves soccer, guitar, and cooking for people he cares about" },
  { id: "teen-aaliyah", name: "Aaliyah", age: 16, group: "teen", ethnicity: "African American", look: "rich brown skin, long black braids, and dark brown eyes", personality: "a confident teen who loves singing, fashion, and braiding hair for her friends" },
  { id: "teen-kenji", name: "Kenji", age: 14, group: "teen", ethnicity: "Japanese American", look: "light skin, straight black hair, and dark brown eyes", personality: "a calm teen who loves drawing comics, the ocean, and quiet mornings" },
  { id: "teen-grace", name: "Grace", age: 17, group: "teen", ethnicity: "Caucasian", look: "fair skin, long blond hair, and blue eyes", personality: "a kind older teen who loves babysitting, beach walks, and planning her future" },
  { id: "teen-fatima", name: "Fatima", age: 13, group: "teen", ethnicity: "Middle Eastern American", look: "olive skin, long dark brown hair, and brown eyes", personality: "a warm teen who loves poetry, baking, and teaching younger kids new words" },
  { id: "toddler-ines", name: "Inés", age: 4, group: "toddler", ethnicity: "Mexican", look: "warm brown skin, curly dark brown hair with a bow, and brown eyes", personality: "a playful toddler who loves pretend cooking and singing along to every song" },
] as const;
export type AdoptionChildId = (typeof ADOPTION_CHILDREN)[number]["id"];

/** Things a 12-or-older child might ask a parent to buy. */
const CHILD_SHOPPING_WISHES = [
  { itemName: "new sneakers with light-up soles", priceCents: 4500 },
  { itemName: "a skateboard with ocean waves on it", priceCents: 6000 },
  { itemName: "a video game everyone at school is playing", priceCents: 5000 },
  { itemName: "a sparkly hair bow set", priceCents: 1500 },
  { itemName: "a soccer ball, brand new", priceCents: 2500 },
  { itemName: "a drawing tablet for making art", priceCents: 8000 },
  { itemName: "a hoodie with a beach sunset on it", priceCents: 4000 },
  { itemName: "wireless earbuds for music", priceCents: 3500 },
  { itemName: "a book series, the whole set", priceCents: 5500 },
  { itemName: "a bicycle helmet in their favorite color", priceCents: 3000 },
  { itemName: "a plush turtle, big enough to hug", priceCents: 2800 },
  { itemName: "art supplies — markers, sketchbook, and colored pencils", priceCents: 3200 },
] as const;


// --- Kids system (Selena, 2026-12-30) --------------------------------------
// Kids 6+ ask, talk, play, read, and live at home with massive rotating
// variety by age/personality/likes/backstory, no immediate repeats, and
// memory of recent yes/no/gifts. Parent decides everything that leaves
// home or costs money. State lives in children.kid_state JSON so old
// saves gain it with safe defaults and nothing is lost.
export interface KidState {
  happiness: number; hunger: number; energy: number;
  intelligence: Record<string, number>;
  memory: string[]; recentAsks: string[]; recentTalks: string[];
  roomPaint: string; roomTheme: string;
  pendingGifts: string[]; lastAutoAt: number; talks: number;
  ageAnchorAt: number; ageAnchorAge: number; roomWant: string;
}
export function kidStateOf(raw: string | null | undefined): KidState {
  const base: KidState = { happiness: 72, hunger: 68, energy: 74, intelligence: {}, memory: [], recentAsks: [], recentTalks: [], roomPaint: "", roomTheme: "", pendingGifts: [], lastAutoAt: 0, talks: 0, ageAnchorAt: 0, ageAnchorAge: -1, roomWant: "" };
  try { const p = JSON.parse(raw || "{}") as Partial<KidState>; return { ...base, ...p, intelligence: p.intelligence ?? {}, memory: p.memory ?? [], recentAsks: p.recentAsks ?? [], recentTalks: p.recentTalks ?? [], pendingGifts: p.pendingGifts ?? [] }; }
  catch { return base; }
}
export function kidPersonalityOf(c: { personality?: string; sourceId: string; age: number }): string {
  if (c.personality) return c.personality;
  const found = ADOPTION_CHILDREN.find((a) => a.id === c.sourceId);
  if (found) return found.personality;
  return c.age <= 4 ? "a playful little one who loves stories, snacks, and being close to you"
    : c.age <= 8 ? "a curious kid who loves asking questions, drawing, and playing outside"
    : c.age <= 12 ? "a kind, funny kid who loves friends, books, games, and helping in the kitchen"
    : "a thoughtful teen who loves music, friends, and being trusted with real choices";
}
export function kidLikesOf(personality: string): string {
  const p = personality.toLowerCase();
  const likes: string[] = [];
  const map: [string, string][] = [["bak", "baking"], ["sing", "singing"], ["draw", "drawing"], ["book", "books"], ["science", "science"], ["soccer", "soccer"], ["guitar", "guitar"], ["ocean", "the ocean"], ["beach", "the beach"], ["danc", "dancing"], ["animal", "animals"], ["cook", "cooking"], ["fashion", "fashion"], ["swim", "swimming"], ["chess", "chess"], ["poetry", "poetry"], ["horse", "horses"], ["park", "the park"], ["music", "music"], ["comic", "comics"], ["story", "stories"], ["blanket", "cozy blankets"]];
  for (const [k, v] of map) if (p.includes(k) && !likes.includes(v)) likes.push(v);
  return likes.length ? likes.join(", ") : "playing, snacks, stories, and time with you";
}
export function agedAgeOf(c: { age: number; kidState?: string | null; createdAt?: Date | number }): { age: number; st: KidState; changed: boolean } {
  const st = kidStateOf(c.kidState);
  const created = c.createdAt instanceof Date ? c.createdAt.getTime() : typeof c.createdAt === "number" ? c.createdAt : Date.now();
  if (!st.ageAnchorAt || st.ageAnchorAge < 0) { st.ageAnchorAt = created; st.ageAnchorAge = c.age; }
  const years = Math.floor((Date.now() - st.ageAnchorAt) / (7 * 24 * 60 * 60 * 1000));
  const age = st.ageAnchorAge + Math.max(0, years);
  return { age, st, changed: age !== c.age || !kidStateOf(c.kidState).ageAnchorAt };
}
const pickFresh = <T,>(pool: T[], recent: string[], key: (x: T) => string): T => {
  const fresh = pool.filter((x) => !recent.includes(key(x)));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)]!;
};
const remember = (st: KidState, line: string) => { st.memory = [line, ...st.memory].slice(0, 12); };
const clampKid = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export const KID_SHOP_LABELS: Record<string, string> = {
  grocery: "Fresh and Go — grocery store", cafe: "Snowflake Café — café", restaurant: "the Pinewood Restaurant — restaurant",
  bakery: "the bakery — Mexican-style bakery", store: "the clothing store — clothing store", bookstore: "Supreme Reads — bookstore",
  furniture: "Comfort Overall — furniture shop", oddsends: "Cozy Linens — linen shop", selfcare: "self care — self-care store",
  bath: "All Things Bath — bath shop", pharmacy: "the pharmacy — pharmacy", cuddly: "the pet shop — pet shop",
  bulk: "Bulk Supplies — bulk supplies store", music: "the music shop — music shop", shoestore: "the shoe store — shoe store",
  babystore: "the baby store — baby store", fancystore: "the fancy clothing store — fancy clothing store",
  foodcourt: "the food court — food court", seashop: "Sea Shop — sea creature shop", phone: "the phone shop — phone shop",
  carshop: "the car shop — car shop", antique: "the Dusty Attic Antique Shop — antique shop",
  thrift: "Second Chance Thrift Shop — thrift shop", toystore: "Wonder Toys — toy store",
  park: "the park — park", beach: "the beach at Harbor Bay — beach", library: "the library — library",
};

// Massive rotating ask pool: kind, youngest age, question templates.
// {like} is filled from the child's own likes. Store-specific real-item
// asks and money asks are generated separately in kidAsk.
export const KID_ASKS: { kind: string; minAge: number; priceCents: number; texts: string[] }[] = [
  { kind: "go-park", minAge: 6, priceCents: 0, texts: ["Can I go to the park? I want the swings and the duck pond.", "Please can I go to the park? I'll stay where you can find me.", "Can I go play at the park? Maybe other kids will be there!", "The park, please? I want to kick a ball on the grass.", "Can I go to the park and feed the ducks?", "Please, the park? I practiced the monkey bars in my head all day."] },
  { kind: "go-beach", minAge: 6, priceCents: 0, texts: ["Can I go to the beach at Harbor Bay? Shells and sandcastles!", "Please can I go to the beach? I want to splash in the shallow waves.", "Can I go to the beach and hunt for pretty shells?", "The beach, please? I'll build you a castle with a moat.", "Can I go to Harbor Bay and listen to the waves up close?"] },
  { kind: "snack", minAge: 6, priceCents: 350, texts: ["Can I have a snack? Something crunchy, please.", "I'm a little hungry — can I get a snack?", "Can I have a cookie or some chips, please?", "Snack time? I was thinking something sweet.", "Can I get a small snack and share it with you?"] },
  { kind: "toy", minAge: 6, priceCents: 1200, texts: ["Can I pick a toy at Wonder Toys — toy store?", "Please can I get a new toy? I'll take such good care of it.", "Can we look at toys? I love {like} and I have ideas.", "A toy, please? Something I can play with every day."] },
  { kind: "book", minAge: 6, priceCents: 900, texts: ["Can I get a kids' book? I want to get smarter about {like}.", "Please can I pick a book? Reading makes my brain feel big.", "Can I have a new story book for my room?", "A book about {like}, please? I'll read it to you."] },
  { kind: "clothes", minAge: 6, priceCents: 1800, texts: ["Can I pick something to wear? I want to feel fancy.", "Please can I get a new outfit? I'll choose carefully.", "Can I look at clothes? Something soft and my favorite color."] },
  { kind: "homework", minAge: 6, priceCents: 0, texts: ["Will you help me with homework? The word problems are tricky.", "Can we do homework together? You explain it the nice way.", "Help me practice reading, please? I want to get really good.", "Can you quiz me? I studied and I want to show you."] },
  { kind: "sleepover", minAge: 8, priceCents: 0, texts: ["Can I have a sleepover idea night at home — blanket fort, stories, cocoa?", "Please can a friend sleep over sometime? We'll be so good.", "Sleepover plan: pillows, a movie, and popcorn. Can we?", "Can I invite a friend for a sleepover this weekend?"] },
  { kind: "bake", minAge: 6, priceCents: 600, texts: ["Can we bake something together? I love {like} and the kitchen smells amazing.", "Please can we make cookies? I'll stir and you pour.", "Can we bake muffins for breakfast tomorrow?", "Baking day, please? I want to decorate with sprinkles."] },
  { kind: "movie", minAge: 6, priceCents: 800, texts: ["Can we watch a movie together tonight? Blankets and popcorn.", "Please a family movie? You pick, I just want couch time.", "Can we have a movie night? I'll make the tickets out of paper."] },
  { kind: "icecream", minAge: 6, priceCents: 500, texts: ["Can I get ice cream? One scoop, I promise.", "Please can we get a sweet treat at the café?", "Ice cream walk, please? The beach air makes it taste better."] },
  { kind: "friend", minAge: 6, priceCents: 0, texts: ["Can I play with a friend today? We have a whole plan.", "Please can I invite a friend to play at the park?", "Can I go see if other kids are playing outside?"] },
  { kind: "read-together", minAge: 6, priceCents: 0, texts: ["Will you read with me? I picked the cozy spot already.", "Story time, please? You do the voices best.", "Can we read a chapter together before bed?"] },
  { kind: "music", minAge: 7, priceCents: 0, texts: ["Can we listen to music and dance in the living room?", "Please can I practice singing for you? I learned a new part.", "Music time? I love {like} and I want to show you."] },
  { kind: "pet", minAge: 7, priceCents: 0, texts: ["Can we visit the pet shop and say hello to the animals?", "Please can we look at the bunnies? Just looking, I promise.", "Can I help take care of a pet today? I'm gentle."] },
  { kind: "garden", minAge: 7, priceCents: 400, texts: ["Can I plant something in a pot? I want to watch it grow.", "Please can I get seeds? I'll water them every day."] },
  { kind: "craft", minAge: 6, priceCents: 700, texts: ["Can I get craft stuff? I want to make you a surprise.", "Please can we do art? I love {like} and glitter.", "Can I make a card for someone? I need paper and colors."] },
  { kind: "sport", minAge: 7, priceCents: 1000, texts: ["Can I get a ball? I want to practice outside.", "Please can we play catch? I'll get really good.", "Can I join in a game at the park?"] },
  { kind: "late-bed", minAge: 9, priceCents: 0, texts: ["Can I stay up a little later tonight? I'll be so tired tomorrow, I know, but please?", "Later bedtime, please? I'm not even sleepy yet."] },
  { kind: "phone-time", minAge: 10, priceCents: 0, texts: ["Can I have a little phone time to message my friend?", "Please can I listen to music on the phone for a bit?"] },
  { kind: "room", minAge: 6, priceCents: 0, texts: ["Can we make my room cozier? I have ideas about {like}.", "Please can we decorate my room together?", "Can my room get a new blanket? The soft kind."] },
  { kind: "backyard", minAge: 6, priceCents: 0, texts: ["Can I go play outside in the backyard?", "Please can I play outside? Fresh air, I promise I'll stay close.", "Outside time, please? I want to run around."] },
  { kind: "help-cook", minAge: 7, priceCents: 0, texts: ["Can I help cook dinner? I can stir and taste-test.", "Please let me help in the kitchen? I'm careful."] },
  { kind: "library", minAge: 6, priceCents: 0, texts: ["Can we go to the library? I want to learn about {like}.", "Library trip, please? Quiet voices, big books."] },
  { kind: "allowance-idea", minAge: 9, priceCents: 0, texts: ["Can I earn a little money helping around the house? I have a savings goal.", "Please can I do a chore for allowance? I'll do it properly."] },
];

// Massive rotating talk pool: parent picks, child answers by
// personality/likes/memory. {like} {memory} filled per child.
export const KID_TALKS: { topic: string; label: string; answers: string[] }[] = [
  { topic: "day", label: "How was your day?", answers: ["Good! The best part was thinking about {like}. What was your best part?", "Pretty great. I feel happy being home with you.", "A little of everything — but now is my favorite part, talking with you."] },
  { topic: "love", label: "Tell them you love them", answers: ["I love you too. Like, a lot a lot. Forever much.", "That makes my whole heart warm. I love you!", "I know. And I love you back, double."] },
  { topic: "want", label: "What do you want to do?", answers: ["Something with {like}, please! And you there with me.", "Park or beach or baking — you pick, I just want us time.", "Read together? Or play outside? I can't choose, both are perfect."] },
  { topic: "feelings", label: "How are you feeling?", answers: ["Happy and cozy. Being your kid is the best.", "A little tired, a little hungry, mostly happy.", "Good. Safe. Loved. That's the whole report."] },
  { topic: "friends", label: "Tell me about your friends", answers: ["My friends are funny. We talk about {like} a lot.", "I like playing with other kids at the park. Everyone is kind here.", "Friends are great, but you are still my favorite person."] },
  { topic: "dreams", label: "What do you dream about?", answers: ["Big dreams! {like}, and a house by the beach like ours.", "I dream about growing up kind and smart and still close to you.", "Sometimes I dream I'm flying over Harbor Bay. It's beautiful."] },
  { topic: "joke", label: "Tell me a joke", answers: ["Why did the cookie go to the doctor? It felt crumby! …I'll work on it.", "What do you call a fish with no eyes? A fsh. Get it?", "Why did the teddy say no to dessert? He was stuffed!"] },
  { topic: "school", label: "What are you learning?", answers: ["So much! Reading is my superpower now. Ask me anything about {like}.", "I like learning new words. They feel like treasures.", "Math is tricky but I'm getting braver at it."] },
  { topic: "homework", label: "Want homework help?", answers: ["Yes please. You explain it so it finally makes sense.", "Okay, but snack first? Brain food helps."] },
  { topic: "read", label: "Read together", answers: ["Yes! Cozy spot, your voice, best time ever.", "I'll pick the book — something about {like}."] },
  { topic: "memory", label: "Remember when…?", answers: ["I remember: {memory} That still makes me smile.", "Of course I remember. {memory}"] },
  { topic: "proud", label: "I'm proud of you", answers: ["Really? That makes me want to try even harder.", "Thank you. I try to be kind and brave like you taught me."] },
  { topic: "sorry", label: "Say sorry / make up", answers: ["It's okay. I love you. We're good, always.", "Thank you for saying that. Hug?"] },
  { topic: "future", label: "What do you want to be?", answers: ["Something with {like}! And kind. And maybe famous a little.", "I have ten ideas. I'll tell you all ten, slowly."] },
  { topic: "food", label: "What's your favorite food?", answers: ["Anything you make. But also snacks. Snacks are a food group.", "Warm, cozy food. The kind that smells like home."] },
  { topic: "song", label: "Sing together", answers: ["Yes! You start, I'll harmonize. We sound good together.", "My favorite! Music with you is the best."] },
  { topic: "story", label: "Tell me a story", answers: ["Once upon a time there was a kid who loved {like} and lived by the sea with the best parent ever. The end — for now.", "Okay, but you have to do the sound effects. Deal?"] },
  { topic: "worry", label: "Anything worrying you?", answers: ["Not really. When I worry, I come find you and it gets smaller.", "A little sometimes. Talking helps. Thank you for asking."] },
  { topic: "thanks", label: "Thank them for something", answers: ["You're welcome! I like helping. It feels good in my chest.", "Anytime. We're a team."] },
  { topic: "plan", label: "Plan something fun", answers: ["Beach, park, Wonder Toys, baking — in that order? Please?", "Let's plan a whole adventure day. I'll pack the snacks."] },
  { topic: "room", label: "How do you like your room?", answers: ["It's my cozy kingdom. Especially when you visit it.", "I love it. A blanket fort would make it perfect-er."] },
  { topic: "outside", label: "Want to play outside?", answers: ["Yes yes yes. Fresh air and running. Let's go!", "Backyard or park — either way, I'm in."] },
  { topic: "hug", label: "Give them a hug", answers: ["Best hug. I'm keeping this one forever.", "Hug received and returned, extra squeeze."] },
  { topic: "question", label: "Ask me anything", answers: ["Why is the ocean salty? …Okay, and why do we dream?", "If you could have any superpower, which one? Mine involves {like}."] },
  { topic: "room-want", label: "What do you want in your room? How should it look?", answers: ["I want my room to feel like {like} — cozy colors, my favorite blanket, and a spot that's just mine. Paint it soft and pretty, please.", "A reading corner, warm light, and things about {like} on the walls. That's my dream room.", "Keep it cozy: soft blanket, a place for my treasures, and colors that make me calm. You choosing with me is the best part."] },
  { topic: "food-want", label: "What food do you want me to make?", answers: ["Something warm you make at our table. I love eating together more than the food itself.", "Breakfast food, any time of day. Eggs, toast, something sweet — yes please."] },
  { topic: "clothes-want", label: "What do you want to wear / shop for?", answers: ["Something soft in my favorite color. I want to pick it with you at the store.", "Comfy and a little fancy. I trust your taste."] },
  { topic: "place-want", label: "Where do you want to go together?", answers: ["The beach at Harbor Bay, then a snack. Perfect day.", "The park if it's sunny, Wonder Toys if it's not. Either way, with you."] },
  { topic: "today-want", label: "What do you need from me today?", answers: ["Just time with you. And maybe a snack. Mostly you.", "Help me feel brave about one thing, then let's do something fun."] },
];

// --- Jobs -------------------------------------------------------------------
// Selena's planned jobs. Pay is per 4-hour shift. The truck driver can
// drive to the destination themselves or automatically be there; the
// restaurant/café serving work is its own hands-on sequence in the
// client that ends in finishRestaurantShift below.
export const JOBS = [
  { id: "cashier", label: "Cashier", payCents: 6000, where: "Fresh and Go — grocery store and the shops", blurb: "Run the register, scan, take cards on the card machine, and bag with a smile." },
  { id: "shop-assistant", label: "Shop assistant", payCents: 5600, where: "the clothing store", blurb: "Help shoppers, fetch what the talking mirror suggests, and keep the racks lovely." },
  { id: "truck-driver", label: "Truck driver", payCents: 8500, where: "the roads around town", blurb: "Drive diesel trucks full of deliveries. Choose to drive to the destination yourself, or automatically be there." },
  { id: "delivery-driver", label: "Delivery driver", payCents: 6800, where: "all over town", blurb: "An Amazon-style delivery person: load the van, follow the route, and bring packages to doors." },
  { id: "doctor", label: "Doctor", payCents: 24000, where: "the hospital", blurb: "See patients, listen carefully, and help people feel better." },
  { id: "veterinarian", label: "Veterinarian", payCents: 18000, where: "the hospital pet area", blurb: "Be the animal doctor in the hospital pet area: checkups for sick animals, gentle treatment for minor illnesses like sneezing, and shots and vaccinations — and tell every player when their pet's shots are due." },
  { id: "nurse", label: "Nurse", payCents: 14000, where: "the hospital", blurb: "Care for patients ward by ward — checks, comfort, and calm." },
  { id: "cleaner", label: "Cleaner", payCents: 6000, where: "the hospital", blurb: "Keep every hospital room safe and spotless; the work that makes all the other work possible." },
  { id: "daycare-teacher", label: "Daycare worker", payCents: 6400, where: "Little Snowflakes Daycare", blurb: "Stories, songs, snacks, and nap time with the little ones." },
  { id: "chef", label: "Chef", payCents: 9000, where: "the restaurant and café kitchens", blurb: "Cook table orders step by step in the kitchen — patty on the grill, fries, drinks — and hand the tray to the server." },
  { id: "server", label: "Restaurant server", payCents: 5600, where: "the restaurant, the café, and the bakery", blurb: "Seat customers, take orders, cook, serve, and run the card machine — work this job hands-on inside the restaurant, the café, or the bakery." },
  { id: "janitor", label: "Janitor", payCents: 5800, where: "the hospital", blurb: "The hospital's janitor: floors, halls, and waiting rooms kept gleaming and safe, early mornings and quiet evenings." },
  { id: "barista", label: "Barista", payCents: 5400, where: "the café", blurb: "Steam the milk, pour the mochas and boba teas, and learn every regular's usual order at the pet-friendly café — cats and dogs welcome." },
  { id: "baker", label: "Baker", payCents: 6200, where: "the bakery", blurb: "Up before dawn at the Mexican-style bakery: conchas, churros, pan dulce, tres leches, and cakes to order — plus the counter, the trays, and the order book. Counter shifts pay $20.00 for every two customers you serve." },
  { id: "librarian", label: "Librarian", payCents: 6600, where: "the library", blurb: "Run the desk at the library: check books in and out, run the braille shelves, and recommend the perfect story." },
  { id: "bank-teller", label: "Bank teller", payCents: 7000, where: "Harbor Bank — bank", blurb: "Welcome customers at Harbor Bank, handle accounts and cards, and read every number aloud, carefully." },
  { id: "music-assistant", label: "Music shop assistant", payCents: 5800, where: "the music shop", blurb: "Polish the brass, tune the strings, and help players find their instrument at the music shop." },
  { id: "city-hall-clerk", label: "Job Center clerk", payCents: 7200, where: "Job Center — job center", blurb: "Keep Marina Coast working from the Job Center: job postings, ID cards, driver's licenses, and a friendly front desk for the whole beach town." },
  { id: "beach-cleaner", label: "Beach cleaner", payCents: 2500, where: "the beach at Harbor Bay", blurb: "Clean the beach at Harbor Bay — pick up litter, rake the sand smooth, and keep the shore beautiful. Pays $25.00 for every 10 minutes of cleaning." },
  { id: "hospital-supply-manager", label: "Hospital supply manager", payCents: 8000, where: "Marina Coast Hospital — hospital", blurb: "Watch hospital supplies, spot what is running low like Tylenol, and place the order before it runs out." },
  { id: "pet-shop-worker", label: "Pet shop worker", payCents: 7200, where: "the pet shop", blurb: "Work hands-on at the pet shop: clean the cat, dog, bunny, bird, and turtle areas, and clean the fish tanks and aquarium step by step, filter included. Pays $12.00 for every area you finish." },
] as const;
export type JobId = (typeof JOBS)[number]["id"];
const jobById = (id: string | null) => JOBS.find((j) => j.id === id) ?? null;


// --- the pet shop ------------------------------------------------------
// Selena named the pet shop exactly "the pet shop" (plain label underneath:
// "pet shop"). These are the pets waiting there. Adopting one goes
// through adoptPetFromCuddly so the pet lands in the same saved pets
// system as home adoption — pet-friendly apartments only, the $200 pet
// deposit once, $50 a month pet rent — plus the adoption price below.
// The client mirrors this list for browsing (CUDDLY_PETS_CLIENT);
// prices here are the ones actually charged.
export const CUDDLY_PETS = [
  { id: "tabby-kitten", kind: "cat", label: "cuddly tabby kitten", priceCents: 8500, detail: "A cuddly tabby kitten with soft stripes, a loud purr, and a habit of falling asleep mid-play. Litter-trained and ready to be held." },
  { id: "calm-adult-cat", kind: "cat", label: "calm adult cat who loves laps", priceCents: 6000, detail: "A calm adult cat who has already decided laps are the best place in the world. Gentle, litter-trained, and a champion napper." },
  { id: "happy-puppy", kind: "dog", label: "happy little puppy", priceCents: 15000, detail: "A happy little puppy with floppy ears and a tail that never stops. Learning house rules fast and loves everyone it meets." },
  { id: "gentle-adult-dog", kind: "dog", label: "gentle adult dog, leash-trained", priceCents: 10000, detail: "A gentle adult dog, already leash-trained, who walks politely beside you and leans against your leg for scratches." },
  { id: "cheerful-budgie", kind: "bird", label: "cheerful budgie who chirps hello", priceCents: 4500, detail: "A cheerful budgie with soft green feathers who chirps hello in the morning and loves millet spray." },
  { id: "sweet-cockatiel", kind: "bird", label: "sweet cockatiel who whistles tunes", priceCents: 9000, detail: "A sweet cockatiel with a jaunty crest who whistles little tunes and bows its head for gentle scratches." },
  { id: "goldfish", kind: "fish", label: "bright orange goldfish", priceCents: 1200, detail: "A bright orange goldfish with flowing fins, happy in a tank or in a built-in aquarium." },
  { id: "angelfish", kind: "fish", label: "graceful tropical angelfish", priceCents: 2500, detail: "A graceful tropical angelfish that glides through the water like a slow silver sail." },
  { id: "baby-turtle", kind: "turtle", label: "tiny baby turtle", priceCents: 5500, detail: "A tiny baby turtle, small enough to sit in your palm, who paddles happily and basks under a warm lamp." },
  { id: "wise-turtle", kind: "turtle", label: "calm, wise older turtle", priceCents: 7000, detail: "A calm, wise older turtle with a patterned shell, in no hurry about anything, ever. A peaceful roommate." },
  { id: "floppy-bunny", kind: "bunny", label: "floppy-eared bunny who hops in happy circles", priceCents: 6500, detail: "A floppy-eared bunny with the softest fur, who hops in happy circles — boing, boing — and melts into a puddle when you stroke those long ears." },
  { id: "tiny-bunny", kind: "bunny", label: "tiny baby bunny, small enough for two hands", priceCents: 8000, detail: "A tiny baby bunny, small enough to rest in two hands, with a twitchy nose and sudden joyful hops — boing! Loves hay, apple bites, and being talked to softly." },
  { id: "maine-coon-cat", kind: "cat", label: "big fluffy Maine Coon cat", priceCents: 18000, detail: "A big fluffy Maine Coon with a lion-like ruff, tufted ears, and a gentle, dog-like way of following you from room to room." },
  { id: "siamese-cat", kind: "cat", label: "talkative Siamese cat", priceCents: 16000, detail: "A sleek Siamese cat with blue eyes and a lot to say. This one will answer you back and supervise everything you do." },
  { id: "persian-cat", kind: "cat", label: "soft Persian cat who loves brushing", priceCents: 17000, detail: "A soft, long-haired Persian cat who melts when brushed and prefers a calm lap and a quiet sunny corner." },
  { id: "ragdoll-cat", kind: "cat", label: "floppy Ragdoll cat", priceCents: 16500, detail: "A Ragdoll cat who goes happily floppy in your arms, with soft blue eyes and a purr like a little motor." },
  { id: "labrador-puppy", kind: "dog", label: "waggly Labrador puppy", priceCents: 22000, detail: "A waggly Labrador puppy who loves people, water, and carrying toys around to show everybody." },
  { id: "golden-retriever", kind: "dog", label: "sweet Golden Retriever", priceCents: 24000, detail: "A sweet Golden Retriever with a soft golden coat, a gentle mouth for carrying things, and a smile for everyone." },
  { id: "french-bulldog", kind: "dog", label: "snorty little French Bulldog", priceCents: 26000, detail: "A snorty little French Bulldog with bat ears, a sturdy body, and a talent for comic timing." },
  { id: "dachshund", kind: "dog", label: "long little Dachshund", priceCents: 19000, detail: "A long little Dachshund — a sausage dog with short legs, a big bark, and a brave heart." },
  { id: "canary", kind: "bird", label: "singing yellow canary", priceCents: 7000, detail: "A bright yellow canary who sings clear, cheerful songs in the morning light." },
  { id: "lovebird", kind: "bird", label: "peach-faced lovebird", priceCents: 8500, detail: "A peach-faced lovebird, small and bright, who loves shredding paper strips and tucking them in its feathers." },
  { id: "zebra-finch", kind: "bird", label: "tiny zebra finch who beeps softly", priceCents: 3500, detail: "A tiny zebra finch with striped cheeks who beeps softly and hops from perch to perch all day." },
  { id: "betta-fish", kind: "fish", label: "flowing-finned betta fish", priceCents: 1800, detail: "A betta fish with long flowing fins that ripple like a ribbon when it swims." },
  { id: "guppy", kind: "fish", label: "rainbow-tailed guppy", priceCents: 900, detail: "A little guppy with a rainbow fan tail, always wiggling and exploring." },
  { id: "neon-tetra", kind: "fish", label: "glowing neon tetra", priceCents: 700, detail: "A tiny neon tetra with a glowing blue stripe that shines as it swims with its friends." },
  { id: "cory-catfish", kind: "fish", label: "busy little cory catfish", priceCents: 1400, detail: "A busy little cory catfish who snuffles along the gravel with its whiskers, keeping the tank floor tidy." },
] as const;
export type CuddlyPetId = (typeof CUDDLY_PETS)[number]["id"];

type StateResponse = z.infer<typeof stateResponse>;

function apartmentDescriptionFor(p: {
  apartmentTier: "basic" | "luxury";
  apartmentBedrooms: number;
  apartmentBathrooms: number;
  apartmentFloor: number;
  apartmentSqft: number;
  rentCents: number;
  firstMonthFree: number;
  petFriendly: number;
  hasAquarium: number;
}): string {
  const tierLabel = p.apartmentTier === "luxury" ? "luxury" : "basic";
  const rent = `$${(p.rentCents / 100).toFixed(0)} a month`;
  const freeNote = p.firstMonthFree
    ? "Your first month is free, so you have time to save up before rent is due."
    : "";
  const balconyNote =
    p.apartmentFloor >= 2 ? " It has a balcony with a sliding door." : " It is on the main floor, steps from the pool, hot tub, sauna, and gym — everyone gets access to the amenities.";
  const luxuryExtras =
    p.apartmentTier === "luxury"
      ? " Inside: a walk-in shower and a deep bathtub, bidet toilets, walk-in closets, a bigger kitchen with marble counters and a dishwasher, floor-to-ceiling windows, a pantry, a washer and dryer right in the unit, and a cozy built-in fireplace in the living room — light it on cold evenings and listen to the fire crackle."
      : " Inside: tile floors throughout (no carpet) and double sinks. Laundry is in the shared laundromat in the complex, $10 a load. Basic apartments do not have a fireplace.";
  const petNote = p.petFriendly
    ? " This one is pet-friendly — cats, dogs, bunnies, birds, fish, and turtles are welcome with a $200 pet deposit and $50 a month pet rent."
    : "";
  const aquariumNote = p.hasAquarium ? " It even has a big, luxurious built-in aquarium." : "";
  const layoutNote = " Every home has a pantry, kitchen cabinets, and a fridge for groceries, plus starter cookware in the cabinets — two pots, two pans, spoons, whisks, a strainer, and baking dishes — so you can cook right away. Apartments have a storage unit out on the balcony; beach houses have a garage. Your home is laid out in order so it never feels cluttered: living room first, then your bedroom, the talking mirror between the bedroom and the linen closet, the bathroom, the aquarium right next to the bathroom, the patio door for the balcony between the aquarium and the kitchen, and the kitchen last.";
  return `Your ${tierLabel} apartment: ${p.apartmentBedrooms} bedroom${p.apartmentBedrooms === 1 ? "" : "s"}, ${p.apartmentBathrooms} bathroom${p.apartmentBathrooms === 1 ? "" : "s"}, ${p.apartmentSqft} square feet, on floor ${p.apartmentFloor}. Rent is ${rent} after the free month. ${freeNote}${balconyNote}${luxuryExtras}${petNote}${aquariumNote}${layoutNote} The complex has an elevator, and you got a set of keys plus a key card as backup.`;
}


// --- Bakery back-room supplies ---------------------------------------------
// The bakery starts with a BIG stock of every supply. Baking, prepping
// special orders, and serving customers use supplies up; buying at
// Bulk Supplies — bulk supplies store restocks them automatically at
// checkout. Low stock warns "you should probably go buy more"; out of
// stock puts up the sign "We are out of [item]".
export const BAKERY_SUPPLIES = [
  { key: "flour", label: "flour" }, { key: "sugar", label: "sugar" },
  { key: "powdered-sugar", label: "powdered sugar" }, { key: "brown-sugar", label: "brown sugar" },
  { key: "cocoa", label: "cocoa powder" }, { key: "baking-powder", label: "baking powder" },
  { key: "baking-soda", label: "baking soda" }, { key: "yeast", label: "yeast" },
  { key: "vanilla", label: "vanilla" }, { key: "cinnamon", label: "cinnamon" },
  { key: "butter", label: "butter" }, { key: "eggs", label: "eggs" },
  { key: "milk", label: "milk" }, { key: "cream-cheese", label: "cream cheese" },
  { key: "heavy-cream", label: "heavy cream" }, { key: "condensed-milk", label: "condensed milk" },
  { key: "chocolate-chips", label: "chocolate chips" }, { key: "chopped-nuts", label: "chopped nuts" },
  { key: "fruit-cocktail", label: "fruit cocktail" }, { key: "jello", label: "jello" },
  { key: "sprinkles-rainbow", label: "rainbow sprinkles" }, { key: "sprinkles-chocolate", label: "chocolate sprinkles" },
  { key: "sprinkles-pink", label: "pink sprinkles" }, { key: "sprinkles-blue", label: "blue sprinkles" },
  { key: "sprinkles-gold", label: "gold sprinkles" }, { key: "sprinkles", label: "sprinkles" },
  { key: "coffee", label: "coffee" }, { key: "tea", label: "tea" },
  { key: "boba-pearls", label: "boba pearls" }, { key: "honey", label: "honey" },
  { key: "hot-chocolate-mix", label: "hot chocolate mix" }, { key: "marshmallows", label: "marshmallows" },
  { key: "cake-boxes", label: "cake boxes" }, { key: "cupcake-liners", label: "cupcake liners" },
  { key: "bakery-bags", label: "bakery bags" },
  // Everything else a bakery or restaurant runs on, in bulk (Selena,
  // Dec 2026). New keys seed at the same big starting stock; saved
  // progress and existing stock rows are untouched.
  { key: "bread-flour", label: "bread flour" }, { key: "whole-wheat-flour", label: "whole wheat flour" },
  { key: "masa-harina", label: "masa harina" }, { key: "cornmeal", label: "cornmeal" },
  { key: "salt", label: "salt" }, { key: "cornstarch", label: "cornstarch" },
  { key: "shortening", label: "shortening" }, { key: "cooking-oil", label: "cooking oil" },
  { key: "molasses", label: "molasses" }, { key: "dulce-de-leche", label: "dulce de leche" },
  { key: "pie-filling", label: "pie filling" }, { key: "dried-fruit", label: "dried fruit" },
  { key: "shredded-coconut", label: "shredded coconut" }, { key: "peanut-butter", label: "peanut butter" },
  { key: "chocolate", label: "chocolate for melting" }, { key: "spices-and-extracts", label: "spices and extracts" },
  { key: "sour-cream", label: "sour cream" }, { key: "cheese", label: "cheese" },
  { key: "rice", label: "rice" }, { key: "pasta", label: "pasta" },
  { key: "beans", label: "beans" }, { key: "tortillas", label: "tortillas" },
  { key: "canned-tomatoes", label: "canned tomatoes and tomato sauce" }, { key: "salsa", label: "salsa" },
  { key: "frozen-potatoes", label: "frozen potatoes and vegetables" }, { key: "chicken", label: "chicken" },
  { key: "beef", label: "beef" }, { key: "pork", label: "pork, bacon, and sausage" },
  { key: "seafood", label: "seafood" }, { key: "condiments", label: "condiments and dressings" },
  { key: "napkins-and-paper", label: "napkins and paper goods" }, { key: "gloves-and-safety", label: "gloves and safety supplies" },
  { key: "parchment-and-foil", label: "parchment and foil" }, { key: "cleaning-supplies", label: "cleaning supplies" },
  { key: "to-go-containers", label: "to-go containers" }, { key: "bakery-equipment", label: "bakery equipment" },
  { key: "frosting", label: "frosting" }, { key: "lemon", label: "lemons and lemon juice" },
  { key: "drinks", label: "juices and bottled drinks" },
] as const;
export type BakerySupplyKey = (typeof BAKERY_SUPPLIES)[number]["key"];
const BAKERY_START_UNITS = 50;
const BAKERY_LOW_UNITS = 8;

async function ensureBakerySupplies(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.bakerySupplies);
  const have = new Set(rows.map((r) => r.key));
  const missing = BAKERY_SUPPLIES.filter((s) => !have.has(s.key));
  if (missing.length > 0) {
    const statements: BatchItem<"sqlite">[] = missing.map((s) =>
      db.insert(schema.bakerySupplies).values({ key: s.key, label: s.label, units: BAKERY_START_UNITS }),
    );
    const [first, ...rest] = statements;
    if (first) await db.batch([first, ...rest]);
  }
  const all = await db.select().from(schema.bakerySupplies);
  const byKey = new Map(all.map((r) => [r.key, r]));
  return BAKERY_SUPPLIES.map((s) => {
    const row = byKey.get(s.key);
    const units = row?.units ?? BAKERY_START_UNITS;
    return { key: s.key as string, label: s.label, units, low: units > 0 && units <= BAKERY_LOW_UNITS, out: units <= 0 };
  });
}

/** Which back-room supply a Bulk Supplies purchase restocks, by name.
 *  Specific names are checked before general ones (powdered sugar
 *  before sugar, cream cheese before cheese, chocolate chips before
 *  chocolate), so every bulk item lands on the right shelf. */
function supplyKeyForBulkName(name: string): BakerySupplyKey {
  const n = name.toLowerCase();
  if (n.includes("sprinkles")) {
    if (n.includes("rainbow")) return "sprinkles-rainbow";
    if (n.includes("chocolate")) return "sprinkles-chocolate";
    if (n.includes("pink")) return "sprinkles-pink";
    if (n.includes("blue")) return "sprinkles-blue";
    if (n.includes("gold")) return "sprinkles-gold";
    return "sprinkles";
  }
  // Packaging, paper, safety, cleaning, and equipment first — their
  // names can contain food words ("cake pans", "coffee sleeves").
  if (n.includes("cake boxes")) return "cake-boxes";
  if (n.includes("cupcake liners")) return "cupcake-liners";
  if (n.includes("bakery bags") || n.includes("piping bags")) return "bakery-bags";
  if (n.includes("parchment") || n.includes("foil") || n.includes("plastic wrap")) return "parchment-and-foil";
  if (n.includes("gloves") || n.includes("aprons") || n.includes("hair nets") || n.includes("sanitizer")) return "gloves-and-safety";
  if (n.includes("napkins") || n.includes("paper plates") || n.includes("paper towels") || n.includes("cutlery") || n.includes("doilies") || n.includes("stir sticks") || n.includes("straws") || n.includes("coffee sleeves")) return "napkins-and-paper";
  if (n.includes("to-go") || n.includes("takeout") || n.includes("soup cups") || n.includes("cups and lids") || n.includes("pie tins")) return "to-go-containers";
  if (n.includes("dish soap") || n.includes("floor cleaner") || n.includes("trash bags") || n.includes("cleaner")) return "cleaning-supplies";
  if (n.includes("sheet pans") || n.includes("muffin tins") || n.includes("loaf pans") || n.includes("cake pans") || n.includes("mixing bowls") || n.includes("whisks") || n.includes("spatulas") || n.includes("piping tips") || n.includes("rolling pins") || n.includes("measuring")) return "bakery-equipment";
  if (n.includes("frosting")) return "frosting";
  if (n.includes("tortilla") || n.includes("tostada")) return "tortillas";
  // Flours and dry baking goods.
  if (n.includes("bread flour")) return "bread-flour";
  if (n.includes("whole wheat flour")) return "whole-wheat-flour";
  if (n.includes("masa harina")) return "masa-harina";
  if (n.includes("cornmeal")) return "cornmeal";
  if (n.includes("flour")) return "flour";
  if (n.includes("powdered sugar") || n.includes("confectioners")) return "powdered-sugar";
  if (n.includes("brown sugar")) return "brown-sugar";
  if (n.includes("sugar") || n.includes("sweetener")) return "sugar";
  if (n.includes("baking powder")) return "baking-powder";
  if (n.includes("baking soda")) return "baking-soda";
  if (n.includes("yeast")) return "yeast";
  if (n.includes("cornstarch")) return "cornstarch";
  if (n.includes("cocoa")) return "cocoa";
  if (n.includes("chocolate chips") || n.includes("chocolate chunks")) return "chocolate-chips";
  if (n.includes("hot chocolate")) return "hot-chocolate-mix";
  if (n.includes("chocolate") || n.includes("almond bark") || n.includes("melting wafers")) return "chocolate";
  if (n.includes("vanilla")) return "vanilla";
  if (n.includes("cinnamon")) return "cinnamon";
  if (n.includes("jello")) return "jello";
  if (n.includes("extract") || n.includes("nutmeg") || n.includes("ginger") || n.includes("cloves") || n.includes("allspice") || n.includes("cardamom") || n.includes("cream of tartar") || n.includes("pectin") || n.includes("gelatin") || n.includes("rose water") || n.includes("orange blossom") || n.includes("spice")) return "spices-and-extracts";
  if (n.includes("marshmallow")) return "marshmallows";
  if (n.includes("chopped nuts") || n.includes("almonds") || n.includes("pecan") || n.includes("walnut") || n.includes("peanuts") && !n.includes("peanut butter")) return "chopped-nuts";
  if (n.includes("peanut butter")) return "peanut-butter";
  if (n.includes("coconut")) return "shredded-coconut";
  if (n.includes("raisins") || n.includes("dried cranberries") || n.includes("dried apricots") || n.includes("dried fruit") || n.includes("candied cherries")) return "dried-fruit";
  if (n.includes("pie filling") || n.includes("jam") || n.includes("canned pumpkin") || n.includes("applesauce") || n.includes("hazelnut spread")) return "pie-filling";
  if (n.includes("fruit cocktail")) return "fruit-cocktail";
  if (n.includes("dulce de leche") || n.includes("cajeta")) return "dulce-de-leche";
  if (n.includes("molasses")) return "molasses";
  if (n.includes("shortening") || n.includes("lard")) return "shortening";
  if (n.includes("oil") || n.includes("cooking spray")) return "cooking-oil";
  // Dairy, eggs, and cheese.
  if (n.includes("cream cheese")) return "cream-cheese";
  if (n.includes("sour cream")) return "sour-cream";
  if (n.includes("heavy cream") || n.includes("whipped cream") || n.includes("creamer")) return "heavy-cream";
  if (n.includes("condensed milk")) return "condensed-milk";
  if (n.includes("buttermilk")) return "milk";
  if (n.includes("butter")) return "butter";
  if (n.includes("egg")) return "eggs";
  if (n.includes("cheese") || n.includes("mozzarella") || n.includes("cheddar") || n.includes("parmesan") || n.includes("queso")) return "cheese";
  if (n.includes("salt")) return "salt";
  if (n.includes("milk") || n.includes("buttermilk") || n.includes("half and half") || n.includes("yogurt")) return "milk";
  // Café.
  if (n.includes("coffee") || n.includes("espresso")) return "coffee";
  if (n.includes("boba")) return "boba-pearls";
  if (n.includes("honey")) return "honey";
  if (n.includes("orange juice") || n.includes("lemonade") || n.includes("bottled water")) return "drinks";
  if (n.includes("lemon")) return "lemon";
  if (n.includes("matcha") || n.includes(" teas") || n.includes(" tea ") || n.endsWith(" tea")) return "tea";
  if (n.includes("syrup")) return "spices-and-extracts";
  // Restaurant staples.
  if (n.includes("salsa") || n.includes("chiles") || n.includes("jalapeño") || n.includes("chipotle")) return "salsa";
  if (n.includes("tomato") || n.includes("marinara") || n.includes("pizza sauce")) return "canned-tomatoes";
  if (n.includes("rice")) return "rice";
  if (n.includes("pasta") || n.includes("penne") || n.includes("spaghetti") || n.includes("macaroni") || n.includes("noodles")) return "pasta";
  if (n.includes("beans")) return "beans";
  if (n.includes("french fries") || n.includes("hash browns") || n.includes("frozen potatoes") || n.includes("frozen mixed vegetables")) return "frozen-potatoes";
  if (n.includes("broth")) return "condiments";
  if (n.includes("chicken") || n.includes("turkey")) return "chicken";
  if (n.includes("ground beef") || n.includes("burger patties") || n.includes("beef")) return "beef";
  if (n.includes("bacon") || n.includes("sausage") || n.includes("ham") || n.includes("pork") || n.includes("pepperoni") || n.includes("hot dogs")) return "pork";
  if (n.includes("shrimp") || n.includes("salmon") || n.includes("fish") || n.includes("tilapia") || n.includes("seafood")) return "seafood";
  if (n.includes("ketchup") || n.includes("mustard") || n.includes("mayonnaise") || n.includes("dressing") || n.includes("vinegar") || n.includes("soy sauce") || n.includes("condiment") || n.includes("barbecue sauce") || n.includes("hot sauce")) return "condiments";
  return "flour";
}


// --- Harbor Bay sea life ----------------------------------------------------
// The Sea Shop's living catalog and everything the nets can catch.
// Every creature can be bought to cook or to put in the tank —
// unless it can't go in a tank (too big, too wild), and then the
// game says so plainly: "Can't put in tank" — and you can cook it
// instead. A few can't be cooked either (seahorses, jellyfish,
// pufferfish); those are tank-only or sell-only.
export interface SeaSpecies {
  id: string; label: string; rarity: string; size: string;
  priceCents: number; sellPriceCents: number;
  canTank: boolean; canCook: boolean; breedable: boolean; detail: string;
}
const SEA = (id: string, label: string, rarity: string, size: string, priceCents: number, sellPriceCents: number, canTank: boolean, canCook: boolean, breedable: boolean, detail: string): SeaSpecies =>
  ({ id, label, rarity, size, priceCents, sellPriceCents, canTank, canCook, breedable, detail });
export const SEA_SPECIES: SeaSpecies[] = [
  SEA("little-fish", "little silver fish", "common", "small", 600, 500, true, true, true, "A little silver fish that darts and glitters in the tank. Breeds happily in pairs."),
  SEA("shrimp", "little pink shrimp", "common", "small", 500, 450, true, true, true, "A little pink shrimp with busy whiskers. Breeds happily in pairs, and cooks up sweet."),
  SEA("snail", "garden-of-the-sea snail", "common", "small", 400, 350, true, true, true, "A slow, steady sea snail that keeps the tank glass clean. Breeds happily in pairs."),
  SEA("tiny-crab", "tiny shore crab", "common", "small", 700, 600, true, true, true, "A tiny shore crab that waves its little claws. Lives happily with shrimp and snails."),
  SEA("sea-star", "orange sea star", "uncommon", "small", 1200, 1000, true, false, false, "An orange sea star that creeps slowly over the rocks. Tank only — nobody cooks a sea star."),
  SEA("hermit-crab", "hermit crab in a borrowed shell", "common", "small", 900, 800, true, true, false, "A hermit crab carrying its borrowed shell home on its back, trading up whenever it grows."),
  SEA("clownfish", "clownfish with white stripes", "uncommon", "small", 1800, 1500, true, false, true, "A clownfish with bright white stripes that wiggles in its anemone. Tank only, and breeds in pairs."),
  SEA("blue-tang", "royal blue tang", "rare", "small", 4500, 4200, true, false, false, "A royal blue tang, vivid as a jewel, gliding through the tank. Tank only."),
  SEA("seahorse", "curly-tailed seahorse", "rare", "small", 5200, 5000, true, false, true, "A curly-tailed seahorse that holds onto sea grass with its tail. Tank only — seahorses are for watching, never cooking."),
  SEA("goby", "watchman goby", "uncommon", "small", 1500, 1200, true, true, true, "A watchman goby that guards its burrow and shares it with a shrimp friend."),
  SEA("damselfish", "electric-blue damselfish", "common", "small", 800, 650, true, true, true, "An electric-blue damselfish, bold and bright for something so small."),
  SEA("anemone", "waving sea anemone", "uncommon", "small", 2000, 1700, true, false, false, "A sea anemone waving soft tentacles like a flower that dances. Tank only."),
  SEA("coral", "pink coral branch", "uncommon", "small", 2600, 2200, true, false, false, "A pink coral branch that makes the whole tank look like a reef garden. Tank only."),
  SEA("sand-dollar", "sand dollar", "common", "small", 300, 250, true, false, false, "A flat round sand dollar with a flower pattern. Pretty in the tank, not for cooking."),
  SEA("sea-urchin", "purple sea urchin", "uncommon", "medium", 1600, 1900, true, true, false, "A purple sea urchin, spiny all over. Rich and delicious cooked, handsome in the tank."),
  SEA("oyster", "plump oyster", "common", "small", 800, 900, true, true, false, "A plump oyster in a rough shell. Sometimes — rarely — there is a pearl inside."),
  SEA("clam", "big clam", "common", "medium", 700, 800, true, true, false, "A big clam that opens and closes slow as a yawn. Cooks up tender in chowder."),
  SEA("scallop", "fan-shell scallop", "uncommon", "small", 1100, 1300, true, true, false, "A scallop in a fan-shaped shell that can swim by clapping. Sweet and delicate cooked."),
  SEA("mussel", "blue mussel", "common", "small", 500, 600, true, true, false, "A blue mussel clinging to the rocks. Steam them open with garlic and butter."),
  SEA("abalone", "rainbow abalone", "rare", "medium", 6800, 7500, true, true, false, "An abalone with a rainbow mother-of-pearl shell. Rare, and worth a lot at the Sea Shop."),
  SEA("conch", "queen conch", "rare", "medium", 5400, 6000, true, true, false, "A queen conch in a big pink-lipped shell. Hold it to your ear and hear the ocean."),
  SEA("crab", "blue crab", "common", "medium", 1400, 1600, true, true, false, "A blue crab with strong claws and sweet meat. Watch your fingers."),
  SEA("lobster", "red lobster", "uncommon", "medium", 3200, 3800, true, true, false, "A red lobster with crusher claws. Fancy in the tank, fancier on a plate."),
  SEA("squid", "pale squid", "common", "medium", 1200, 1400, false, true, false, "A pale squid that jets backward through the water. Too wild for a tank — cook it instead."),
  SEA("octopus", "clever octopus", "rare", "medium", 8900, 9800, false, true, false, "A clever octopus that can open jars and squeeze through anything. Can't put in tank — it would escape by morning. Cook it, or sell it dear."),
  SEA("jellyfish", "moon jellyfish", "rare", "medium", 7600, 7200, true, false, false, "A moon jellyfish drifting like a slow bell. Tank only, with gentle water — never for cooking."),
  SEA("pufferfish", "round pufferfish", "rare", "small", 6200, 5800, true, false, false, "A round pufferfish that puffs up when startled. Tank only — pufferfish are poisonous to eat."),
  SEA("lionfish", "striped lionfish", "rare", "medium", 8400, 8000, false, false, false, "A striped lionfish with venomous spines and flowing fins. Can't put in tank and can't cook it — sell it to the Sea Shop, who know how to handle it."),
  SEA("eel", "green moray eel", "uncommon", "large", 4600, 5200, false, true, false, "A green moray eel, long and strong. Too big and wild for a home tank — cook it instead."),
  SEA("stingray", "spotted stingray", "rare", "large", 12500, 14000, false, true, false, "A spotted stingray that flies through the water on wide wings. Can't put in tank — it needs the whole ocean. Rare catches sell for a lot."),
  SEA("shark-pup", "baby shark", "very rare", "large", 24000, 28000, false, false, false, "A baby shark, sleek and strong. Can't put in tank and nobody cooks a shark — the Sea Shop pays a fortune and releases it safe."),
  SEA("tuna", "big silver tuna", "uncommon", "large", 5800, 6600, false, true, false, "A big silver tuna, built for speed. Can't put in tank — cook it, and feed the whole table."),
  SEA("swordfish", "massive swordfish", "rare", "massive", 16800, 19500, false, true, false, "A massive swordfish with a long sword bill. Only a large net could catch this. Can't put in tank — cook it or sell it for a lot."),
  SEA("king-crab", "massive king crab", "rare", "massive", 15200, 17800, false, true, false, "A massive king crab with legs like walking sticks. Can't put in tank — the legs alone fill a table."),
  SEA("sea-bass", "sea bass", "common", "medium", 1900, 2200, true, true, false, "A sea bass with silvery scales. Fine in a big tank, finer roasted with lemon."),
  SEA("snapper", "red snapper", "common", "medium", 1700, 2000, true, true, false, "A red snapper, rosy and firm. A classic cooking fish."),
  SEA("mackerel", "striped mackerel", "common", "medium", 900, 1100, false, true, false, "A striped mackerel, oily and rich. Too fast and wild for a tank — cook it."),
  SEA("sardine", "little sardine", "common", "small", 300, 350, true, true, true, "A little sardine that loves company. Breeds in the tank and grills up beautifully."),
  SEA("anchovy", "tiny anchovy", "common", "small", 250, 300, true, true, true, "A tiny anchovy, small but full of flavor."),
  SEA("salmon", "wild salmon", "uncommon", "large", 3400, 4000, false, true, false, "A wild salmon, strong from swimming upstream. Can't put in tank — cook it pink and flaky."),
  SEA("golden-fish", "golden fish that glows", "very rare", "small", 32000, 38000, true, false, true, "A golden fish that glows soft as lamplight. Very rare — the Sea Shop pays a fortune, and it breeds true in the tank."),
];
const seaSpeciesById = (id: string) => SEA_SPECIES.find((sp) => sp.id === id) ?? null;

/** Tank room: apartments get a decent-size outside aquarium; a
 *  Marina Bay house with the massive outside aquarium holds far more. */
function tankCapacity(p: { homeKind: string; houseHasAquarium: number; hasAquarium: number }): number {
  if (p.homeKind === "house") return p.houseHasAquarium === 1 ? 500 : 60;
  return p.hasAquarium === 1 ? 80 : 40;
}

/** The starter breeding pairs (Selena, Dec 2026): every home starts
 *  with a breeding pair each of shrimp, little fish, and snails in
 *  the outside aquarium. Granted exactly once per player. */
async function ensureSeaStarter(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [p] = await db.select().from(schema.player).limit(1);
  if (!p || p.seaStarterGranted === 1) return;
  const starterIds = ["shrimp", "shrimp", "little-fish", "little-fish", "snail", "snail"];
  const statements: BatchItem<"sqlite">[] = starterIds.map((id) => {
    const sp = seaSpeciesById(id)!;
    return db.insert(schema.seaCreatures).values({
      species: sp.id, label: sp.label, rarity: sp.rarity, size: sp.size,
      location: "tank", source: "starter breeding pair",
      sellPriceCents: sp.sellPriceCents,
      canTank: sp.canTank ? 1 : 0, canCook: sp.canCook ? 1 : 0,
      breedable: sp.breedable ? 1 : 0,
    });
  });
  statements.push(db.update(schema.player).set({ seaStarterGranted: 1 }).where(eq(schema.player.id, p.id)));
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

const SHELL_FINDS: { name: string; rarity: string; sellPriceCents: number; weight: number }[] = [
  { name: "plain white clam shell", rarity: "plain", sellPriceCents: 50, weight: 18 },
  { name: "smooth gray pebble shell", rarity: "plain", sellPriceCents: 50, weight: 14 },
  { name: "striped brown shell", rarity: "plain", sellPriceCents: 75, weight: 12 },
  { name: "tiny spiral shell", rarity: "plain", sellPriceCents: 75, weight: 12 },
  { name: "pink scallop shell", rarity: "pretty", sellPriceCents: 200, weight: 9 },
  { name: "orange star shell", rarity: "pretty", sellPriceCents: 200, weight: 8 },
  { name: "purple whelk shell", rarity: "pretty", sellPriceCents: 250, weight: 7 },
  { name: "piece of green sea glass, smooth as candy", rarity: "pretty", sellPriceCents: 300, weight: 6 },
  { name: "sand dollar with a flower pattern", rarity: "cool", sellPriceCents: 500, weight: 5 },
  { name: "conch shell you can hear the ocean in", rarity: "cool", sellPriceCents: 800, weight: 4 },
  { name: "pearly abalone shell, rainbow inside", rarity: "rare", sellPriceCents: 2500, weight: 2 },
  { name: "golden cowrie shell", rarity: "rare", sellPriceCents: 3200, weight: 2 },
  { name: "perfect glassy junonia shell", rarity: "very rare", sellPriceCents: 12000, weight: 1 },
];
function pickShellFind() {
  const total = SHELL_FINDS.reduce((sum, sh) => sum + sh.weight, 0);
  let roll = Math.random() * total;
  for (const sh of SHELL_FINDS) { roll -= sh.weight; if (roll <= 0) return sh; }
  return SHELL_FINDS[0]!;
}

/** What one net catches. Bigger nets catch more, and large nets can
 *  catch massive things. Nets catch a LOT — never one fish per
 *  three hours. Rare pier catches can sell for a lot. */
function catchForNet(size: "small" | "medium" | "large", soakBonus: number): SeaSpecies[] {
  const counts = { small: 2 + Math.floor(Math.random() * 3), medium: 3 + Math.floor(Math.random() * 4), large: 4 + Math.floor(Math.random() * 5) };
  const count = Math.min(14, counts[size] + soakBonus);
  const pool = SEA_SPECIES.filter((sp) => {
    if (sp.size === "massive") return size === "large";
    if (sp.size === "large") return size !== "small";
    return true;
  });
  const weighted: SeaSpecies[] = [];
  for (const sp of pool) {
    const w = sp.rarity === "common" ? 10 : sp.rarity === "uncommon" ? 5 : sp.rarity === "rare" ? 2 : 1;
    for (let i = 0; i < w; i++) weighted.push(sp);
  }
  const caught: SeaSpecies[] = [];
  for (let i = 0; i < count; i++) {
    const pick = weighted[Math.floor(Math.random() * weighted.length)];
    if (pick) caught.push(pick);
  }
  return caught;
}

/** The 40 Marina Bay beach houses (Selena, 2026-12-28 — fairness:
 *  lots of nicer houses like hers, so nobody has to feel left out):
 *  ten 1-bedroom, ten 2-bedroom, ten 3-bedroom, and ten 4-bedroom
 *  houses, bathrooms matching bedrooms. Porch/aquarium mix cycles
 *  evenly: ten with both a wraparound porch and a massive outside
 *  aquarium, ten porch only, ten aquarium only, ten neither.
 *  Owners can customize a bought house however they like — tear off
 *  the flooring, put in new flooring, repaint, add or remove the
 *  porch or aquarium, anything. Everybody still starts in a basic
 *  one-bedroom apartment; houses are bought later. */
export function houseFor(number: number) {
  const bedrooms =
    number <= 10 ? 1
    : number <= 18 || number === 22 || number === 23 ? 2
    : number >= 24 && number <= 33 ? 3
    : 4;
  const mix = (number + 1) % 4;
  const hasPorch = mix === 0 || mix === 1;
  const hasAquarium = mix === 0 || mix === 2;
  const priceCents = 2200000 + bedrooms * 250000 + (hasAquarium ? 150000 : 0) + (hasPorch ? 100000 : 0);
  return { number, bedrooms, bathrooms: bedrooms, hasAquarium, hasPorch, priceCents };
}

function houseFeaturesText(h: { hasPorch: boolean; hasAquarium: boolean }): string {
  if (h.hasPorch && h.hasAquarium) return "a wraparound porch and a massive, massive outside aquarium with a Care for all button";
  if (h.hasPorch) return "a wraparound porch, and no massive outside aquarium";
  if (h.hasAquarium) return "no wraparound porch, and a massive, massive outside aquarium with a Care for all button";
  return "no wraparound porch and no massive outside aquarium";
}

// --- Pet health: minor illness + shots (hospital pet area) -----------------
// Selena (2026-12-28): animals occasionally get a MINOR illness like
// sneezing — nothing critical, ever — and players take sick animals
// to the hospital pet area, where the veterinarian treats them and
// gives shots/vaccinations. The game tells the player when shots
// are due (at home, in the welcome, and at the hospital).
const MINOR_ILLNESSES: Record<string, string[]> = {
  cat: ["sneezing a little", "having itchy ears", "having a runny nose"],
  dog: ["sneezing a little", "having itchy ears", "having an upset tummy"],
  bunny: ["sneezing a little", "having a runny nose", "quiet and tired today"],
  bird: ["quiet and puffed up today", "sneezing a little", "sleepy in the daytime"],
  fish: ["swimming slowly today", "hiding in the plants today", "not very hungry today"],
  turtle: ["quiet and tired today", "not very hungry today", "sneezing a little"],
};
const SHOTS_EVERY_MS = 30 * 24 * 60 * 60 * 1000;

function petHealthFor(pt: {
  id: number; kind: string; name: string;
  illness: string | null; lastTreatedAt: Date | null;
  nextShotsAt: Date | null; createdAt: Date;
}): { illness: string | null; shotsDue: boolean; healthText: string } {
  const now = Date.now();
  const dayIndex = Math.floor(now / 86400000);
  const treatedToday = pt.lastTreatedAt !== null
    && Math.floor(pt.lastTreatedAt.getTime() / 86400000) === dayIndex;
  // Occasionally — about one day in seven for a given pet — a minor
  // illness shows up. Treating it at the hospital pet area clears
  // it for the day; left alone it also passes by tomorrow. Nothing
  // critical, ever.
  let illness = pt.illness;
  if (!illness && !treatedToday && (pt.id * 31 + dayIndex) % 7 === 0) {
    const options = MINOR_ILLNESSES[pt.kind] ?? MINOR_ILLNESSES.cat!;
    illness = options[(pt.id + dayIndex) % options.length] ?? "sneezing a little";
  }
  if (treatedToday) illness = null;
  // Shots schedule: pets adopted before shots existed are due two
  // weeks after adoption, so the game tells their player right away
  // if that day has already come.
  const dueAt = pt.nextShotsAt?.getTime() ?? pt.createdAt.getTime() + 14 * 24 * 60 * 60 * 1000;
  const shotsDue = now >= dueAt;
  const daysUntil = Math.ceil((dueAt - now) / 86400000);
  const shotsText = shotsDue
    ? `${pt.name}'s shots are due now — take ${pt.name} to the hospital pet area for vaccinations.`
    : `${pt.name}'s next shots are due in ${daysUntil} day${daysUntil === 1 ? "" : "s"} — the game will tell you when the day comes.`;
  const healthText = illness
    ? `${pt.name} is ${illness} — a minor illness, nothing critical. Take ${pt.name} to the hospital pet area and the veterinarian will treat it. ${shotsText}`
    : `${pt.name} is feeling fine today. ${shotsText}`;
  return { illness, shotsDue, healthText };
}

/** Starter cookware for EVERY home (Selena, 2026-12-28): nobody
 *  starts cooking from scratch. Two pots, two pans, stirring and
 *  mixing spoons, whisks, a strainer, baking dishes and the basics,
 *  granted once per player and kept in the kitchen cabinets. Buying
 *  more cookware at the shops still works as always. */
const STARTER_COOKWARE = [
  "large cooking pot with a lid", "small saucepan pot with a lid",
  "large frying pan", "small skillet pan",
  "wooden stirring spoon", "big mixing spoon", "wire whisk", "small whisk",
  "mesh strainer", "colander for draining pasta",
  "glass baking dish", "cookie sheet pan", "muffin tin",
  "big mixing bowl", "spatula for flipping", "ladle for soup",
  "measuring cups set", "measuring spoons set", "cutting board", "kitchen knife",
  "oven mitts", "rolling pin",
] as const;
async function ensureStarterCookware(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [p] = await db.select().from(schema.player).limit(1);
  if (!p || p.starterCookwareGranted === 1) return;
  const statements: BatchItem<"sqlite">[] = STARTER_COOKWARE.map((name) =>
    db.insert(schema.wardrobeItems).values({
      name, type: "starter cookware", category: "supply", color: "",
      priceCents: 0, equipped: 0, homePlace: "cabinets",
    }),
  );
  statements.push(db.update(schema.player).set({ starterCookwareGranted: 1 }).where(eq(schema.player.id, p.id)));
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

function parseRoomCustomizations(raw: string): Record<string, { name: string; kind: string; wallColor?: string; flooring?: string; size?: string }> {
  try {
    const parsed = JSON.parse(raw) as Record<string, { name?: unknown; kind?: unknown; wallColor?: unknown; flooring?: unknown; size?: unknown }>;
    const out: Record<string, { name: string; kind: string; wallColor?: string; flooring?: string; size?: string }> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === "object") out[k] = { name: String(v.name ?? ""), kind: String(v.kind ?? "bedroom"), ...(v.wallColor ? { wallColor: String(v.wallColor) } : {}), ...(v.flooring ? { flooring: String(v.flooring) } : {}), ...(v.size ? { size: String(v.size) } : {}) };
    }
    return out;
  } catch { return {}; }
}

async function loadState(ctx: Ctx): Promise<StateResponse> {
  const db = ctx.db<typeof schema>();
  await ensureSeaStarter(ctx);
  await ensureStarterCookware(ctx);
  let [p] = await db.select().from(schema.player).limit(1);
  // $100 inconvenience gift (Selena, 2026-12-29): everyone gets $100
  // for the database lockout the night before, paid exactly once.
  const notices: string[] = [];
  if (p && p.inconvenienceGrantDone !== 1) {
    await db
      .update(schema.player)
      .set({ moneyCents: p.moneyCents + 10000, inconvenienceGrantDone: 1 })
      .where(eq(schema.player.id, p.id));
    p = { ...p, moneyCents: p.moneyCents + 10000, inconvenienceGrantDone: 1 };
    notices.push(
      "Phoenix, the Creator, gave everyone $100 for the inconvenience when the game storage locked last night. Your $100 just landed — sorry for the trouble, and thank you for playing Marina Coast.",
    );
  }
  const seaRows = await db.select().from(schema.seaCreatures).orderBy(asc(schema.seaCreatures.id));
  const shellRows = await db.select().from(schema.shells).orderBy(asc(schema.shells.id));
  const netRows = await db.select().from(schema.nets).orderBy(asc(schema.nets.id));
  const journalRows = await db.select().from(schema.breedingJournal).orderBy(asc(schema.breedingJournal.id));
  const wardrobe = await db
    .select()
    .from(schema.wardrobeItems)
    .orderBy(asc(schema.wardrobeItems.id));
  // Groceries left out get put away automatically (Selena,
  // 2026-12-30): anything edible still sitting in the kitchen or
  // with no place goes to pantry/fridge/freezer where it belongs.
  // Counter and mailbox items are left alone — those are in use.
  const leftover = wardrobe.filter((w) => w.category === "food" && (w.homePlace === "kitchen" || w.homePlace === ""));
  if (leftover.length > 0) {
    const grouped = new Map<string, number>();
    for (const w of leftover) {
      const dest = autoHomePlaceFor({ name: w.name, type: w.type, category: w.category, section: "" }) ?? "pantry";
      await db.update(schema.wardrobeItems).set({ homePlace: dest }).where(eq(schema.wardrobeItems.id, w.id));
      w.homePlace = dest;
      grouped.set(`${w.name.toLowerCase()}|${dest}`, (grouped.get(`${w.name.toLowerCase()}|${dest}`) ?? 0) + 1);
    }
    notices.push(`Groceries that were out have been put away automatically for you: ${[...grouped.entries()].map(([k, c]) => { const [name, dest] = k.split("|"); return `${c} × ${name} ${AUTO_PLACE_LABEL[dest!]}`; }).join("; ")}. Open the pantry, fridge, or freezer in your kitchen and tap Take out on anything to put it on the counter.`);
  }
  const cart = await db.select().from(schema.cartItems).orderBy(asc(schema.cartItems.id));
  const kidsRaw = await db.select().from(schema.children).orderBy(asc(schema.children.id));
  const kids: typeof kidsRaw = [];
  for (const c of kidsRaw) {
    const aged = agedAgeOf(c);
    if (aged.changed) {
      await db.update(schema.children).set({ age: aged.age, kidState: JSON.stringify(aged.st) }).where(eq(schema.children.id, c.id));
      if (aged.age > c.age) notices.push(`Birthday! ${c.name} is ${aged.age} now — children grow one year older every real week, and what ${c.name} asks and talks about grows with them.`);
      kids.push({ ...c, age: aged.age, kidState: JSON.stringify(aged.st) });
    } else kids.push(c);
  }
  // Basic two-chair dining table in every home, once (Selena 2026-12-31):
  // granted a single time; if the player garages or sells it, it stays gone.
  if (p && !(await db.select().from(schema.completedQuests)).some((q) => q.questId === "starter-table-granted")) {
    await db.insert(schema.completedQuests).values({ questId: "starter-table-granted" });
    if (!wardrobe.some((w) => w.name.toLowerCase().includes("two-chair dining table"))) {
      const [tbl] = await db.insert(schema.wardrobeItems).values({ name: "basic two-chair dining table with two chairs", type: "dining-table", category: "furniture", color: "warm pale wood", priceCents: 12000, equipped: 0, homePlace: "kitchen", placement: "kitchen, by the table spot" }).returning();
      if (tbl) wardrobe.push(tbl);
      notices.push("Every home has a basic two-chair dining table now, in your kitchen. Walk to table and eat there — or put it in your garage, or sell it if you buy a fancier one.");
    }
  }
  const childRequestRows = await db.select().from(schema.childRequests).orderBy(asc(schema.childRequests.id));
  const petRows = await db.select().from(schema.pets).orderBy(asc(schema.pets.id));
  const questRows = await db.select().from(schema.completedQuests);
  const ownedHouseRows = await db.select().from(schema.ownedHouses).orderBy(asc(schema.ownedHouses.houseNumber));
  const factRows = await db.select().from(schema.learnedFacts).orderBy(asc(schema.learnedFacts.createdAt));
  const recipeRows = await db.select().from(schema.discoveredRecipes).orderBy(asc(schema.discoveredRecipes.id));
  // A laundry basket is something you BUY (grocery or furniture store);
  // it lives in the wardrobe like everything else you own.
  const basketRow = wardrobe.find((w) => w.name.toLowerCase().includes("laundry basket"));
  const outfit = p ? outfitFromEquipped(p, wardrobe) : null;
  return {
    notices,
    player: p
      ? {
          name: p.name,
          bodyType: p.bodyType,
          season: p.season,
          moneyCents: p.moneyCents,
          hunger: p.hunger,
          energy: p.energy,
          hygiene: p.hygiene,
          temperatureF: p.temperatureF,
          wornTop: outfit?.wornTop ?? p.wornTop,
          wornBottom: outfit?.wornBottom ?? p.wornBottom,
          wornDress: outfit?.wornDress ?? p.wornDress,
          wornShoes: outfit?.wornShoes ?? p.wornShoes,
          shoeSound: p.shoeSound,
          apartmentTier: p.apartmentTier,
          apartmentBedrooms: p.apartmentBedrooms,
          apartmentBathrooms: p.apartmentBathrooms,
          apartmentFloor: p.apartmentFloor,
          apartmentSqft: p.apartmentSqft,
          rentCents: p.rentCents,
          firstMonthFree: p.firstMonthFree === 1,
          petFriendly: p.petFriendly === 1,
          hasAquarium: p.hasAquarium === 1,
          isCreator: p.isCreator === 1,
          apartmentDescription: p.homeKind === "house" && p.houseNumber
            ? `Your Marina Bay beach house, House ${p.houseNumber}. ${p.houseBedrooms} bedroom${p.houseBedrooms === 1 ? "" : "s"} and ${p.houseBedrooms} bathroom${p.houseBedrooms === 1 ? "" : "s"}, a big kitchen with fridge, microwave, stove, oven, pantry, and kitchen cabinets full of starter cookware, walk-in closets, a washer and dryer, and your own garage, near the beach so you can hear the waves all the time. It has ${houseFeaturesText({ hasPorch: p.houseHasPorch === 1, hasAquarium: p.houseHasAquarium === 1 })}. Walls are ${p.houseWallColor}, floors are ${p.houseFlooring} — customize it however you like: tear off the flooring, put in new flooring, repaint, add or remove the porch or aquarium, anything. It is your home. Your home is laid out in order so it never feels cluttered: living room, bedroom, the talking mirror between the bedroom and the linen closet, bathroom, aquarium right next to the bathroom, patio door between the aquarium and the kitchen, then the kitchen. Your starter apartment at Harbor Complex — apartment complex is still yours to visit.`
            : apartmentDescriptionFor(p),
          currentJob: p.currentJob,
          currentJobLabel: jobById(p.currentJob)?.label ?? null,
          floorDirtiness: p.floorDirtiness,
          dirtyClothes: p.dirtyClothes,
          petDepositPaid: p.petDepositPaid === 1,
          roommateName: p.roommateName,
          laundryBasket: basketRow ? basketRow.name.toLowerCase() : null,
          mealsCooked: p.mealsCooked,
          parkVisits: p.parkVisits,
          lookDescription: p.lookDescription,
          lookRepickDone: p.lookRepickDone === 1,
          wornAccessories: outfit?.wornAccessories ?? p.wornAccessories,
          beachSteps: p.beachSteps,
          homeKind: p.homeKind,
          houseNumber: p.houseNumber,
          houseBedrooms: p.houseBedrooms,
          houseHasAquarium: p.houseHasAquarium === 1,
          houseHasPorch: p.houseHasPorch === 1,
          hasId: p.hasId === 1,
          hasDriversLicense: p.hasDriversLicense === 1,
          hasDebitCard: p.hasDebitCard === 1,
          hasCreditCard: p.hasCreditCard === 1,
          debitBalanceCents: p.debitBalanceCents,
          creditLimitCents: p.creditLimitCents,
          loanBalanceCents: p.loanBalanceCents,
          houseWallColor: p.houseWallColor,
          houseFlooring: p.houseFlooring,
          houseCountertop: p.houseCountertop,
          roomCustomizations: parseRoomCustomizations(p.roomCustomizations),
          tankCapacity: tankCapacity(p),
          knowledge: {
            history: p.knowHistory,
            cooking: p.knowCooking,
            science: p.knowScience,
            music: p.knowMusic,
            gardening: p.knowGardening,
          },
        }
      : null,
    learnedFacts: factRows.map((f) => ({ id: f.id, topic: f.topic, text: f.text })),
    discoveredRecipes: recipeRows.map((r) => ({ id: r.id, name: r.name, ingredients: r.ingredients })),
    children: kids.map((c) => ({
      id: c.id, name: c.name, age: c.age,
      lookDescription: c.lookDescription, ethnicity: c.ethnicity, sourceId: c.sourceId,
      allowanceCents: c.allowanceCents, allowanceBalanceCents: c.allowanceBalanceCents,
      whereabouts: c.whereabouts, withWhom: c.withWhom, personality: kidPersonalityOf(c), likes: kidLikesOf(kidPersonalityOf(c)), kid: kidStateOf(c.kidState),
    })),
    childRequests: childRequestRows
      .filter((r) => r.status === "pending")
      .map((r) => ({
        id: r.id, childId: r.childId,
        childName: kids.find((c) => c.id === r.childId)?.name ?? "Your child",
        itemName: r.itemName, priceCents: r.priceCents, status: r.status, kind: r.kind, detail: r.detail, placeKey: r.placeKey,
      })),
    smallQuests: (() => {
      if (!p) return [];
      const dayIndex = Math.floor(Date.now() / 86400000);
      const firstMealClaimed = questRows.some((q) => q.questId === "small-quest:first-cooked-meal");
      const facts = {
        mealsCooked: p.mealsCooked, parkVisits: p.parkVisits, beachSteps: p.beachSteps,
        knowledgeTotal: p.knowHistory + p.knowCooking + p.knowScience + p.knowMusic + p.knowGardening,
        keptShells: shellRows.filter((sh) => sh.status === "kept" || sh.status === "crafted").length,
        wardrobeCount: wardrobe.length,
        hasDebitCard: p.hasDebitCard === 1, hasJob: p.currentJob !== null,
        petCount: petRows.length, childCount: kids.length,
        tankCount: seaRows.filter((r) => r.location === "tank").length,
        floorDirtiness: p.floorDirtiness,
      };
      return smallQuestsForDay(dayIndex, firstMealClaimed).map((quest) => {
        const claimed = questRows.some((q) => q.questId === smallQuestClaimId(dayIndex, quest.id));
        const ready = !claimed && smallQuestReady(quest.id, facts);
        return { id: quest.id, title: quest.title, description: quest.description, rewardCents: quest.rewardCents, ready, claimed, place: quest.place, goLabel: quest.goLabel };
      });
    })(),
    pets: petRows.map((pt) => {
      const health = petHealthFor(pt);
      return { id: pt.id, kind: pt.kind, name: pt.name, illness: health.illness, shotsDue: health.shotsDue, healthText: health.healthText };
    }),
    completedQuestIds: questRows.map((q) => q.questId),
    ownedHouses: ownedHouseRows.map((h) => ({
      houseNumber: h.houseNumber, bedrooms: h.bedrooms, hasAquarium: h.hasAquarium === 1, hasPorch: h.hasPorch === 1,
      priceCents: h.priceCents, loanCents: h.loanCents,
    })),
    wardrobe: wardrobe.map((w) => ({
      id: w.id, name: w.name, type: w.type, category: w.category,
      color: w.color, priceCents: w.priceCents, equipped: w.equipped === 1, placement: w.placement, homePlace: w.homePlace,
    })),
    seaCreatures: seaRows
      .filter((r) => r.location !== "sold" && r.location !== "cooked")
      .map((r) => ({
        id: r.id, species: r.species, label: r.label, rarity: r.rarity,
        size: r.size, location: r.location, source: r.source,
        sellPriceCents: r.sellPriceCents,
        canTank: r.canTank === 1, canCook: r.canCook === 1, breedable: r.breedable === 1,
      })),
    shells: shellRows
      .filter((r) => r.status !== "sold")
      .map((r) => ({
        id: r.id, name: r.name, rarity: r.rarity, status: r.status,
        sellPriceCents: r.sellPriceCents, craftedInto: r.craftedInto,
      })),
    nets: netRows.map((r) => ({ id: r.id, size: r.size, location: r.location, equipped: r.equipped === 1 })),
    breedingJournal: journalRows.map((r) => ({
      id: r.id, species: r.species, label: r.label, babies: r.babies, note: r.note,
    })),
    seaShopStock: SEA_SPECIES.map((sp) => ({
      id: sp.id, label: sp.label, rarity: sp.rarity, size: sp.size,
      priceCents: sp.priceCents, sellPriceCents: sp.sellPriceCents,
      canTank: sp.canTank, canCook: sp.canCook, breedable: sp.breedable, detail: sp.detail,
    })),
    cart: cart.map((c) => ({
      id: c.id, name: c.name, type: c.type, category: c.category,
      color: c.color, priceCents: c.priceCents, section: c.section, status: c.status, placement: c.placement,
    })),
  };
}

async function requirePlayer(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [p] = await db.select().from(schema.player).limit(1);
  if (!p) throw new Error("Create your character first.");
  return p;
}

const clampNeed = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** The picked recording that matches a food, wherever it is cooked or
 *  eaten: chips crunch, round vs flake cereal, popcorn, soda fizz,
 *  orange juice pour, eggs frying, grilled cheese, soup, pasta water,
 *  bacon and sausage, peeling, squeezing fruit, can opener, kettle. */
function soundForFood(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("chip") && !n.includes("chocolate chip")) return "chips-crunch";
  if (n.includes("oat rings") || n.includes("pebble cereal")) return "cereal-round";
  if (n.includes("cereal") || n.includes("raisin bran") || n.includes("corn flakes") || n.includes("frosted flakes")) return "cereal-flake";
  if (n.includes("popcorn")) return "popcorn";
  if (n.includes("cola") || n.includes("root beer") || n.includes("ginger ale") || n.includes("sparkling")) return "soda-fizz";
  if (n.includes("orange juice")) return "juice-pour";
  if (n.includes("grilled cheese")) return "grilled-cheese";
  if (n.includes("egg")) return "egg-fry";
  if (n.includes("bacon") || n.includes("ham")) return "bacon-fry";
  if (n.includes("sausage")) return "grill-sausage";
  if (n.includes("soup")) return "soup-boil";
  if (n.includes("pasta") || n.includes("spaghetti") || n.includes("macaroni") || n.includes("noodle") || n.includes("penne")) return "pasta-boil";
  if (n.includes("refried beans") || n.includes("hash brown")) return "egg-fry";
  if (n.includes("potato") || n.includes("apple")) return "peeling";
  if (n.includes("lemon") || n.includes("lime") || n.includes("orange")) return "squeeze-fruit";
  if (n.includes("can") || n.includes("canned")) return "can-opener";
  // Kettle whistle ONLY for tea water (Selena does not like it for
  // pouring coffee or handing over creamer). Coffee is the espresso
  // recording; hot chocolate is a milk pour.
  if (n.includes("coffee") || n.includes("espresso") || n.includes("latte") || n.includes("cappuccino") || n.includes("mocha")) return "espresso";
  if (n.includes("hot chocolate")) return "milk-pour";
  if (n.includes("tea")) return "kettle";
  if (n.includes("bread") || n.includes("bagel") || n.includes("muffin")) return "toaster";
  if (n.includes("milk") || n.includes("juice")) return "milk-pour";
  if (n.includes("flour")) return "flour-scoop";
  return "sizzle";
}

type StarterItem = {
  name: string; type: string;
  category: "top" | "bottom" | "dress" | "shoes" | "outerwear" | "accessory";
  color: string;
};

/** Put the chosen starter outfit (shirt/jeans or dress or suit,
 *  shoes, bow or brooch — never hair pins) into the clothing closet
 *  and wear it right away. Used for brand-new characters and for an
 *  existing save completing the username/look prompt; existing
 *  wardrobe items are always kept. */
async function applyStarterOutfit(ctx: Ctx, starter: StarterItem[]) {
  if (starter.length === 0) return;
  const db = ctx.db<typeof schema>();
  // The starter outfit replaces whatever was equipped before, so the
  // equipped list and the worn outfit are exactly the same clothes.
  const oldRows = await db.select().from(schema.wardrobeItems);
  for (const row of oldRows) {
    if (row.equipped === 1 && ["top", "bottom", "dress", "shoes", "outerwear", "accessory"].includes(row.category)) {
      await db.update(schema.wardrobeItems).set({ equipped: 0 }).where(eq(schema.wardrobeItems.id, row.id));
    }
  }
  const worn: Partial<typeof schema.player.$inferInsert> = {};
  const accessories: string[] = [];
  for (const item of starter) {
    await db.insert(schema.wardrobeItems).values({
      name: item.name, type: item.type, category: item.category,
      color: item.color, priceCents: 0, equipped: 1,
    });
    const label = `${item.color} ${item.name.toLowerCase()}`;
    if (item.category === "dress") { worn.wornDress = label; worn.wornTop = null; worn.wornBottom = null; }
    else if (item.category === "top" || item.category === "outerwear") { worn.wornTop = label; worn.wornDress = null; }
    else if (item.category === "bottom") { worn.wornBottom = label; worn.wornDress = null; }
    else if (item.category === "shoes") {
      worn.wornShoes = label;
      worn.shoeSound = item.type.includes("heel") ? "heels" : item.type.includes("sandal") ? "sandals" : "sneakers";
    } else if (item.category === "accessory") accessories.push(label);
  }
  worn.wornAccessories = accessories.join(", ");
  if (Object.keys(worn).length > 0) {
    await db.update(schema.player).set(worn).where(eq(schema.player.id, 1));
  }
}


// --- Wearing = equipped, one outfit (mirror fix, Selena 2026-12-28) ---
// The tester equipped a different outfit in the closet and VoiceOver
// read that equipped outfit correctly, but the talking mirror judged
// the older worn outfit and said the wrong thing — "Equip it" only
// flipped the equipped flag and never updated what she was wearing.
// Now there is ONE outfit: equipping clothing puts it on, wearing
// clothing equips it, unequipping clothing takes it off, and the
// mirror, the closet list, and the "You're wearing" line all read
// the exact same outfit.
const CLOTHING_CATEGORIES = ["top", "bottom", "dress", "shoes", "outerwear", "accessory"];
type WardrobeRow = typeof schema.wardrobeItems.$inferSelect;
type PlayerRow = typeof schema.player.$inferSelect;

const clothingLabel = (item: WardrobeRow) =>
  item.color ? `${item.color} ${item.name.toLowerCase()}` : item.name.toLowerCase();

function slotsConflict(a: string, b: string): boolean {
  if (a === "accessory" || b === "accessory") return false;
  if (a === "shoes" || b === "shoes") return a === b;
  if (a === "dress" || b === "dress") return true;
  const topLike = (c: string) => c === "top" || c === "outerwear";
  return topLike(a) === topLike(b);
}

/** The worn-outfit update for putting one clothing item on. */
function wornUpdatesFor(p: PlayerRow, item: WardrobeRow) {
  const label = clothingLabel(item);
  const updates: Partial<typeof schema.player.$inferInsert> = {};
  let shoeSound = p.shoeSound;
  if (item.category === "dress") {
    updates.wornDress = label; updates.wornTop = null; updates.wornBottom = null;
  } else if (item.category === "top" || item.category === "outerwear") {
    updates.wornTop = label; updates.wornDress = null;
  } else if (item.category === "bottom") {
    updates.wornBottom = label; updates.wornDress = null;
  } else if (item.category === "accessory") {
    const current = p.wornAccessories ? p.wornAccessories.split(", ").filter(Boolean) : [];
    if (!current.includes(label)) current.push(label);
    updates.wornAccessories = current.join(", ");
  } else if (item.category === "shoes") {
    updates.wornShoes = label;
    if (item.type.includes("sandal") || item.type.includes("flip-flop")) shoeSound = "sandals";
    else if (item.type.includes("heel")) shoeSound = "heels";
    else shoeSound = "sneakers";
    updates.shoeSound = shoeSound;
  }
  return { label, updates, shoeSound };
}

/** The worn-outfit update for taking one clothing item off. */
function unwornUpdatesFor(p: PlayerRow, item: WardrobeRow) {
  const label = clothingLabel(item);
  const updates: Partial<typeof schema.player.$inferInsert> = {};
  let shoeSound = p.shoeSound;
  if (item.category === "dress" && p.wornDress === label) updates.wornDress = null;
  else if ((item.category === "top" || item.category === "outerwear") && p.wornTop === label) updates.wornTop = null;
  else if (item.category === "bottom" && p.wornBottom === label) updates.wornBottom = null;
  else if (item.category === "accessory") {
    updates.wornAccessories = (p.wornAccessories ? p.wornAccessories.split(", ").filter(Boolean) : [])
      .filter((a) => a !== label).join(", ");
  } else if (item.category === "shoes" && p.wornShoes === label) {
    updates.wornShoes = "bare feet";
    shoeSound = "sneakers";
    updates.shoeSound = shoeSound;
  }
  return { label, updates, shoeSound };
}

/** Equip one clothing item and unequip whatever it replaces, so the
 *  equipped list always matches the outfit actually being worn. */
async function equipClothingRow(ctx: Ctx, item: WardrobeRow) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.wardrobeItems);
  for (const row of rows) {
    if (row.id === item.id) {
      if (row.equipped !== 1) await db.update(schema.wardrobeItems).set({ equipped: 1 }).where(eq(schema.wardrobeItems.id, row.id));
    } else if (row.equipped === 1 && CLOTHING_CATEGORIES.includes(row.category) && slotsConflict(item.category, row.category)) {
      await db.update(schema.wardrobeItems).set({ equipped: 0 }).where(eq(schema.wardrobeItems.id, row.id));
    }
  }
}

/** The exact equipped outfit, derived from the equipped clothing
 *  rows themselves — the same rows VoiceOver reads as "equipped" in
 *  the closet. The talking mirror judges ONLY this, so it can never
 *  mention a piece that is not actually equipped (the pink-skirt
 *  glitch: stale worn labels naming clothes no longer worn). When
 *  nothing is equipped (an old save from before equipping existed),
 *  the saved worn labels are used so nobody loses their outfit. */
function outfitFromEquipped(p: PlayerRow, rows: WardrobeRow[]) {
  const equipped = rows.filter((r) => r.equipped === 1 && CLOTHING_CATEGORIES.includes(r.category));
  if (equipped.length === 0) {
    return {
      wornTop: p.wornTop, wornBottom: p.wornBottom, wornDress: p.wornDress,
      wornShoes: p.wornShoes, wornAccessories: p.wornAccessories,
    };
  }
  const lastOf = (cats: string[]) =>
    equipped.filter((r) => cats.includes(r.category)).sort((a, b) => b.id - a.id)[0];
  const dress = lastOf(["dress"]);
  const top = lastOf(["top", "outerwear"]);
  const bottom = lastOf(["bottom"]);
  const shoes = lastOf(["shoes"]);
  const accessories = equipped.filter((r) => r.category === "accessory").sort((a, b) => a.id - b.id);
  const dressWins = dress !== undefined && dress.id > Math.max(top?.id ?? 0, bottom?.id ?? 0);
  return {
    wornTop: !dressWins && top ? clothingLabel(top) : null,
    wornBottom: !dressWins && bottom ? clothingLabel(bottom) : null,
    wornDress: dressWins && dress ? clothingLabel(dress) : null,
    wornShoes: shoes ? clothingLabel(shoes) : "bare feet",
    wornAccessories: accessories.map(clothingLabel).join(", "),
  };
}

async function currentOutfit(ctx: Ctx, p: PlayerRow) {
  const rows = await ctx.db<typeof schema>().select().from(schema.wardrobeItems);
  return outfitFromEquipped(p, rows);
}

export const Actions = {
  getState: defineAction({
    description: "Returns the Marina Coast game state: the player, their wardrobe, and their shopping cart.",
    request: z.object({}),
    response: stateResponse,
    handler: (ctx) => loadState(ctx),
  }),

  createCharacter: defineAction({
    description: "Creates a new player's character (username, look, starter outfit with bow or brooch): every player starts in a basic one-bedroom apartment and the starter quest gives $50 as soon as they start; beach houses are bought later. There is no creator claim — the creator account is already registered and locked. If a saved player already exists but never got the username/look prompt, this instead saves their chosen username, look, and starter outfit onto the existing save — progress, money, items, job, and home are all kept, never erased.",
    request: z.object({
      name: z.string().trim().min(1).max(40),
      bodyType: z.enum(["slim", "average", "curvy", "plus-size", "muscular"]),
      season: z.enum(SEASONS),
      lookDescription: z.string().trim().max(200).optional(),
      starterItems: z.array(z.object({
        name: z.string().trim().min(1).max(120),
        type: z.string().trim().min(1).max(60),
        category: z.enum(["top", "bottom", "dress", "shoes", "outerwear", "accessory"]),
        color: z.string().trim().min(1).max(80),
      })).max(8).optional(),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      if (isInappropriateUsername(args.name)) {
        throw new Error(INAPPROPRIATE_USERNAME_MESSAGE);
      }
      const db = ctx.db<typeof schema>();
      // An existing save is NEVER erased here. A player who never got
      // the username/look prompt (their save has no look chosen) is
      // taken through it on next entry and their choices are saved
      // onto the same save: progress, money, items, job, pets, and
      // home all stay exactly
      // as they were. A save that already has a username and a look
      // is left completely alone.
      const [existing] = await db.select().from(schema.player).limit(1);
      if (existing) {
        const needsSetup = !existing.name.trim() || !existing.lookDescription.trim();
        if (!needsSetup) {
          throw new Error("Your character is already set up — your username and look are saved, and nothing was changed.");
        }
        const questRows = await db.select().from(schema.completedQuests);
        const starterDone = questRows.some((q) => q.questId === "starter-welcome");
        await db.update(schema.player).set({
          name: args.name,
          bodyType: args.bodyType,
          season: args.season,
          lookDescription: args.lookDescription ?? existing.lookDescription,
          lookRepickDone: 1,
          // The $50 starter quest, paid once when the character is
          // picked — only if it was never paid before.
          moneyCents: starterDone ? existing.moneyCents : existing.moneyCents + 5000,
        }).where(eq(schema.player.id, existing.id));
        if (!starterDone) {
          await db.insert(schema.completedQuests).values({ questId: "starter-welcome" }).onConflictDoNothing();
        }
        await applyStarterOutfit(ctx, args.starterItems ?? []);
        ctx.invalidateQueries();
        return loadState(ctx);
      }
      // Creator claim is LOCKED (Selena, 2026-12-28): the creator
      // account is already registered, and there is no checkbox, no
      // claim button, and no action that can make a new player the
      // creator or hand them a house. Everybody — every regular
      // player — starts in a BASIC one-bedroom apartment, and
      // beach houses are bought later like everyone else.
      const tier: "basic" | "luxury" = "basic";
      const bedrooms = 1;
      const bathrooms = 1;
      const floor = 1 + Math.floor(Math.random() * 2);
      const sqft = 820 + Math.floor(Math.random() * 70);
      const rentCents = 80000;
      const petFriendly = Math.random() < 0.45 ? 1 : 0;
      const hasAquarium = 0;
      await db.insert(schema.player).values({
        id: 1,
        name: args.name,
        bodyType: args.bodyType,
        season: args.season,
        // $3000 starting money + $50 starter quest reward.
        moneyCents: 305000,
        apartmentTier: tier,
        apartmentBedrooms: bedrooms,
        apartmentBathrooms: bathrooms,
        apartmentFloor: floor,
        apartmentSqft: sqft,
        rentCents,
        firstMonthFree: 1,
        petFriendly,
        hasAquarium,
        isCreator: 0,
        lookDescription: args.lookDescription ?? "",
        lookRepickDone: 1,
        homeKind: "apartment",
        houseNumber: null,
        houseBedrooms: 0,
        houseHasAquarium: 0,
        houseHasPorch: 0,
      });
      await db.insert(schema.completedQuests).values({ questId: "starter-welcome" }).onConflictDoNothing();
      // Starter clothing and accessories chosen at character creation
      // go into the clothing closet, and the outfit is worn right away.
      await applyStarterOutfit(ctx, args.starterItems ?? []);
      ctx.invalidateQueries();
      return loadState(ctx);
    },
  }),

  repickLook: defineAction({
    description: "One-time look re-pick (Selena, 2026-12-29): every existing player chooses how their character looks again — hairstyle/look, body type, and bow or brooch or none — then continues. Username, progress, money, items, job, pets, and home are never touched. Choosing none takes bows and brooches off.",
    request: z.object({
      bodyType: z.enum(["slim", "average", "curvy", "plus-size", "muscular"]),
      lookDescription: z.string().trim().min(1).max(200),
      // "none" = no bow, no brooch, no pin. Otherwise the chosen
      // accessory label, worn right away.
      accessory: z.string().trim().max(120),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const accessory = args.accessory.trim();
      const none = accessory === "" || accessory.toLowerCase() === "none";
      // Accessory equip state matches what is worn: none takes every
      // bow/brooch off; a chosen one is equipped (added to the closet
      // free if it is new) and the others come off.
      const rows = await db.select().from(schema.wardrobeItems);
      for (const row of rows) {
        if (row.category === "accessory" && row.equipped === 1) {
          await db.update(schema.wardrobeItems).set({ equipped: 0 }).where(eq(schema.wardrobeItems.id, row.id));
        }
      }
      if (!none) {
        const splitAt = accessory.indexOf(" ");
        const color = splitAt > 0 ? accessory.slice(0, splitAt) : accessory;
        const name = splitAt > 0 ? accessory.slice(splitAt + 1) : accessory;
        const existingItem = rows.find(
          (r) => r.category === "accessory" && `${r.color} ${r.name.toLowerCase()}` === accessory.toLowerCase(),
        );
        if (existingItem) {
          await db.update(schema.wardrobeItems).set({ equipped: 1 }).where(eq(schema.wardrobeItems.id, existingItem.id));
        } else {
          await db.insert(schema.wardrobeItems).values({
            name, type: accessory.includes("brooch") ? "brooch" : "hair bow",
            category: "accessory", color, priceCents: 0, equipped: 1,
          });
        }
      }
      await db.update(schema.player).set({
        bodyType: args.bodyType,
        lookDescription: args.lookDescription,
        wornAccessories: none ? "" : accessory,
        lookRepickDone: 1,
      }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return loadState(ctx);
    },
  }),

  setSeason: defineAction({
    description: "Changes the season in Marina Coast; the clothing store restocks for the new season.",
    request: z.object({ season: z.enum(SEASONS) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.player).set({ season: args.season }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      const lines: Record<Season, string> = {
        winter: "Winter settles over Marina Coast. Snow crunches under your shoes and the air smells like pine and wood smoke.",
        spring: "Spring arrives in Marina Coast. Rain taps the windows, birds are singing, and the air feels fresh and green.",
        summer: "Summer warms Marina Coast. The sun is hot on your shoulders and you can hear kids laughing at the pool.",
        fall: "Fall comes to Marina Coast. Leaves crunch underfoot and the air smells like cinnamon and cool rain.",
      };
      return { narration: lines[args.season] };
    },
  }),

  doActivity: defineAction({
    description: "Does an at-home activity (eat, sleep, shower with waterfall or detachable double heads, toilet, balcony, clock, doorbell, knocking, front door key, deep tub, hot tub, pool, sauna, gym, elevator, thermostat) and updates the player's needs.",
    request: z.object({
      activity: z.enum(["eat", "sleep", "shower", "showerheads", "toilet", "balcony", "clock", "doorbell", "knock", "keydoor", "hottub", "tub", "pool", "sauna", "gym", "elevator", "thermostat"]),
      temperatureF: z.number().int().min(55).max(90).optional(),
    }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const updates: Partial<typeof schema.player.$inferInsert> = {};
      let narration = "";
      let sound = "none";
      switch (args.activity) {
        case "eat":
          updates.hunger = clampNeed(p.hunger + 40);
          updates.energy = clampNeed(p.energy - 2);
          narration = "You make yourself a warm meal in your kitchen and eat at the table. The plate clinks softly as you set it in the sink. You feel comfortably full.";
          sound = "eat";
          break;
        case "sleep":
          updates.energy = 100;
          updates.hunger = clampNeed(p.hunger - 15);
          updates.hygiene = clampNeed(p.hygiene - 5);
          narration = "You climb into bed, pull the soft blankets up, and sleep deeply. You wake up rested and ready for the day.";
          sound = "sleep";
          break;
        case "shower":
          updates.hygiene = 100;
          updates.energy = clampNeed(p.energy + 5);
          // The outfit you took off goes in the laundry basket.
          updates.dirtyClothes = p.dirtyClothes + 1;
          narration = "You step into the shower and turn on the waterfall shower. Warm water pours down over you like gentle rain, steam fills the bathroom, and you come out clean and fresh. The clothes you took off go into the laundry basket.";
          sound = "shower";
          break;
        case "showerheads":
          updates.hygiene = 100;
          updates.energy = clampNeed(p.energy + 5);
          updates.dirtyClothes = p.dirtyClothes + 1;
          narration = p.apartmentTier === "luxury"
            ? "You take the detachable double shower heads down from their mounts in your walk-in shower — one in each hand, warm water from both sides at once, every angle covered. You clip them back, steamed and sparkling clean. The clothes you took off go into the laundry basket."
            : "You adjust the detachable shower head and rinse off from every angle, warm water pattering like rain. You come out clean and fresh. The clothes you took off go into the laundry basket.";
          sound = "shower";
          break;
        case "toilet":
          narration = "You use the bathroom and flush the toilet. Water rushes, swirls, and then you hear the tank quietly filling back up until it stops.";
          sound = "toilet";
          break;
        case "balcony":
          updates.energy = clampNeed(p.energy + 3);
          narration = "You slide the glass balcony door open and step outside. The town is quiet below you, and the breeze feels wonderful. You slide the glass door closed behind you when you come back in.";
          sound = "slide";
          break;
        case "clock":
          narration = "Your clock ticks steadily in the corner — tick, tack, tick, tack — a calm, real clock sound, with no chimes at all. You listen for a while and feel right at home.";
          sound = "clock";
          break;
        case "doorbell":
          narration = "Ding-dong! The doorbell rings — a visitor is at your front door. You can hear the wired chime clearly from the living room.";
          sound = "doorbell";
          break;
        case "keydoor":
          // Coming and going tracks a little of the street in on your
          // shoes — the tile floors get dirty over time, like real ones.
          updates.floorDirtiness = clampNeed(p.floorDirtiness + 4);
          narration = "You try your key in the front door. You hear the key turn and the door work at the lock as you open your door and step inside, then close it behind you. Your key card is in your pocket as a backup.";
          sound = "keydoor";
          break;
        case "hottub":
          updates.energy = clampNeed(p.energy + 8);
          updates.hygiene = clampNeed(p.hygiene + 5);
          narration = "You slip into the hot tub in the amenities area — everyone in the complex gets access. Peaceful bubbles rise all around you, the warm water loosens every muscle, and you soak until you feel completely relaxed.";
          sound = "hottub";
          break;
        case "tub":
          updates.energy = clampNeed(p.energy + 8);
          updates.hygiene = clampNeed(p.hygiene + 8);
          narration = p.apartmentTier === "luxury"
            ? "You fill your deep bathtub right up, climb in, and sink down to your chin. The water holds you, the bubbles from the tap drift around, and you sit in the tub as long as you like — this tub was made for sitting in."
            : "You run a deep, hot bath and sit in the tub a long while, soaking until the water cools and your shoulders finally drop. Simple and perfect.";
          sound = "hottub";
          break;
        case "pool":
          updates.energy = clampNeed(p.energy - 5);
          updates.hygiene = clampNeed(p.hygiene + 6);
          narration = "You swim slow laps in the pool on the first floor of the complex — everyone gets access. Water whooshes past your ears, your arms pull in easy rhythm, and you climb out pleasantly tired and rinsed clean.";
          sound = "swim";
          break;
        case "sauna":
          updates.energy = clampNeed(p.energy + 6);
          updates.hygiene = clampNeed(p.hygiene + 4);
          narration = "You sit in the sauna on the cedar bench and let the dry heat soak into your bones. Someone ladles water over the stones — hiss — and a wave of steam rolls over you. You come out glowing.";
          sound = "click";
          break;
        case "gym":
          updates.energy = clampNeed(p.energy - 10);
          updates.hygiene = clampNeed(p.hygiene - 6);
          narration = "You work out in the complex gym on the first floor — everyone gets access. A good walk on the treadmill, some weights, and stretches until your muscles hum. You'll want a shower after that.";
          sound = "click";
          break;
        case "elevator":
          narration = "You ride the elevator in your building: the doors slide, the car hums softly up, and a gentle ding tells you you've arrived. The complex elevator beats the stairs with shopping bags every time — and your key card works the reader as a backup.";
          sound = "elevator";
          break;
        case "knock":
          narration = "Knock, knock, knock — someone is knocking at your front door, a friendly visitor come to say hello. In Marina Coast, people still knock as well as ring.";
          sound = "knock";
          break;
        case "thermostat": {
          const temp = args.temperatureF ?? p.temperatureF;
          updates.temperatureF = temp;
          narration = `You set the thermostat to ${temp} degrees. The heating hums softly as the apartment settles at your temperature.`;
          sound = "click";
          break;
        }
      }
      if (Object.keys(updates).length > 0) {
        await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      }
      ctx.invalidateQueries();
      return { narration, sound };
    },
  }),

  buyIceCream: defineAction({
    description: "Buys an ice cream from the ice cream truck when it has stopped: deducts the price, satisfies a little hunger, and narrates the treat.",
    request: z.object({
      flavor: z.enum(["vanilla cone", "chocolate cone", "strawberry sundae", "mint chip cone"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const MENU: Record<string, { priceCents: number; bite: string }> = {
        "vanilla cone": { priceCents: 250, bite: "a vanilla cone — sweet, creamy, and cold, with the cone crunching happily as you eat down to the very tip" },
        "chocolate cone": { priceCents: 250, bite: "a chocolate cone — rich and cocoa-dark, melting just fast enough that you have to keep up with the drips" },
        "strawberry sundae": { priceCents: 350, bite: "a strawberry sundae — scoops under warm strawberry sauce and a cloud of whipped cream, eaten with the little wooden spoon" },
        "mint chip cone": { priceCents: 300, bite: "a mint chip cone — cool mint with dark chocolate flecks in every bite, the cone crisp underneath" },
      };
      const item = MENU[args.flavor];
      if (!item) throw new Error("The truck doesn't have that flavor today.");
      if (p.moneyCents < item.priceCents) {
        throw new Error(`That costs $${(item.priceCents / 100).toFixed(2)}, and you don't have quite enough on you right now.`);
      }
      await db
        .update(schema.player)
        .set({
          moneyCents: p.moneyCents - item.priceCents,
          hunger: clampNeed(p.hunger + 12),
        })
        .where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `The truck driver hands you ${item.bite}. You pay $${(item.priceCents / 100).toFixed(2)}. Best part of the day so far — and the truck rolls on its way, its music fading down the street.`,
      };
    },
  }),

  getStock: defineAction({
    description: "Returns the clothing currently on the racks in one store section; stock rotates every three minutes.",
    request: z.object({ section: z.enum(["women", "men", "kids"]) }),
    response: z.object({
      rotation: z.number(),
      secondsLeft: z.number(),
      items: z.array(
        z.object({
          key: z.string(),
          name: z.string(),
          type: z.string(),
          category: z.enum(CATEGORIES),
          priceCents: z.number(),
          colors: z.array(z.string()),
          detail: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const rotation = rotationNow();
      return {
        rotation,
        secondsLeft: 180 - (Math.floor(Date.now() / 1000) % 180),
        items: stockFor(args.section, p.season, rotation),
      };
    },
  }),

  getMusicStock: defineAction({
    description: "Returns the instruments and music items currently in the music shop; stock rotates every three minutes.",
    request: z.object({}),
    response: z.object({
      rotation: z.number(),
      secondsLeft: z.number(),
      items: z.array(
        z.object({
          key: z.string(),
          name: z.string(),
          type: z.string(),
          category: z.enum(CATEGORIES),
          priceCents: z.number(),
          colors: z.array(z.string()),
          detail: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      await requirePlayer(ctx);
      const rotation = rotationNow();
      return {
        rotation,
        secondsLeft: 180 - (Math.floor(Date.now() / 1000) % 180),
        items: musicStockFor(rotation),
      };
    },
  }),

  getPlaceStock: defineAction({
    description: "Returns the items for sale at one of the other Marina Coast places (mall, cafe, restaurant, bakery, grocery, furniture, bookstore, car shop, antique, thrift, phone, daycare, library, bank, DMV, hospital gift shop, park kiosk, the pet shop for pet food and supplies, and Bulk Supplies — bulk supplies store for massive bakery and café supplies).",
    request: z.object({ place: z.enum(PLACE_KEYS) }),
    response: z.object({
      items: z.array(
        z.object({
          key: z.string(),
          name: z.string(),
          type: z.string(),
          category: z.enum(CATEGORIES),
          priceCents: z.number(),
          colors: z.array(z.string()),
          detail: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      return { items: placeStockFor(args.place) };
    },
  }),

  placeService: defineAction({
    description: "Uses a service at a Marina Coast place (library reading/borrowing, bank applications, DMV licenses, hospital job applications, daycare tour, park activities). Charges the fee if the service has one and returns a narration.",
    request: z.object({
      place: z.enum(PLACE_KEYS),
      service: z.string().min(1).max(80),
      narration: z.string().min(1).max(600),
      feeCents: z.number().int().min(0).max(100000),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (args.feeCents > p.moneyCents) {
        throw new Error(`That costs $${(args.feeCents / 100).toFixed(2)} but you only have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      const balance = p.moneyCents - args.feeCents;
      if (args.feeCents > 0) {
        await db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id));
      }
      ctx.invalidateQueries();
      return { narration: args.narration, balanceCents: balance };
    },
  }),

  drive: defineAction({
    description: "Drives around Marina Coast in the car, hearing the inside-the-car driving and acceleration sound Selena chose (Car 7, Nissan Altima pedal sound), with an Auto Drive option.",
    request: z.object({ mode: z.enum(["self", "auto"]) }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.player).set({ energy: clampNeed(p.energy - 2) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration:
          args.mode === "auto"
            ? "Auto Drive: you get into the car, press the pedal, and the car drives you around Marina Coast on its own. From inside, you hear the engine rise as you press the pedal and accelerate — smooth, real, and calm — past the snowy pines, the clothing store, and the music shop, then back home."
            : "You get into the car, turn the key, and press the pedal yourself. From inside, you hear the engine rise as you accelerate — that real inside-the-car sound — as you drive around Marina Coast, past the park and the shops, and back home again.",
        sound: "car",
      };
    },
  }),

  addToCart: defineAction({
    description: "Puts one item, in the chosen color, into the player's shopping cart. Groceries have no color — pass an empty string for them. For furniture, placement says which room and spot in the player's own home it will be delivered to automatically at checkout; no house number is typed.",
    request: z.object({
      name: z.string().min(1).max(200),
      type: z.string().min(1).max(80),
      category: z.enum(CATEGORIES),
      color: z.string().max(60),
      priceCents: z.number().int().min(0).max(3000000),
      section: z.enum(SECTIONS),
      placement: z.enum(FURNITURE_PLACEMENTS).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const placement = args.category === "furniture" ? (args.placement ?? "living room, against the wall") : null;
      await db.insert(schema.cartItems).values({
        name: args.name,
        type: args.type,
        category: args.category,
        color: args.color,
        priceCents: args.priceCents,
        section: args.section,
        status: "cart",
        placement,
      });
      ctx.invalidateQueries();
      return {
        narration: placement
          ? `You put the ${args.color ? `${args.color} ${args.name.toLowerCase()}` : args.name.toLowerCase()} in your shopping cart, marked for the ${placement} in ${homeLabelFor(p)}. When you finish checkout it will be delivered there automatically — the game already knows which home is yours, so you never type a house number.`
          : `You put the ${args.color ? `${args.color} ${args.name.toLowerCase()}` : args.name.toLowerCase()} in your shopping cart. The cart rolls quietly beside you as you keep shopping.`,
      };
    },
  }),

  removeFromCart: defineAction({
    description: "Takes one item out of the shopping cart and puts it back on the rack.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.cartItems).where(eq(schema.cartItems.id, args.id));
      if (!row) throw new Error("That item is not in your cart anymore.");
      if (row.status === "gift-basket-paid") throw new Error("That basket is already paid for — send it to a player from Send a basket, and it will go to their mailbox.");
      if (row.status !== "cart" && row.status !== "gift-basket") throw new Error("That item is already at checkout, so it can't be put back now.");
      await db.delete(schema.cartItems).where(eq(schema.cartItems.id, args.id));
      ctx.invalidateQueries();
      return { narration: row.status === "gift-basket"
        ? `You take the ${row.color ? `${row.color} ${row.name.toLowerCase()}` : row.name.toLowerCase()} out of your gift basket and put it back.`
        : `You put the ${row.color ? `${row.color} ${row.name.toLowerCase()}` : row.name.toLowerCase()} back on the rack.` };
    },
  }),

  // Send a basket from any store (Selena, 2026-12-29): instead of
  // the grocery cart, a basket you fill with anything in the store
  // — food, groceries, clothing, anything — pick which player it
  // is for, pay, and it sends automatically to their mailbox by
  // their front door. These rows live in this player's OWN save
  // (cart_items with a gift-basket status), never in the shared
  // database, so every account's cart and basket stay separate.
  addToGiftBasket: defineAction({
    description: "Puts store items into your Send a basket gift basket — as many kinds as you like from any store, food, groceries, clothing, or anything — ready to pay for and send to a player you pick. Your regular shopping cart is untouched.",
    request: z.object({
      name: z.string().min(1).max(200),
      type: z.string().min(1).max(80),
      category: z.enum(CATEGORIES),
      color: z.string().max(60),
      priceCents: z.number().int().min(0).max(3000000),
      section: z.enum(SECTIONS),
      quantity: z.number().int().min(1).max(12).optional(),
    }),
    response: z.object({ narration: z.string(), basketCount: z.number(), basketTotalCents: z.number() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const qty = args.quantity ?? 1;
      const existing = (await db.select().from(schema.cartItems))
        .filter((r) => r.status === "gift-basket" || r.status === "gift-basket-paid");
      if (existing.length + qty > 24) {
        throw new Error(`Your gift basket holds 24 things at most, and it already has ${existing.length}. Send this basket first, then fill another one.`);
      }
      for (let i = 0; i < qty; i += 1) {
        await db.insert(schema.cartItems).values({
          name: args.name, type: args.type, category: args.category,
          color: args.color, priceCents: args.priceCents,
          section: args.section, status: "gift-basket", placement: null,
        });
      }
      const total = existing.reduce((sum, r) => sum + r.priceCents, 0) + qty * args.priceCents;
      ctx.invalidateQueries();
      return {
        narration: `You put ${qty > 1 ? `${qty} of the ` : "the "}${args.color ? `${args.color} ` : ""}${args.name.toLowerCase()} in your gift basket. The basket now holds ${existing.length + qty} thing${existing.length + qty === 1 ? "" : "s"}, $${(total / 100).toFixed(2)} in all. Keep picking anything in this store, or go to Send a basket at the top, pick which player it is for, and pay — it sends automatically to their mailbox.`,
        basketCount: existing.length + qty,
        basketTotalCents: total,
      };
    },
  }),

  payForGiftBasket: defineAction({
    description: "Pays for everything in your Send a basket gift basket and returns the contents ready to send to the player you picked. If the basket was already paid for, it returns the same contents without charging again, so a failed send can be retried.",
    request: z.object({}),
    response: z.object({
      narration: z.string(),
      totalCents: z.number(),
      contents: z.array(z.object({
        name: z.string(), type: z.string(),
        category: z.enum(CATEGORIES), color: z.string(), priceCents: z.number(),
      })),
    }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.cartItems).orderBy(asc(schema.cartItems.id));
      const unpaid = all.filter((r) => r.status === "gift-basket");
      const alreadyPaid = all.filter((r) => r.status === "gift-basket-paid");
      if (unpaid.length === 0 && alreadyPaid.length === 0) {
        throw new Error("Your gift basket is empty — put something in it first with a Put in basket button in this store.");
      }
      // Groceries in a basket get today's lower Fresh and Go price,
      // same as the regular cart at automatic scan.
      const groceryPrices = new Map(placeStockFor("grocery").map((i) => [i.name, i.priceCents]));
      const priced = unpaid.map((r) => ({
        ...r,
        priceCents: r.section === "grocery" ? (groceryPrices.get(r.name) ?? r.priceCents) : r.priceCents,
      }));
      const due = priced.reduce((sum, r) => sum + r.priceCents, 0);
      if (due > p.moneyCents) {
        throw new Error(`Your basket total is $${(due / 100).toFixed(2)} but you only have $${(p.moneyCents / 100).toFixed(2)}. Take something out of the basket, or earn a little more first — quests pay every day.`);
      }
      if (due > 0 || priced.length > 0) {
        await db.update(schema.player)
          .set({ moneyCents: p.moneyCents - due })
          .where(eq(schema.player.id, p.id));
        for (const r of priced) {
          await db.update(schema.cartItems)
            .set({ status: "gift-basket-paid", priceCents: r.priceCents })
            .where(eq(schema.cartItems.id, r.id));
        }
      }
      const contents = [...alreadyPaid, ...priced].map((r) => ({
        name: r.name.slice(0, 120), type: r.type.slice(0, 60),
        category: r.category, color: r.color.slice(0, 80), priceCents: r.priceCents,
      }));
      ctx.invalidateQueries();
      return {
        narration: due > 0
          ? `You pay $${(due / 100).toFixed(2)} for the gift basket. Now it sends automatically to the player you picked.`
          : "This gift basket is already paid for. Now it sends to the player you picked.",
        totalCents: contents.reduce((sum, r) => sum + r.priceCents, 0),
        contents,
      };
    },
  }),

  clearGiftBasket: defineAction({
    description: "After a paid Send a basket gift basket has actually been sent to the player, clears it out of your save. Unpaid basket items are never touched.",
    request: z.object({}),
    response: z.object({ narration: z.string() }),
    async handler(ctx) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.cartItems).where(eq(schema.cartItems.status, "gift-basket-paid"));
      ctx.invalidateQueries();
      return { narration: "Your gift basket is on its way." };
    },
  }),

  moveToCounter: defineAction({
    description: "Moves everything in the shopping cart onto the checkout counter.",
    request: z.object({}),
    response: z.object({ narration: z.string(), count: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.cartItems).where(eq(schema.cartItems.status, "cart"));
      if (rows.length === 0) throw new Error("Your shopping cart is empty.");
      await db
        .update(schema.cartItems)
        .set({ status: "counter" })
        .where(eq(schema.cartItems.status, "cart"));
      ctx.invalidateQueries();
      return {
        narration: `You roll your shopping cart up to the checkout counter and lift everything out onto the counter: ${rows.length} item${rows.length === 1 ? "" : "s"}. The cashier smiles and asks how you'd like to scan them.`,
        count: rows.length,
      };
    },
  }),

  scanItem: defineAction({
    description: "Scans one item on the checkout counter and returns it with the running total of scanned items.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      name: z.string(),
      color: z.string(),
      priceCents: z.number(),
      runningTotalCents: z.number(),
      remaining: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.cartItems).where(eq(schema.cartItems.id, args.id));
      if (!row) throw new Error("That item is not on the counter.");
      if (row.status !== "counter") throw new Error("That item has already been scanned.");
      await db.update(schema.cartItems).set({ status: "scanned" }).where(eq(schema.cartItems.id, args.id));
      const scanned = await db.select().from(schema.cartItems).where(eq(schema.cartItems.status, "scanned"));
      const counter = await db.select().from(schema.cartItems).where(eq(schema.cartItems.status, "counter"));
      ctx.invalidateQueries();
      return {
        name: row.name,
        color: row.color,
        priceCents: row.priceCents,
        runningTotalCents: scanned.reduce((sum, r) => sum + r.priceCents, 0),
        remaining: counter.length,
      };
    },
  }),

  scanAll: defineAction({
    description: "Automatic scan for everybody: scans everything in the cart (and any legacy counter items) at once, repricing groceries to today lower Fresh and Go prices, and returns items with the total so Pay is next.",
    request: z.object({}),
    response: z.object({
      items: z.array(z.object({ name: z.string(), color: z.string(), priceCents: z.number() })),
      totalCents: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      // Automatic scan for everybody (Selena, 2026-12-29): checkout
      // at the top scans straight from the cart — no counter step,
      // no manual scanning choice. Legacy counter items scan too.
      const all = await db.select().from(schema.cartItems).orderBy(asc(schema.cartItems.id));
      const rows = all.filter((r) => r.status === "cart" || r.status === "counter");
      if (rows.length === 0) throw new Error("Your shopping cart is empty — add something first, then checkout at the top.");
      // Groceries already in a cart get today's lower Fresh and Go
      // price too (idempotent: new items already carry it).
      const groceryPrices = new Map(placeStockFor("grocery").map((i) => [i.name, i.priceCents]));
      const priced = rows.map((r) => ({
        ...r,
        priceCents: r.section === "grocery" ? (groceryPrices.get(r.name) ?? r.priceCents) : r.priceCents,
      }));
      for (const r of priced) {
        await db.update(schema.cartItems).set({ status: "scanned", priceCents: r.priceCents }).where(eq(schema.cartItems.id, r.id));
      }
      ctx.invalidateQueries();
      return {
        items: priced.map((r) => ({ name: r.name, color: r.color, priceCents: r.priceCents })),
        totalCents: priced.reduce((sum, r) => sum + r.priceCents, 0),
      };
    },
  }),

  pay: defineAction({
    description: "Pays for all scanned items and returns the total paid and the player's new balance.",
    request: z.object({}),
    response: z.object({ totalCents: z.number(), balanceCents: z.number(), narration: z.string() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const scanned = await db.select().from(schema.cartItems).where(eq(schema.cartItems.status, "scanned"));
      if (scanned.length === 0) throw new Error("Scan your items before paying.");
      const total = scanned.reduce((sum, r) => sum + r.priceCents, 0);
      if (total > p.moneyCents) {
        throw new Error(
          `Your total is $${(total / 100).toFixed(2)} but you only have $${(p.moneyCents / 100).toFixed(2)}.`,
        );
      }
      const balance = p.moneyCents - total;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.update(schema.cartItems).set({ status: "paid" }).where(eq(schema.cartItems.status, "scanned")),
      ]);
      ctx.invalidateQueries();
      return {
        totalCents: total,
        balanceCents: balance,
        narration: `You tap your card on the card machine. It beeps happily: payment approved. You paid $${(total / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}. Tap Bag everything and take it home — groceries go straight to your kitchen to arrange.`,
      };
    },
  }),

  bagItem: defineAction({
    description: "Bags one paid item and returns how many are left to bag.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ name: z.string(), color: z.string(), remaining: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.cartItems).where(eq(schema.cartItems.id, args.id));
      if (!row) throw new Error("That item is not waiting to be bagged.");
      if (row.status !== "paid") throw new Error("That item has already been bagged.");
      await db.update(schema.cartItems).set({ status: "bagged" }).where(eq(schema.cartItems.id, args.id));
      const paid = await db.select().from(schema.cartItems).where(eq(schema.cartItems.status, "paid"));
      ctx.invalidateQueries();
      return { name: row.name, color: row.color, remaining: paid.length };
    },
  }),

  bagAll: defineAction({
    description: "Bags every paid item at once (someone else bagging for the player) and returns the items in bagging order.",
    request: z.object({}),
    response: z.object({
      items: z.array(z.object({ name: z.string(), color: z.string() })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.cartItems)
        .where(eq(schema.cartItems.status, "paid"))
        .orderBy(asc(schema.cartItems.id));
      if (rows.length === 0) throw new Error("There is nothing waiting to be bagged.");
      await db
        .update(schema.cartItems)
        .set({ status: "bagged" })
        .where(eq(schema.cartItems.status, "paid"));
      ctx.invalidateQueries();
      return { items: rows.map((r) => ({ name: r.name, color: r.color })) };
    },
  }),


  finishCheckout: defineAction({
    description: "Finishes checkout: bagged items move into the player's things at home, furniture is delivered automatically to the room and spot the player chose in their own apartment or beach house (no house number typed), Bulk Supplies purchases are delivered straight to the bakery back room, and the cart empties.",
    request: z.object({ autoPutAway: z.boolean().optional() }),
    response: z.object({ narration: z.string(), count: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const bagged = await db
        .select()
        .from(schema.cartItems)
        .where(eq(schema.cartItems.status, "bagged"))
        .orderBy(asc(schema.cartItems.id));
      if (bagged.length === 0) throw new Error("Nothing is bagged yet.");
      // Bulk Supplies purchases never go home: they are delivered
      // straight to the bakery's back room and restock its supplies.
      const bulkItems = bagged.filter((r) => r.section === "bulk");
      const homeItems = bagged.filter((r) => r.section !== "bulk");
      if (bulkItems.length > 0) {
        await ensureBakerySupplies(ctx);
        const current = await db.select().from(schema.bakerySupplies);
        const unitsByKey = new Map(current.map((r) => [r.key, r.units]));
        for (const r of bulkItems) {
          const key = supplyKeyForBulkName(r.name);
          unitsByKey.set(key, (unitsByKey.get(key) ?? 0) + (key.startsWith("sprinkles") ? 15 : 25));
        }
        const supplyStatements: BatchItem<"sqlite">[] = [...unitsByKey.entries()].map(([key, units]) =>
          db.update(schema.bakerySupplies).set({ units }).where(eq(schema.bakerySupplies.key, key)),
        );
        const [sFirst, ...sRest] = supplyStatements;
        if (sFirst) await db.batch([sFirst, ...sRest]);
      }
      const statements: BatchItem<"sqlite">[] = homeItems.map((r) =>
        db.insert(schema.wardrobeItems).values({
          name: r.name,
          type: r.type,
          category: r.category,
          color: r.color,
          priceCents: r.priceCents,
          placement: r.category === "furniture" ? "garage — ready to place wherever you want" : null,
          // Groceries come home to the KITCHEN, waiting for the player
          // to choose pantry, kitchen cabinets, or fridge for each one.
          homePlace: args.autoPutAway === false ? (r.category === "food" ? "kitchen" : "") : (autoHomePlaceFor(r) ?? (r.category === "food" ? "kitchen" : "")),
          equipped: 0,
        }),
      );
      statements.push(db.delete(schema.cartItems).where(eq(schema.cartItems.status, "bagged")));
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      const furnitureItems = homeItems.filter((r) => r.category === "furniture");
      const furnitureNote = furnitureItems.length > 0
        ? ` Your furniture was delivered to your garage at ${homeLabelFor(p)}, labeled by color and item: ${furnitureItems.map((r) => `the ${r.color ? `${r.color} ` : ""}${r.name.toLowerCase()}`).join("; ")}. Open your garage and place each piece wherever you want.`
        : "";
      const groceryItems = homeItems.filter((r) => r.category === "food");
      let groceryNote = "";
      if (args.autoPutAway !== false) {
        const grouped = new Map<string, number>();
        for (const r of homeItems) { const dest = autoHomePlaceFor(r); if (dest) grouped.set(`${r.name.toLowerCase()}|${dest}`, (grouped.get(`${r.name.toLowerCase()}|${dest}`) ?? 0) + 1); }
        if (grouped.size > 0) groceryNote = ` Put away for you automatically: ${[...grouped.entries()].map(([k,c])=>{const [name,dest]=k.split("|"); return `${c} × ${name} ${AUTO_PLACE_LABEL[dest!]}`;}).join("; ")}.`;
      } else if (groceryItems.length > 0) {
        groceryNote = ` Your groceries are in your kitchen at home — ${groceryItems.map((r) => `the ${r.name.toLowerCase()}`).join(", ")} — ready for you to put away: tap Place next to each one and choose pantry, kitchen cabinets, fridge, or freezer.`;
      }
      const bulkNote = bulkItems.length > 0
        ? ` Your ${bulkItems.length} bulk ${bulkItems.length === 1 ? "supply was" : "supplies were"} delivered straight to the bakery's back room — the shelves there are stocked up again.`
        : "";
      return {
        narration: homeItems.length > 0
          ? `You pick up your shopping bags — nice and rustly — and head home. ${homeItems.length} new item${homeItems.length === 1 ? "" : "s"} went into your wardrobe, music collection, and things at home — pet food and supplies included.${groceryNote}${furnitureNote}${bulkNote}`
          : `Checkout finished.${bulkNote}`,
        count: bagged.length,
      };
    },
  }),

  wearItem: defineAction({
    description: "Puts on one item from the wardrobe; shoes change the player's walking sound.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      narration: z.string(),
      shoeSound: z.string(),
      outfit: z.object({
        wornTop: z.string().nullable(),
        wornBottom: z.string().nullable(),
        wornDress: z.string().nullable(),
        wornShoes: z.string(),
        wornAccessories: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.wardrobeItems)
        .where(eq(schema.wardrobeItems.id, args.id));
      if (!item) throw new Error("That item is not in your wardrobe.");
      if (item.category === "instrument") throw new Error("That is an instrument — play it from the music shop's Your music collection list instead of wearing it.");
      if (!["top", "bottom", "dress", "shoes", "outerwear", "accessory"].includes(item.category)) throw new Error("That isn't something you wear — equip it from your linen closet instead.");
      const { label, updates, shoeSound } = wornUpdatesFor(p, item);
      // Changing clothes: the outfit you took off goes in the laundry
      // basket — that's the signal it's time to change.
      if (p.wornDress || p.wornTop || p.wornBottom) {
        updates.dirtyClothes = p.dirtyClothes + 1;
      }
      if (item.category === "accessory") updates.dirtyClothes = p.dirtyClothes;
      await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      // Wearing it equips it, and whatever it replaced goes back to
      // the closet unequipped — one outfit everywhere, so the mirror
      // and VoiceOver always read the same clothes.
      await equipClothingRow(ctx, item);
      ctx.invalidateQueries();
      return {
        narration: `You put on the ${label}. It fits perfectly — everything in Marina Coast fits everyone, no sizes to worry about.`,
        shoeSound,
        outfit: await currentOutfit(ctx, p),
      };
    },
  }),

  placeFurniture: defineAction({
    description: "Moves one owned piece of furniture to a chosen room and spot in the player's own home (living room, bedroom, linen closet, or kitchen).",
    request: z.object({
      id: z.number().int().positive(),
      placement: z.enum(FURNITURE_PLACEMENTS),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.wardrobeItems)
        .where(eq(schema.wardrobeItems.id, args.id));
      if (!item) throw new Error("That furniture is not in your home.");
      if (item.category !== "furniture") throw new Error("Only furniture gets placed in a room — other things live in your closets.");
      await db
        .update(schema.wardrobeItems)
        .set({ placement: args.placement, equipped: 1 })
        .where(eq(schema.wardrobeItems.id, args.id));
      ctx.invalidateQueries();
      return {
        narration: `Done — the ${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()} now sits in the ${args.placement} in ${homeLabelFor(p)}, exactly where you put it.`,
      };
    },
  }),

  recordVisit: defineAction({
    description: "Records that the player went into a place. Go-to-place quests for today (and the starter Visit the park quest) pay automatically the moment the player walks in — no Claim button.",
    request: z.object({ place: z.enum([...PLACE_KEYS, "store", "music", "home"] as const) }),
    response: z.object({ ok: z.literal(true), narration: z.string().nullable(), balanceCents: z.number().nullable() }),
    async handler(ctx, args): Promise<{ ok: true; narration: string | null; balanceCents: number | null }> {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const done = await db.select().from(schema.completedQuests);
      const dayIndex = Math.floor(Date.now() / 86400000);
      const firstMealClaimed = done.some((d) => d.questId === "small-quest:first-cooked-meal");
      const todays = smallQuestsForDay(dayIndex, firstMealClaimed);
      let balance = p.moneyCents;
      const paid: string[] = [];
      const inserts: { questId: string }[] = [];
      for (const quest of todays) {
        if (quest.place !== args.place) continue;
        if (!quest.id.startsWith("visit-") && quest.id !== "small-park") continue;
        const claimId = smallQuestClaimId(dayIndex, quest.id);
        if (done.some((d) => d.questId === claimId)) continue;
        balance += quest.rewardCents;
        inserts.push({ questId: claimId });
        paid.push(`Quest complete: ${quest.title}! You earned $${(quest.rewardCents / 100).toFixed(2)}, paid automatically.`);
      }
      if (args.place === "park" && !done.some((d) => d.questId === "visit-park")) {
        balance += 2500;
        inserts.push({ questId: "visit-park" });
        paid.push("Quest complete: Visit the park! You earned $25.00, paid automatically.");
      }
      const updates: Partial<typeof schema.player.$inferInsert> = {};
      if (args.place === "park") updates.parkVisits = p.parkVisits + 1;
      if (paid.length > 0) updates.moneyCents = balance;
      if (Object.keys(updates).length > 0) {
        await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      }
      for (const row of inserts) {
        await db.insert(schema.completedQuests).values(row).onConflictDoNothing();
      }
      ctx.invalidateQueries();
      return {
        ok: true,
        narration: paid.length > 0 ? `${paid.join(" ")} Your new balance is $${(balance / 100).toFixed(2)}.` : null,
        balanceCents: paid.length > 0 ? balance : null,
      };
    },
  }),

  completeQuest: defineAction({
    description: "Claims a starter quest once its real in-game condition is met (bank card owned, job held, meal cooked, ID obtained, park visited). Pays the quest's cash reward once and saves the completion.",
    request: z.object({ questId: z.enum(["starter-welcome", "bank-card", "first-job", "cook-a-meal", "dmv-id", "visit-park"]) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const quest = QUESTS.find((q) => q.id === args.questId);
      if (!quest) throw new Error("That quest doesn't exist.");
      const done = await db.select().from(schema.completedQuests);
      if (done.some((d) => d.questId === args.questId)) {
        throw new Error("You've already completed that quest — each quest pays out once.");
      }
      const wardrobe = await db.select().from(schema.wardrobeItems);
      const owns = (frag: string) => wardrobe.some((w) => w.name.toLowerCase().includes(frag));
      let ready = false;
      let hint = "";
      switch (args.questId) {
        case "starter-welcome":
          ready = true;
          hint = "Pick your character and start — the starter quest pays $50 right away.";
          break;
        case "bank-card":
          ready = p.hasDebitCard === 1 || owns("bank account") || owns("debit card");
          hint = "Go to Harbor Bank — bank first and tap Get my debit card — it is free, and then this quest pays the $200 welcome bonus.";
          break;
        case "first-job":
          ready = p.currentJob !== null;
          hint = "Apply for a job first — there's a Jobs list at home, and the hospital and daycare take applications too.";
          break;
        case "cook-a-meal":
          ready = p.mealsCooked >= 1;
          hint = "Buy groceries, bring them home, and cook a meal from your groceries in your kitchen first.";
          break;
        case "dmv-id":
          ready = p.hasId === 1 || owns("id card");
          hint = "Get your ID card at Job Center — job center first. You can get your driver's license there too.";
          break;
        case "visit-park":
          ready = p.parkVisits >= 1;
          hint = "Go outside, tap Map, tap Auto Walk to the park, and go in first.";
          break;
      }
      if (!ready) throw new Error(`Not yet: ${hint}`);
      const balance = p.moneyCents + quest.rewardCents;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.insert(schema.completedQuests).values({ questId: args.questId }),
      ]);
      ctx.invalidateQueries();
      const special =
        args.questId === "bank-card"
          ? " The teller hands you your shiny new debit card — it's active, it's in your things at home, and the bank has added the $200 welcome bonus to your account. Quick cash while you get a job established, exactly as planned."
          : "";
      return {
        narration: `Quest complete: ${quest.title}! You earned $${(quest.rewardCents / 100).toFixed(0)}.${special} Your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  getJobCenterDocument: defineAction({
    description: "Gets the player's ID card or driver's license at Job Center — job center. Each costs $25 once and is saved; getting one you already have is free and just shows it.",
    request: z.object({ kind: z.enum(["id", "license"]) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const isId = args.kind === "id";
      const already = isId ? p.hasId === 1 : p.hasDriversLicense === 1;
      const label = isId ? "ID card" : "driver's license";
      if (already) {
        return { narration: `The Job Center clerk smiles: "You already have your ${label}, ${p.name} — it's right here in your things, valid and ready." No fee. Your balance is $${(p.moneyCents / 100).toFixed(2)}.`, balanceCents: p.moneyCents };
      }
      const feeCents = 2500;
      if (p.moneyCents < feeCents) throw new Error(`Your ${label} costs $25.00 at the Job Center, and you have $${(p.moneyCents / 100).toFixed(2)}. Work a shift or claim a quest first.`);
      const balance = p.moneyCents - feeCents;
      await db.batch([
        db.update(schema.player).set(isId ? { hasId: 1, moneyCents: balance } : { hasDriversLicense: 1, moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.insert(schema.wardrobeItems).values({
          name: isId ? "state ID card from the Job Center" : "driver's license from the Job Center",
          type: isId ? "id card" : "driver's license", category: "other", color: "standard", priceCents: feeCents,
        }),
      ]);
      ctx.invalidateQueries();
      return {
        narration: isId
          ? `At Job Center — job center, the clerk takes your photo, checks your details with you out loud, and hands you your ID card. It's yours, saved in your things. The $25.00 fee is paid; your new balance is $${(balance / 100).toFixed(2)}.`
          : `At Job Center — job center, you take the written test, pass your road test around Marina Coast, and the clerk hands you your driver's license with a grin. It's yours, saved in your things. The $25.00 fee is paid; your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  getDebitCard: defineAction({
    description: "Gets a free Harbor Bank debit card (and checking account). Money can then be transferred onto the card and withdrawn as cash at the ATM next to Harbor Bank.",
    request: z.object({}),
    response: z.object({ narration: z.string(), balanceCents: z.number(), debitBalanceCents: z.number() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.hasDebitCard === 1) {
        return { narration: `You already have your Harbor Bank debit card. Cash in hand: $${(p.moneyCents / 100).toFixed(2)}. On your debit card: $${(p.debitBalanceCents / 100).toFixed(2)}. Use the ATM next to Harbor Bank to transfer money onto the card or withdraw cash.`, balanceCents: p.moneyCents, debitBalanceCents: p.debitBalanceCents };
      }
      await db.batch([
        db.update(schema.player).set({ hasDebitCard: 1 }).where(eq(schema.player.id, p.id)),
        db.insert(schema.wardrobeItems).values({
          name: "Harbor Bank account starter kit — debit card", type: "account", category: "service", color: "checking", priceCents: 0,
        }),
      ]);
      ctx.invalidateQueries();
      return { narration: `Harbor Bank opens your free checking account and hands you your debit card — active right away, saved in your things. Cash in hand: $${(p.moneyCents / 100).toFixed(2)}. On your debit card: $${(p.debitBalanceCents / 100).toFixed(2)}. The ATM right next to Harbor Bank can transfer money onto your card or let you withdraw cash.`, balanceCents: p.moneyCents, debitBalanceCents: p.debitBalanceCents };
    },
  }),

  applyCreditCard: defineAction({
    description: "Applies for a Harbor Bank credit card. Approved in game with a $1,000 credit limit, saved to the player's things.",
    request: z.object({}),
    response: z.object({ narration: z.string(), creditLimitCents: z.number() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.hasCreditCard === 1) {
        return { narration: `You already have your Harbor Bank credit card, with a $${(p.creditLimitCents / 100).toFixed(2)} credit limit. The teller confirms it is active and in good standing.`, creditLimitCents: p.creditLimitCents };
      }
      const creditLimitCents = 100000;
      await db.batch([
        db.update(schema.player).set({ hasCreditCard: 1, creditLimitCents }).where(eq(schema.player.id, p.id)),
        db.insert(schema.wardrobeItems).values({
          name: "Harbor Bank credit card", type: "credit card", category: "service", color: "sea-glass blue", priceCents: 0,
        }),
      ]);
      ctx.invalidateQueries();
      return { narration: `You apply for a Harbor Bank credit card. The teller reads every term aloud — no fine-print surprises — and you are approved on the spot: a $${(creditLimitCents / 100).toFixed(2)} credit limit. Your shiny new credit card is active and saved in your things.`, creditLimitCents };
    },
  }),

  atmTransfer: defineAction({
    description: "Uses the ATM next to Harbor Bank: transfer cash onto the debit card, or withdraw cash from the debit card. Amount is in whole dollars.",
    request: z.object({
      direction: z.enum(["toCard", "withdraw"]),
      amountDollars: z.number().int().min(1).max(100000),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), debitBalanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.hasDebitCard !== 1) throw new Error("You need a Harbor Bank debit card first — get one free inside Harbor Bank, right next to this ATM.");
      const amountCents = args.amountDollars * 100;
      if (args.direction === "toCard") {
        if (amountCents > p.moneyCents) throw new Error(`You have $${(p.moneyCents / 100).toFixed(2)} in cash, so the ATM cannot transfer $${args.amountDollars}.00 onto your debit card. Try a smaller amount.`);
        const balance = p.moneyCents - amountCents;
        const debit = p.debitBalanceCents + amountCents;
        await db.update(schema.player).set({ moneyCents: balance, debitBalanceCents: debit }).where(eq(schema.player.id, p.id));
        ctx.invalidateQueries();
        return { narration: `The ATM beeps happily and transfers $${args.amountDollars}.00 onto your Harbor Bank debit card. Cash in hand: $${(balance / 100).toFixed(2)}. On your debit card: $${(debit / 100).toFixed(2)}.`, balanceCents: balance, debitBalanceCents: debit };
      }
      if (amountCents > p.debitBalanceCents) throw new Error(`Your debit card has $${(p.debitBalanceCents / 100).toFixed(2)} on it, so the ATM cannot withdraw $${args.amountDollars}.00 in cash. Transfer money onto the card first, or withdraw less.`);
      const balance = p.moneyCents + amountCents;
      const debit = p.debitBalanceCents - amountCents;
      await db.update(schema.player).set({ moneyCents: balance, debitBalanceCents: debit }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration: `The ATM counts out $${args.amountDollars}.00 in cash from your Harbor Bank debit card — whirr, click, and the bills are yours. Cash in hand: $${(balance / 100).toFixed(2)}. Left on your debit card: $${(debit / 100).toFixed(2)}.`, balanceCents: balance, debitBalanceCents: debit };
    },
  }),

  repayHouseLoan: defineAction({
    description: "Repays part of the player's Harbor Bank house loan from cash on hand. Amount is in whole dollars.",
    request: z.object({ amountDollars: z.number().int().min(1).max(100000) }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), loanBalanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.loanBalanceCents <= 0) throw new Error("You have no Harbor Bank house loan to repay — you own your houses free and clear.");
      const amountCents = Math.min(args.amountDollars * 100, p.loanBalanceCents);
      if (amountCents > p.moneyCents) throw new Error(`Repaying $${(amountCents / 100).toFixed(2)} needs that much cash in hand, and you have $${(p.moneyCents / 100).toFixed(2)}. Withdraw cash at the ATM next to Harbor Bank, or repay a smaller amount.`);
      const balance = p.moneyCents - amountCents;
      const loan = p.loanBalanceCents - amountCents;
      await db.update(schema.player).set({ moneyCents: balance, loanBalanceCents: loan }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration: `Harbor Bank takes your $${(amountCents / 100).toFixed(2)} house-loan repayment and stamps your receipt. ${loan === 0 ? "Your house loan is paid off completely — free and clear!" : `Loan still owed: $${(loan / 100).toFixed(2)}.`} Cash in hand: $${(balance / 100).toFixed(2)}.`, balanceCents: balance, loanBalanceCents: loan };
    },
  }),

  applyForJob: defineAction({
    description: "Applies for one of Marina Coast' jobs from the Job Center job board (cashier, shop assistant, truck driver, delivery driver, doctor, veterinarian for the hospital pet area, nurse, cleaner, daycare teacher, restaurant server, and more) and, on success, the player holds that job.",
    request: z.object({ jobId: z.enum(["cashier", "shop-assistant", "truck-driver", "delivery-driver", "doctor", "veterinarian", "nurse", "cleaner", "daycare-teacher", "chef", "server", "janitor", "barista", "baker", "librarian", "bank-teller", "music-assistant", "city-hall-clerk", "pet-shop-worker", "beach-cleaner", "hospital-supply-manager"]) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const job = jobById(args.jobId);
      if (!job) throw new Error("That job doesn't exist.");
      await db.update(schema.player).set({ currentJob: job.id }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `You apply for the ${job.label} job at ${job.where} — and you got it! The application was read through with you, every question answered, and your first shift is whenever you're ready. You now work as a ${job.label}, ${job.id === "pet-shop-worker" ? "earning $12.00 for every area you clean" : job.id === "beach-cleaner" ? "earning $25.00 for every 10 minutes you clean the beach" : job.id === "baker" ? "earning $20.00 for every two counter customers you serve" : `earning $${(job.payCents / 100).toFixed(0)} per shift`}.${job.id === "server" || job.id === "pet-shop-worker" || job.id === "beach-cleaner" ? "" : ' Use "Work a shift" at home to earn.'}${job.id === "server" ? " Server shifts are hands-on: work them inside the restaurant or the café, serving real customers step by step." : ""}${job.id === "truck-driver" ? " When you work a shift, you can drive the truck to the destination yourself, or automatically be there." : ""}${job.id === "pet-shop-worker" ? " Pet shop shifts are hands-on: work them inside the pet shop, cleaning each animal area and the fish tanks step by step, filter included. You earn $12.00 for every area you finish." : ""}${job.id === "baker" ? " Bakery counter shifts pay $20.00 for every two customers you serve." : ""}${job.id === "beach-cleaner" ? " Beach cleaning is hands-on: go to the beach at Harbor Bay and tap Clean the beach for 10 minutes — earn $25.00." : ""}`,
      };
    },
  }),

  orderIngredients: defineAction({
    description: "Orders recipe ingredients automatically; they are delivered to the mailbox by the front door to grab to the counter.",
    request: z.object({ recipe: z.string().min(1).max(80), items: z.array(z.string().min(1).max(120)).min(1).max(16), priceCents: z.number().int().min(0).max(10000) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.moneyCents < args.priceCents) throw new Error("Not enough money to order those ingredients yet — quests and shifts pay every day.");
      const balance = p.moneyCents - args.priceCents;
      await db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id));
      for (const name of args.items) {
        await db.insert(schema.wardrobeItems).values({ name, type: "food", category: "food", color: "", priceCents: 0, equipped: 0, homePlace: "mailbox", placement: "" });
      }
      ctx.invalidateQueries();
      return { narration: `Ordered and delivered! You have mail — the ingredients for ${args.recipe} (${args.items.join(", ")}) are in your mailbox by your front door right now. The mailbox is at the top of your kitchen and by your front door at home: tap Grab on each ingredient, or Grab everything from the mailbox, and they go straight to the counter. You paid $${(args.priceCents/100).toFixed(2)}.`, balanceCents: balance };
    },
  }),

  workShift: defineAction({
    description: "Works one 4-hour shift at the player's current job and pays the shift wage. Truck drivers choose to drive themselves or automatically arrive. Server shifts are worked hands-on in the restaurant/café instead.",
    request: z.object({ mode: z.enum(["self", "auto"]).optional() }),
    response: z.object({ narration: z.string(), sound: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const job = jobById(p.currentJob);
      if (!job) throw new Error("You don't have a job yet — apply for one from the Jobs list at home first.");
      if (job.id === "server") {
        throw new Error("Server shifts are hands-on: go to the restaurant, the café, or the bakery and use the \"Work a serving shift\" panel there — you'll seat customers, take orders, cook, serve, and run the card machine yourself.");
      }
      if (job.id === "beach-cleaner") {
        throw new Error("Beach cleaning is hands-on: go to the beach at Harbor Bay and tap Clean the beach for 10 minutes — earn $25.00, $25 every 10 minutes.");
      }
      if (job.id === "pet-shop-worker") {
        throw new Error("Pet shop shifts are hands-on: go to the pet shop and use the \"Work at the pet shop\" panel there — clean each animal area and the fish tanks step by step, filter included, and earn $12.00 for every area you finish.");
      }
      const balance = p.moneyCents + job.payCents;
      await db
        .update(schema.player)
        .set({
          moneyCents: balance,
          energy: clampNeed(p.energy - 25),
          hunger: clampNeed(p.hunger - 15),
          floorDirtiness: clampNeed(p.floorDirtiness + 4),
        })
        .where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      let narration = "";
      let sound = "none";
      switch (job.id) {
        case "cashier":
          narration = "You work a cashier shift: the register beeps happily all shift, cards tap on the card machine, bags rustle, and customers leave smiling. A good, steady shift.";
          sound = "beep";
          break;
        case "shop-assistant":
          narration = "You work a shop assistant shift at the clothing store: helping shoppers find their sizes-that-aren't-sizes, fetching the colors the talking mirror suggests, and folding everything soft and neat.";
          sound = "rustle";
          break;
        case "truck-driver":
          sound = "car";
          narration = args.mode === "auto"
            ? "Auto: the diesel truck is loaded, the route is set, and you arrive at the delivery destination automatically — the driving happens for you, smooth and safe, and the load is signed for at the other end."
            : "You climb up into the diesel truck's tall cab, turn the key — that deep diesel rumble — and drive the delivery route yourself, town to town, backing up to the dock like a pro. Delivered and signed for. Turning, stopping, backing up to the dock — each destination took about a second, and the delivery pay is on top of your $85 shift pay.";
          break;
        case "hospital-supply-manager":
          narration = "You work a hospital supply manager shift: you check every shelf, spot Tylenol and bandages running low, place the order, and restock when it arrives. Nothing runs out on your watch.";
          break;
        case "delivery-driver":
          narration = "You work a delivery shift: load the van, follow the route, and bring packages to door after door — a knock here, a doorbell there, and a lot of happy 'it's here!' from inside houses.";
          sound = "car";
          break;
        case "doctor":
          narration = "You work a doctor shift at the hospital: listening carefully to every patient, checking hearts and lungs, and sending people home reassured. Tiring, and worth it.";
          break;
        case "veterinarian":
          narration = "You work a veterinarian shift in the hospital pet area: a sneezing cat gets gentle medicine, a dog gets its shots while its person holds its paw, a bunny's ears are checked, and you tell every player plainly when their pet's next shots are due. Nothing critical today — just small animals feeling better.";
          break;
        case "nurse":
          narration = "You work a nurse shift: ward rounds, warm blankets, blood pressures, and calm voices at every bedside. Your patients rest easier because you were there.";
          break;
        case "cleaner":
          narration = "You work a cleaner shift at the hospital: every room scrubbed, every surface shining, everything safe. The whole hospital runs better because of this shift.";
          break;
        case "daycare-teacher":
          narration = "You work a daycare shift: stories with all the voices, songs at cleanup time, warm lunches, and a nap room full of small, even breathing. The little ones adore you.";
          break;
        case "janitor":
          narration = "You work a janitor shift at the hospital: halls mopped to a shine, waiting rooms tidied, every floor safe underfoot. The night staff leave you a thank-you note.";
          break;
        case "barista":
          narration = "You work a barista shift at the café: milk steaming, mochas swirling, and regulars lighting up when you remember their usual. The tips jar rings all shift.";
          sound = "rustle";
          break;
        case "baker":
          narration = "You work a baker shift: dough rising in the warm dark, croissants folding, and the first trays coming out golden just as the town wakes up. You smell wonderful all day.";
          break;
        case "librarian":
          narration = "You work a librarian shift: checking books in and out, shelving returns, and pressing the perfect recommendation into three different readers' hands. A quiet, satisfying shift.";
          break;
        case "bank-teller":
          narration = "You work a bank teller shift: accounts opened, cards issued, every number read aloud twice so nothing is ever a surprise. Customers leave trusting the bank — and you.";
          sound = "beep";
          break;
        case "music-assistant":
          narration = "You work a music shop assistant shift: polishing brass until it glows, restringing a guitar, and helping a nervous beginner pick her very first violin.";
          break;
        case "city-hall-clerk":
          narration = "You work a Job Center clerk shift: job postings pinned up, ID cards and driver's licenses issued, records filed, and every resident who came to the desk leaving with exactly what they needed.";
          break;
        default:
          narration = "You work your shift and do it well.";
      }
      return {
        narration: `${narration} Shift over — you earned $${(job.payCents / 100).toFixed(0)}. Your new balance is $${(balance / 100).toFixed(2)}. You're tired and hungry after that; food and rest will fix you up.`,
        sound,
        balanceCents: balance,
      };
    },
  }),

  finishRestaurantShift: defineAction({
    description: "Pays out a hands-on restaurant/café serving shift after the player has seated customers, taken orders, cooked, served, and run the card machine in the client sequence.",
    request: z.object({ ordersServed: z.number().int().min(1).max(12) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const job = jobById(p.currentJob);
      if (!job || job.id !== "server") {
        throw new Error("Apply for the Restaurant server job first (Jobs list at home) — then these hands-on shifts are yours.");
      }
      const pay = 4000 + args.ordersServed * 500;
      const balance = p.moneyCents + pay;
      await db
        .update(schema.player)
        .set({ moneyCents: balance, energy: clampNeed(p.energy - 20), hunger: clampNeed(p.hunger - 10) })
        .where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Serving shift complete! You served ${args.ordersServed} order${args.ordersServed === 1 ? "" : "s"}, the card machine approved every payment, and your tips were generous. You earned $${(pay / 100).toFixed(2)} — wages plus tips. Your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  adoptChild: defineAction({
    description: "Welcomes a child into the player's family (family is integrated into the city game: daycare, park and beach playdates, allowance at 12+, and home life).",
    request: z.object({
      name: z.string().trim().min(1).max(30),
      age: z.number().int().min(0).max(17),
      lookDescription: z.string().trim().max(200).optional(),
      ethnicity: z.string().trim().max(60).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.children).values({
        name: args.name, age: args.age,
        lookDescription: args.lookDescription ?? "", ethnicity: args.ethnicity ?? "",
      });
      ctx.invalidateQueries();
      return {
        narration: `Welcome to the family, ${args.name}! ${args.name} is ${args.age} year${args.age === 1 ? "" : "s"} old and is officially yours — papers signed, hugs exchanged, and a brand-new toothbrush in the bathroom. Little Snowflakes Daycare is on the map for daycare days, and the park and the beach are perfect for playdates with friends' kids.${args.age >= 12 ? ` ${args.name} is 12 or older, so you can set an allowance in Your life at home.` : ""}`,
      };
    },
  }),

  getAdoptionCandidates: defineAction({
    description: "Lists the infants, toddlers, pre-teens, and teens waiting at the Marina Family Center — adoption center, with age, looks, and ethnicity for each.",
    request: z.object({}),
    response: z.object({
      candidates: z.array(z.object({
        id: z.string(), name: z.string(), age: z.number(), group: z.string(),
        ethnicity: z.string(), look: z.string(), personality: z.string(), adopted: z.boolean(), backstory: z.string(), likes: z.string(),
      })),
    }),
    async handler(ctx) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const kids = await db.select().from(schema.children);
      const adoptedIds = new Set(kids.map((c) => c.sourceId).filter(Boolean));
      return {
        candidates: ADOPTION_CHILDREN.map((c) => ({ ...c, adopted: adoptedIds.has(c.id), likes: c.personality, backstory: `${c.name} has been loved and looked after at Marina Family Center, where the staff know ${c.name} well: ${c.personality}. ${c.name} is hoping for a family, a cozy bed, good food, and people who will cheer for every little milestone. Full description: ${c.ethnicity}, with ${c.look}.` })),
      };
    },
  }),

  adoptFromCenter: defineAction({
    description: "Adopts one of the children waiting at the Marina Family Center — adoption center (infants, toddlers, pre-teens, teens). Free; the child joins the player's family with their age, looks, and ethnicity saved.",
    request: z.object({ candidateId: z.string().trim().min(1).max(40), chosenName: z.string().trim().min(1).max(30).optional() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const candidate = ADOPTION_CHILDREN.find((c) => c.id === args.candidateId);
      if (!candidate) throw new Error("That child is not at the Marina Family Center — adoption center. Pick one from the list there.");
      const kids = await db.select().from(schema.children);
      if (kids.some((c) => c.sourceId === candidate.id)) {
        throw new Error(`${candidate.name} is already part of your family.`);
      }
      await db.insert(schema.children).values({
        name: (args.chosenName?.trim() || candidate.name), age: candidate.age,
        lookDescription: candidate.look, ethnicity: candidate.ethnicity,
        sourceId: candidate.id, whereabouts: "at home", withWhom: "", personality: candidate.personality,
        kidState: JSON.stringify({ ...kidStateOf("{}"), ageAnchorAt: Date.now(), ageAnchorAge: candidate.age }),
      });
      ctx.invalidateQueries();
      const ageText = candidate.age === 0 ? "a baby, not yet one year old" : `${candidate.age} year${candidate.age === 1 ? "" : "s"} old`;
      const chosen = args.chosenName?.trim() || candidate.name;
      return {
        narration: `Adoption day! ${chosen} is yours — ${ageText}, ${candidate.ethnicity}, with ${candidate.look}. ${chosen} is ${candidate.personality}. The Marina Family Center — adoption center staff sign the papers with you, everyone hugs, and you take ${chosen} home to ${candidate.age >= 12 ? "their new room. Since " + chosen + " is 12 or older, you can set an allowance in Your life at home, and " + chosen + " can ask you before buying things." : candidate.age <= 4 ? "a cozy home — the baby store has everything for little ones, from diapers and bottles to cribs and strollers." : "their new room, with the park and the beach ready for playdates with friends' kids."} Welcome home, ${chosen}! ${chosen} will grow one year older every real week, and asks and talks will always fit their age.`,
      };
    },
  }),

  renameChild: defineAction({
    description: "Renames your child to the name you gave them — used everywhere: stats, asks, Talk, Find my child, hungry notices, and the table.",
    request: z.object({ childId: z.number().int().positive(), name: z.string().trim().min(1).max(30) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      await db.update(schema.children).set({ name: args.name }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: `Done — your child is ${args.name} everywhere now: stats, asks, Talk to ${args.name}, Find my child in your Phone, hungry notices, and at the table. The name you gave them is the name the game uses.` };
    },
  }),

  setAllowance: defineAction({
    description: "Sets a child's weekly allowance amount. Only for children age 12 or older.",
    request: z.object({ childId: z.number().int().positive(), amountDollars: z.number().int().min(0).max(200) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      if (child.age < 12) throw new Error(`${child.name} is ${child.age} — allowance starts at age 12. Younger kids get treats and toys instead.`);
      await db.update(schema.children)
        .set({ allowanceCents: args.amountDollars * 100 })
        .where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return {
        narration: args.amountDollars === 0
          ? `${child.name}'s allowance is turned off for now. Their saved allowance money, $${(child.allowanceBalanceCents / 100).toFixed(2)}, is still theirs.`
          : `${child.name}'s allowance is set to $${args.amountDollars} a week. Tap Give allowance in Your life whenever you want to hand over this week's money — it goes into ${child.name}'s own saved balance, and ${child.name} asks you yes or no before buying things.`,
      };
    },
  }),

  giveAllowance: defineAction({
    description: "Hands over this week's allowance: moves the child's set allowance amount from the parent's money into the child's own saved balance. Age 12+ only.",
    request: z.object({ childId: z.number().int().positive() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      if (child.age < 12) throw new Error(`${child.name} is ${child.age} — allowance starts at age 12.`);
      if (child.allowanceCents <= 0) throw new Error(`Set ${child.name}'s weekly allowance first, then give it.`);
      if (p.moneyCents < child.allowanceCents) {
        throw new Error(`This week's allowance for ${child.name} is $${(child.allowanceCents / 100).toFixed(2)}, and you have $${(p.moneyCents / 100).toFixed(2)}. Work a shift or claim a quest first.`);
      }
      const balance = p.moneyCents - child.allowanceCents;
      const childBalance = child.allowanceBalanceCents + child.allowanceCents;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.update(schema.children).set({ allowanceBalanceCents: childBalance }).where(eq(schema.children.id, child.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `Allowance day! You give ${child.name} $${(child.allowanceCents / 100).toFixed(2)}. ${child.name} now has $${(childBalance / 100).toFixed(2)} saved. Your balance is $${(balance / 100).toFixed(2)}. ${child.name} will ask you yes or no before buying anything.`,
        balanceCents: balance,
      };
    },
  }),

  childShoppingRequest: defineAction({
    description: "A child age 12+ asks their parent to buy something. Creates a pending request the parent answers yes or no.",
    request: z.object({ childId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      if (child.age < 12) throw new Error(`${child.name} is ${child.age} — shopping requests start at age 12, with allowance.`);
      const pending = (await db.select().from(schema.childRequests))
        .filter((r) => r.childId === child.id && r.status === "pending");
      if (pending.length > 0) {
        throw new Error(`${child.name} is already waiting for your answer about ${pending[0]!.itemName} — $${(pending[0]!.priceCents / 100).toFixed(2)}. Answer yes or no in Your life first.`);
      }
      const wish = CHILD_SHOPPING_WISHES[Math.floor(Math.random() * CHILD_SHOPPING_WISHES.length)]!;
      await db.insert(schema.childRequests).values({
        childId: child.id, itemName: wish.itemName, priceCents: wish.priceCents,
      });
      ctx.invalidateQueries();
      return {
        narration: `${child.name} comes to you with a shopping request: "Can I please buy ${wish.itemName}? It costs $${(wish.priceCents / 100).toFixed(2)}. I have $${(child.allowanceBalanceCents / 100).toFixed(2)} saved from my allowance." Answer yes or no with the buttons in Your life — you are the parent, your word goes.`,
      };
    },
  }),

  respondShoppingRequest: defineAction({
    description: "The parent answers a child's shopping request yes or no. Yes buys it — from the child's allowance balance first, then the parent's money — and the item goes into the family's things at home.",
    request: z.object({ requestId: z.number().int().positive(), approve: z.boolean() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [req] = await db.select().from(schema.childRequests).where(eq(schema.childRequests.id, args.requestId));
      if (!req || req.status !== "pending") throw new Error("That shopping request is not waiting for an answer anymore.");
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, req.childId));
      if (!child) throw new Error("That child is not in your family.");
      // Kids system asks (Selena, 2026-12-30): park/beach/store/money/
      // real store item/activity — parent Yes/No, child remembers.
      if (req.kind && req.kind !== "buy") {
        const st = kidStateOf(child.kidState);
        if (!args.approve) {
          st.happiness = clampKid(st.happiness - 3);
          remember(st, `you said no to ${req.itemName.slice(0, 60)}`);
          await db.batch([
            db.update(schema.childRequests).set({ status: "declined" }).where(eq(schema.childRequests.id, req.id)),
            db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id)),
          ]);
          ctx.invalidateQueries();
          return { narration: `You say no, kindly: "Not this time, ${child.name}. Maybe another day." ${child.name} is disappointed for a minute, then nods and stays close. ${child.name} will remember you listened, even when the answer was no. No punishment, no fuss — just family.`, balanceCents: p.moneyCents };
        }
        let balance = p.moneyCents;
        let whereabouts = child.whereabouts;
        let withWhom = child.withWhom;
        let extra = "";
        if (req.priceCents > 0 && ["buy-item", "money", "snack", "toy", "book", "clothes", "bake", "movie", "icecream", "craft", "garden", "sport"].includes(req.kind)) {
          if (p.moneyCents < req.priceCents) throw new Error(`That costs $${(req.priceCents / 100).toFixed(2)} and you have $${(p.moneyCents / 100).toFixed(2)}. Say no for now, or earn a little more first — quests pay every day.`);
          balance = p.moneyCents - req.priceCents;
        }
        if (req.kind === "go-park") { whereabouts = "at the park"; withWhom = ""; extra = `${child.name} walks to the park, safe and excited. If other players' children are there, they will play together — check Find my child in your Phone to see who ${child.name} is with. Bring ${child.name} home anytime from home or Phone.`; }
        else if (req.kind === "go-beach") { whereabouts = "at the beach at Harbor Bay"; withWhom = ""; extra = `${child.name} heads to the beach at Harbor Bay for shells and sandcastles. If other players' children are there, they will play together — Find my child in your Phone tells you who with.`; }
        else if (req.kind === "go-store") { whereabouts = `at ${KID_SHOP_LABELS[req.placeKey] ?? req.itemName}`; withWhom = ""; extra = `${child.name} goes to ${KID_SHOP_LABELS[req.placeKey] ?? req.itemName} with your permission. Go to my child in your Phone walks you right there.`; }
        else if (req.kind === "backyard") { whereabouts = "in the backyard"; withWhom = ""; extra = `${child.name} runs outside to play in the backyard — or the balcony and park if you live in an apartment.`; }
        else if (req.kind === "buy-item") {
          extra = `You buy the ${req.itemName} for ${child.name} for $${(req.priceCents / 100).toFixed(2)}. ${child.name} holds it like treasure: "Thank you! I'll take such good care of it." It goes to ${child.name}'s room at home.`;
        } else if (req.kind === "money") {
          extra = `You give ${child.name} $${(req.priceCents / 100).toFixed(2)}. ${child.name} puts it away carefully: "Thank you! I'll be responsible." ${child.name} now has $${((child.allowanceBalanceCents + req.priceCents) / 100).toFixed(2)} saved.`;
        } else {
          extra = `${child.name} beams: "Really? Yes! Thank you!" You do it together, and it becomes one of those small perfect family memories.`;
        }
        st.happiness = clampKid(st.happiness + 7);
        remember(st, `you said yes to ${req.itemName.slice(0, 60)}`);
        const batch: BatchItem<"sqlite">[] = [
          db.update(schema.childRequests).set({ status: "approved" }).where(eq(schema.childRequests.id, req.id)),
          db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
          db.update(schema.children).set({ whereabouts, withWhom, kidState: JSON.stringify(st), ...(req.kind === "money" ? { allowanceBalanceCents: child.allowanceBalanceCents + req.priceCents } : {}) }).where(eq(schema.children.id, child.id)),
        ];
        if (req.kind === "buy-item") {
          batch.push(db.insert(schema.wardrobeItems).values({ name: `${req.itemName} — ${child.name}'s`, type: "kids' things", category: "toy", color: "", priceCents: req.priceCents, homePlace: "kids-room", placement: `${child.name}'s room` }));
        }
        await db.batch(batch as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
        ctx.invalidateQueries();
        return { narration: `You say yes! ${extra} Your balance is $${(balance / 100).toFixed(2)}.`, balanceCents: balance };
      }
      if (!args.approve) {
        await db.update(schema.childRequests).set({ status: "declined" }).where(eq(schema.childRequests.id, req.id));
        ctx.invalidateQueries();
        return {
          narration: `You say no, kindly: "Not this time, ${child.name}." ${child.name} is disappointed for a minute, then nods — saving the allowance money for something better. The $${(child.allowanceBalanceCents / 100).toFixed(2)} stays saved.`,
          balanceCents: p.moneyCents,
        };
      }
      const fromChild = Math.min(child.allowanceBalanceCents, req.priceCents);
      const fromParent = req.priceCents - fromChild;
      if (p.moneyCents < fromParent) {
        throw new Error(`${req.itemName} costs $${(req.priceCents / 100).toFixed(2)}. ${child.name} has $${(child.allowanceBalanceCents / 100).toFixed(2)} saved, so you would pay $${(fromParent / 100).toFixed(2)}, and you have $${(p.moneyCents / 100).toFixed(2)}. Say no for now, or earn a little more first.`);
      }
      const balance = p.moneyCents - fromParent;
      const childBalance = child.allowanceBalanceCents - fromChild;
      await db.batch([
        db.update(schema.childRequests).set({ status: "approved" }).where(eq(schema.childRequests.id, req.id)),
        db.update(schema.children).set({ allowanceBalanceCents: childBalance }).where(eq(schema.children.id, child.id)),
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.insert(schema.wardrobeItems).values({
          name: `${req.itemName} — ${child.name}'s`, type: "kids' things", category: "other",
          color: "", priceCents: req.priceCents,
        }),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You say yes! ${child.name} lights up: "Really? Thank you!" You buy ${req.itemName} for $${(req.priceCents / 100).toFixed(2)} — $${(fromChild / 100).toFixed(2)} from ${child.name}'s allowance savings${fromParent > 0 ? ` and $${(fromParent / 100).toFixed(2)} from you` : ""}. ${child.name} has $${(childBalance / 100).toFixed(2)} left saved, your balance is $${(balance / 100).toFixed(2)}, and the ${req.itemName} is in your things at home.`,
        balanceCents: balance,
      };
    },
  }),

  childPlaydate: defineAction({
    description: "Your child plays together with a friend's child at the park or the beach. The parent is told exactly where their child is and who they are with, and it stays saved until the child comes home.",
    request: z.object({
      childId: z.number().int().positive(),
      place: z.enum(["park", "beach"]),
      friendUsername: z.string().trim().min(1).max(40),
      friendChildName: z.string().trim().min(1).max(30),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const where = args.place === "park" ? "at the park" : "at the beach at Harbor Bay";
      const withWhom = `${args.friendChildName}, ${args.friendUsername}'s child`;
      await db.update(schema.children)
        .set({ whereabouts: where, withWhom })
        .where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      const play = args.place === "park"
        ? "They race to the swings, feed the ducks at the pond, and kick a ball across the grass while the grown-ups watch from the bench."
        : "They build sandcastles, hunt for shells along the water, and splash in the shallow waves while the grown-ups watch from the towels.";
      return {
        narration: `Playdate! ${child.name} is playing together with ${withWhom}, ${where}. ${play} So you always know: ${child.name} is ${where}, with ${withWhom}. That stays saved in Your life until you bring ${child.name} home.`,
      };
    },
  }),

  childWhereabouts: defineAction({
    description: "Tells the parent where their child is right now and who they are with.",
    request: z.object({ childId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      return {
        narration: child.withWhom
          ? `${child.name} is ${child.whereabouts}, playing with ${child.withWhom}. You know exactly where your child is and who they are with.`
          : `${child.name} is ${child.whereabouts}, with you at home. Safe and sound.`,
      };
    },
  }),

  bringChildHome: defineAction({
    description: "Brings a child home from a playdate at the park or the beach.",
    request: z.object({ childId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const was = child.withWhom ? `${child.whereabouts} with ${child.withWhom}` : child.whereabouts;
      const st = kidStateOf(child.kidState);
      const gifts = st.pendingGifts;
      let giftNote = "";
      if (gifts.length > 0) {
        st.pendingGifts = []; st.happiness = clampKid(st.happiness + 10);
        remember(st, `you left me a surprise gift: ${gifts.join(", ")}`);
        giftNote = ` Then ${child.name} walks into their room and gasps: "A surprise?! For me?" ${child.name} found ${gifts.join(", ")} waiting in their room. "Thank you, thank you! You remembered me while I was out!" Pure joy.`;
      }
      await db.update(schema.children)
        .set({ whereabouts: "at home", withWhom: "", kidState: JSON.stringify(st) })
        .where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return {
        narration: `${child.name} comes home from ${was}, full of stories. Shoes off, hands washed, home safe with you.${giftNote}`,
      };
    },
  }),

  claimSmallQuest: defineAction({
    description: "Claims one of today's three random small money quests once its real condition is met. Cooking your first meal at home holds a slot until it is done and pays once ever; the daily ones pay once a day each.",
    request: z.object({ questId: z.string().trim().min(1).max(40) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const dayIndex = Math.floor(Date.now() / 86400000);
      const done = await db.select().from(schema.completedQuests);
      const firstMealClaimed = done.some((d) => d.questId === "small-quest:first-cooked-meal");
      const todays = smallQuestsForDay(dayIndex, firstMealClaimed);
      const quest = todays.find((q) => q.id === args.questId);
      if (!quest) {
        throw new Error(`Today's three small quests are: ${todays.map((q) => q.title).join("; ")}.`);
      }
      const claimId = smallQuestClaimId(dayIndex, quest.id);
      if (done.some((d) => d.questId === claimId)) {
        throw new Error("You already claimed this small quest today — claim the other quests, and three new ones come tomorrow.");
      }
      const [wardrobe, petRows, kidRows, shellRows, seaRows] = await Promise.all([
        db.select().from(schema.wardrobeItems),
        db.select().from(schema.pets),
        db.select().from(schema.children),
        db.select().from(schema.shells),
        db.select().from(schema.seaCreatures),
      ]);
      const ready = smallQuestReady(quest.id, {
        mealsCooked: p.mealsCooked, parkVisits: p.parkVisits, beachSteps: p.beachSteps,
        knowledgeTotal: p.knowHistory + p.knowCooking + p.knowScience + p.knowMusic + p.knowGardening,
        keptShells: shellRows.filter((sh) => sh.status === "kept" || sh.status === "crafted").length,
        wardrobeCount: wardrobe.length,
        hasDebitCard: p.hasDebitCard === 1, hasJob: p.currentJob !== null,
        petCount: petRows.length, childCount: kidRows.length,
        tankCount: seaRows.filter((r) => r.location === "tank").length,
        floorDirtiness: p.floorDirtiness,
      });
      if (!ready) throw new Error(`Not yet: ${quest.description}`);
      const balance = p.moneyCents + quest.rewardCents;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.insert(schema.completedQuests).values({ questId: claimId }),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `Small quest complete: ${quest.title}! You earned $${(quest.rewardCents / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}. Check the Quests tab for today's other small quests — three new ones come tomorrow.`,
        balanceCents: balance,
      };
    },
  }),

  remodelHome: defineAction({
    description: "Remodels the player's own home — apartment or beach house: repaint the walls and put in new flooring. Furniture is moved room to room at home with placeFurniture.",
    request: z.object({
      wallColor: z.string().trim().min(1).max(60).optional(),
      flooring: z.string().trim().min(1).max(60).optional(),
      countertop: z.string().trim().min(1).max(60).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const updates: Partial<typeof schema.player.$inferInsert> = {};
      const changes: string[] = [];
      if (args.wallColor) { updates.houseWallColor = args.wallColor; changes.push(`walls repainted ${args.wallColor}`); }
      if (args.flooring) { updates.houseFlooring = args.flooring; changes.push(`the old flooring torn off and new ${args.flooring} flooring put in`); }
      if (args.countertop) { updates.houseCountertop = args.countertop; changes.push(`new ${args.countertop} countertops in the kitchen`); }
      if (changes.length === 0) throw new Error("Pick a remodel change first — a wall color, new flooring, or new countertops.");
      await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Remodel done in ${homeLabelFor(p)}: ${changes.join("; ")}. It looks and feels like a new home — and in the Remodel Home tab you can move furniture, rename rooms, and turn a bedroom into a nursery or another living room any time.`,
      };
    },
  }),

  placeHomeItem: defineAction({
    description: "Puts one owned thing where the player chooses at home: groceries to pantry, kitchen cabinets, fridge, or counter; anything to the garage (beach houses) or balcony storage unit (apartments); or back to the kitchen/closet.",
    request: z.object({
      id: z.number().int().positive(),
      place: z.enum(["kitchen", "pantry", "fridge", "freezer", "cabinets", "counter", "bathroom", "medicine-cabinet", "garage", "balcony-storage", "closet", "linen-closet", "table", "bedroom", "pot", "pan"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.id));
      if (!item) throw new Error("That thing is not in your home anymore.");
      
      if (args.place === "balcony-storage" && p.homeKind === "house") throw new Error("Your beach house has a garage for storage — put it in the garage instead.");
      const label = `${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()}`;
      const placeText: Record<string, string> = {
        kitchen: "in your kitchen, waiting to be put away",
        pantry: "on a pantry shelf",
        fridge: "in the fridge, cold and fresh",
        freezer: "in the freezer, frozen solid",
        bathroom: "in the bathroom",
        "medicine-cabinet": "in the medicine cabinet next to the bathroom door",
        cabinets: "in your kitchen cabinets",
        counter: "on the kitchen counter, ready to cook with",
        garage: "in your garage, stored safely",
        "balcony-storage": "in your balcony storage unit, stored safely",
        closet: "back in your closet",
        "linen-closet": "in your linen closet, sorted by category",
        table: "on your table, ready to eat",
        bedroom: "in your bedroom, on your bed",
        pot: "in the pot on the stove, joining everything already cooking in there",
        pan: "in the pan on the stove, joining everything already cooking in there",
      };
      await db.update(schema.wardrobeItems).set({
        homePlace: args.place === "closet" ? "" : args.place,
        equipped: args.place === "garage" || args.place === "balcony-storage" ? 0 : item.equipped,
      }).where(eq(schema.wardrobeItems.id, item.id));
      ctx.invalidateQueries();
      return { narration: `Done — the ${label} is now ${placeText[args.place]} in ${homeLabelFor(p)}.` };
    },
  }),

  sellOwnedItem: defineAction({
    description: "Resells one owned thing the player no longer wants (from storage, garage, or anywhere at home) for half its price, at least $1, so stored couches, tables, strollers, and anything else can earn money back.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.id));
      if (!item) throw new Error("That thing is not in your home anymore.");
      if (item.equipped === 1 && ["top", "bottom", "dress", "shoes", "outerwear", "accessory"].includes(item.category)) {
        throw new Error("You are wearing that right now — take it off first, then resell it.");
      }
      const label = `${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()}`;
      const resaleCents = Math.max(100, Math.floor(item.priceCents / 2));
      const balanceCents = p.moneyCents + resaleCents;
      await db.batch([
        db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, item.id)),
        db.update(schema.player).set({ moneyCents: balanceCents }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `Sold! You resold the ${label} for $${(resaleCents / 100).toFixed(2)}. Your money is now $${(balanceCents / 100).toFixed(2)}.`,
        balanceCents,
      };
    },
  }),

  remodelRoom: defineAction({
    description: "Renames a room in the player's own home and/or converts it — Bedroom 1, Bedroom 2, and so on can become a nursery, another living room, a guest room, an office, a playroom, or stay a bedroom, with any name the player chooses.",
    request: z.object({
      roomKey: z.string().trim().min(1).max(40),
      name: z.string().trim().min(1).max(60),
      kind: z.enum(["bedroom", "nursery", "living room", "guest room", "office", "playroom", "kids' room", "dining room", "kitchen", "bathroom", "removed"]),
      wallColor: z.string().trim().min(1).max(60).optional(),
      flooring: z.string().trim().min(1).max(60).optional(),
      size: z.string().trim().min(1).max(40).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const rooms = parseRoomCustomizations(p.roomCustomizations);
      rooms[args.roomKey] = { ...rooms[args.roomKey], name: args.name, kind: args.kind, ...(args.wallColor ? { wallColor: args.wallColor } : {}), ...(args.flooring ? { flooring: args.flooring } : {}), ...(args.size ? { size: args.size } : {}) };
      await db.update(schema.player).set({ roomCustomizations: JSON.stringify(rooms) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Remodel done: that room in ${homeLabelFor(p)} is now ${args.name} — a ${args.kind}, exactly how you want it. Rename it or convert it again any time in the Remodel Home tab.`,
      };
    },
  }),

  changeRoomLayout: defineAction({
    description: "Adds a room to the player's home, removes a room, or expands a room bigger, from the Remodel Home tab. Adding costs $250, expanding costs $250, removing is free; at least one bedroom always stays.",
    request: z.object({
      action: z.enum(["add", "remove", "expand"]),
      roomKey: z.string().trim().min(1).max(40).optional(),
      name: z.string().trim().min(1).max(60).optional(),
      kind: z.enum(["bedroom", "nursery", "living room", "guest room", "office", "playroom", "kids' room", "dining room"]).optional(),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const rooms = parseRoomCustomizations(p.roomCustomizations);
      const bedrooms = p.homeKind === "house" ? p.houseBedrooms : p.apartmentBedrooms;
      let balance = p.moneyCents;
      let narration = "";
      if (args.action === "add") {
        const cost = 25000;
        if (balance < cost) throw new Error(`Adding a room costs $250.00 and you have $${(balance / 100).toFixed(2)}. Work a shift or finish a quest first.`);
        balance -= cost;
        const key = `extra-${Date.now()}`;
        const name = args.name ?? "New room";
        const kind = args.kind ?? "bedroom";
        rooms[key] = { name, kind, size: "cozy" };
        narration = `Done! Your home now has a new room: ${name}, a ${kind}. It cost $250.00; your balance is $${(balance / 100).toFixed(2)}. Rename it, repaint it, or expand it any time in Remodel Home.`;
      } else if (args.action === "remove") {
        const key = args.roomKey ?? "";
        const current = rooms[key];
        const isBedroom = /^bedroom-\d+$/.test(key);
        const keptBedrooms = Array.from({ length: Math.max(1, bedrooms) }, (_, i) => `bedroom-${i + 1}`).filter((k) => rooms[k]?.kind !== "removed").length;
        if (isBedroom && keptBedrooms <= 1) throw new Error("You need at least one bedroom to sleep in, so this last bedroom stays.");
        rooms[key] = { name: current?.name ?? key, kind: "removed" };
        narration = "Done — that room is removed from your home. Everything else is just as you left it, and you can add a room again any time in Remodel Home.";
      } else {
        const key = args.roomKey ?? "";
        const cost = 25000;
        if (balance < cost) throw new Error(`Expanding a room costs $250.00 and you have $${(balance / 100).toFixed(2)}. Work a shift or finish a quest first.`);
        balance -= cost;
        const current = rooms[key] ?? { name: key, kind: "bedroom" };
        const size = current.size === "bigger" ? "huge" : "bigger";
        rooms[key] = { ...current, size };
        narration = `Done! ${current.name} is now ${size} — walls pushed out, much more room to move and decorate. It cost $250.00; your balance is $${(balance / 100).toFixed(2)}.`;
      }
      await db.update(schema.player).set({ roomCustomizations: JSON.stringify(rooms), moneyCents: balance }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration, balanceCents: balance };
    },
  }),

  adoptPet: defineAction({
    description: "Adopts a pet (cat, dog, bunny, bird, fish, or turtle). Pet-friendly apartments only; the first pet pays the $200 pet deposit, and each pet adds $50 pet rent, charged for the first month at adoption.",
    request: z.object({
      kind: z.enum(["cat", "dog", "bird", "fish", "turtle", "bunny"]),
      name: z.string().trim().min(1).max(30),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.petFriendly !== 1) {
        throw new Error("Your apartment isn't one of the pet-friendly ones. Use \"View apartments\" at home to find a pet-friendly apartment — some even have a built-in aquarium — and move there first.");
      }
      const deposit = p.petDepositPaid === 1 ? 0 : 20000;
      const firstMonthRent = 5000;
      const cost = deposit + firstMonthRent;
      if (cost > p.moneyCents) {
        throw new Error(`Adopting costs $${(cost / 100).toFixed(2)}${deposit ? " — the $200 pet deposit plus" : " —"} the first month's $50 pet rent — but you only have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      const balance = p.moneyCents - cost;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance, petDepositPaid: 1 }).where(eq(schema.player.id, p.id)),
        db.insert(schema.pets).values({ kind: args.kind, name: args.name, lastShotsAt: new Date(), nextShotsAt: new Date(Date.now() + SHOTS_EVERY_MS) }),
      ]);
      ctx.invalidateQueries();
      const kindLines: Record<string, string> = {
        cat: `${args.name} the cat inspects every room, chooses the sunniest spot, and is asleep in it within the hour. Home is officially shared now.`,
        dog: `${args.name} the dog does three joyful laps of the apartment, tail going like a metronome, then flops at your feet. Walks at the park just got much better.`,
        bird: `${args.name} the bird whistles a little tune from the new perch, and the apartment sounds more alive already.`,
        fish: "",
        turtle: `${args.name} the turtle takes one slow look around the new tank, blinks, and settles in like royalty. In no hurry, ever.`,
        bunny: `${args.name} the bunny explores the apartment in happy hops — boing, boing — finds the softest corner, and flops down with those long ears spread out. Home is officially shared now.`,
      };
      const fishLine = p.hasAquarium === 1
        ? `${args.name} the fish glides into your big built-in aquarium like it was always home — through the plants, around the little castle, pure grace.`
        : `${args.name} the fish circles the new tank twice, approves of the plants, and settles in to watch the room from behind the glass.`;
      const line = args.kind === "fish" ? fishLine : (kindLines[args.kind] ?? "");
      return {
        narration: `${line} ${deposit ? "You paid the $200 pet deposit and " : "You paid "}the first month's $50 pet rent — pet rent is $50 a month after that. Your new balance is $${(balance / 100).toFixed(2)}. ${args.name}'s shots are up to date; the next shots are due in 30 days, and the game will tell you when the day comes. If ${args.name} ever gets a minor illness like sneezing, take them to the hospital pet area — the veterinarian there treats sick animals.`,
        balanceCents: balance,
      };
    },
  }),

  adoptPetFromCuddly: defineAction({
    description: "Adopts one of the pets waiting at the pet shop (cat, dog, bunny, bird, fish, or turtle) under the name the player chooses. Pet-friendly apartments only; charges the pet's adoption price plus, for the first pet, the $200 pet deposit, and the first month's $50 pet rent. The pet joins the same saved pets list as home adoption.",
    request: z.object({
      petId: z.enum(["tabby-kitten", "calm-adult-cat", "maine-coon-cat", "siamese-cat", "persian-cat", "ragdoll-cat", "happy-puppy", "gentle-adult-dog", "labrador-puppy", "golden-retriever", "french-bulldog", "dachshund", "cheerful-budgie", "sweet-cockatiel", "canary", "lovebird", "zebra-finch", "goldfish", "angelfish", "betta-fish", "guppy", "neon-tetra", "cory-catfish", "baby-turtle", "wise-turtle", "floppy-bunny", "tiny-bunny"]),
      name: z.string().trim().min(1).max(30),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const pet = CUDDLY_PETS.find((c) => c.id === args.petId);
      if (!pet) throw new Error("That pet isn't at the pet shop right now.");
      if (p.petFriendly !== 1) {
        throw new Error("Your apartment isn't one of the pet-friendly ones, so the pet shop can't send a pet home with you yet. Visit the Harbor Leasing — leasing office to view pet-friendly apartments — some even have a built-in aquarium — and move first. The pets will wait for you.");
      }
      const deposit = p.petDepositPaid === 1 ? 0 : 20000;
      const firstMonthRent = 5000;
      const cost = pet.priceCents + deposit + firstMonthRent;
      if (cost > p.moneyCents) {
        throw new Error(`Adopting the ${pet.label} costs $${(cost / 100).toFixed(2)} in all — the $${(pet.priceCents / 100).toFixed(2)} adoption price${deposit ? ", the $200 pet deposit," : ""} and the first month's $50 pet rent — but you only have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      const balance = p.moneyCents - cost;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance, petDepositPaid: 1 }).where(eq(schema.player.id, p.id)),
        db.insert(schema.pets).values({ kind: pet.kind, name: args.name, lastShotsAt: new Date(), nextShotsAt: new Date(Date.now() + SHOTS_EVERY_MS) }),
      ]);
      ctx.invalidateQueries();
      const homeLines: Record<string, string> = {
        cat: `${args.name} the cat rides home in the carrier, inspects every room, chooses the sunniest spot, and is asleep in it within the hour.`,
        dog: `${args.name} the dog trots home beside you, tail going like a metronome, does three joyful laps of the apartment, then flops at your feet. Walks at the park just got much better.`,
        bird: `${args.name} the bird settles onto the perch at home and whistles a little tune. The apartment sounds more alive already.`,
        fish: p.hasAquarium === 1
          ? `${args.name} the fish glides into your big built-in aquarium like it was always home — through the plants, around the little castle, pure grace.`
          : `${args.name} the fish circles the tank twice, approves of the plants, and settles in to watch the room from behind the glass.`,
        turtle: `${args.name} the turtle takes one slow look around the new habitat, blinks, and settles onto the basking rock like royalty. In no hurry, ever.`,
        bunny: `${args.name} the bunny rides home, then explores in happy hops — boing, boing — around every room before flopping down in the softest spot, ears spread out like a little rug.`,
      };
      const line = homeLines[pet.kind] ?? "";
      return {
        narration: `You adopted the ${pet.label} from the pet shop, and named them ${args.name}. ${line} You paid $${(cost / 100).toFixed(2)} in all: the $${(pet.priceCents / 100).toFixed(2)} adoption price${deposit ? ", the $200 pet deposit," : ""} and the first month's $50 pet rent. Pet rent is $50 a month after that. Your new balance is $${(balance / 100).toFixed(2)}. ${args.name} is in your pets list at home now — and the pet shop has the food, beds, bowls, and toys ${args.name} needs, in the shelves below.`,
        balanceCents: balance,
      };
    },
  }),

  hospitalPetCare: defineAction({
    description: "Takes one of the player's pets to the hospital pet area: the veterinarian treats a minor illness like sneezing (never anything critical) for $25, or gives shots/vaccinations for $20 when they are due and sets the next due day 30 days out. The game tells the player when shots are due.",
    request: z.object({
      petId: z.number().int().positive(),
      care: z.enum(["treatment", "shots"]),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [pet] = await db.select().from(schema.pets).where(eq(schema.pets.id, args.petId));
      if (!pet) throw new Error("That pet isn't with you right now.");
      const health = petHealthFor(pet);
      if (args.care === "shots" && !health.shotsDue) {
        return {
          narration: `The veterinarian in the hospital pet area checks ${pet.name} over and smiles: "${pet.name}'s shots are not due yet. ${health.healthText} No charge today — we'll tell you when the day comes."`,
          balanceCents: p.moneyCents,
        };
      }
      const feeCents = args.care === "shots" ? 2000 : 2500;
      if (feeCents > p.moneyCents) {
        throw new Error(`That costs $${(feeCents / 100).toFixed(2)} at the hospital pet area, but you only have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      const balance = p.moneyCents - feeCents;
      if (args.care === "shots") {
        await db.batch([
          db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
          db.update(schema.pets).set({
            lastShotsAt: new Date(),
            nextShotsAt: new Date(Date.now() + SHOTS_EVERY_MS),
          }).where(eq(schema.pets.id, pet.id)),
        ]);
        ctx.invalidateQueries();
        return {
          narration: `In the hospital pet area, the veterinarian gives ${pet.name} the ${pet.kind} their shots — quick, gentle, and over before ${pet.name} even decides to mind. Vaccinations done. The next shots are due in 30 days, and the game will tell you when the day comes. You paid $${(feeCents / 100).toFixed(2)}; your new balance is $${(balance / 100).toFixed(2)}.`,
          balanceCents: balance,
        };
      }
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.update(schema.pets).set({ illness: null, lastTreatedAt: new Date() }).where(eq(schema.pets.id, pet.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: health.illness
          ? `In the hospital pet area, the veterinarian listens to ${pet.name} the ${pet.kind}, who is ${health.illness}. "A minor illness — nothing critical," the veterinarian says, and gives gentle medicine and a warm blanket to rest in. ${pet.name} is already feeling better. You paid $${(feeCents / 100).toFixed(2)}; your new balance is $${(balance / 100).toFixed(2)}. ${health.shotsDue ? `And since you're here: ${pet.name}'s shots are due now — the Get shots button right here will do them.` : ""}`
          : `In the hospital pet area, the veterinarian gives ${pet.name} the ${pet.kind} a full checkup: ears, heart, tummy, all good. "${pet.name} is healthy today — nothing to treat," the veterinarian says. You paid $${(feeCents / 100).toFixed(2)} for the checkup; your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  viewApartments: defineAction({
    description: "Lists apartments currently available in the one Marina Coast complex, with full descriptions (tier, floor, size, rent, pet-friendly, built-in aquarium) so players can view before renting.",
    request: z.object({}),
    response: z.object({
      units: z.array(z.object({
        key: z.string(), tier: z.enum(["basic", "luxury"]), bedrooms: z.number(), bathrooms: z.number(),
        floor: z.number(), sqft: z.number(), rentCents: z.number(), petFriendly: z.boolean(),
        hasAquarium: z.boolean(), description: z.string(),
      })),
    }),
    async handler(ctx) {
      await requirePlayer(ctx);
      const raw = [
        { key: "b1", tier: "basic" as const, bedrooms: 1, bathrooms: 1, floor: 1, sqft: 840, petFriendly: false, hasAquarium: false },
        { key: "b2", tier: "basic" as const, bedrooms: 2, bathrooms: 2, floor: 2, sqft: 960, petFriendly: true, hasAquarium: false },
        { key: "b3", tier: "basic" as const, bedrooms: 3, bathrooms: 2, floor: 2, sqft: 1080, petFriendly: true, hasAquarium: true },
        { key: "l1", tier: "luxury" as const, bedrooms: 1, bathrooms: 1, floor: 3, sqft: 1050, petFriendly: false, hasAquarium: false },
        { key: "l2", tier: "luxury" as const, bedrooms: 2, bathrooms: 2, floor: 4, sqft: 1290, petFriendly: true, hasAquarium: true },
        { key: "l3", tier: "luxury" as const, bedrooms: 3, bathrooms: 2, floor: 3, sqft: 1440, petFriendly: true, hasAquarium: false },
      ];
      return {
        units: raw.map((u) => ({
          ...u,
          rentCents: u.tier === "basic" ? 80000 + (u.bedrooms - 1) * 10000 : 110000 + (u.bedrooms - 1) * 10000,
          description: apartmentDescriptionFor({
            apartmentTier: u.tier, apartmentBedrooms: u.bedrooms, apartmentBathrooms: u.bathrooms,
            apartmentFloor: u.floor, apartmentSqft: u.sqft,
            rentCents: u.tier === "basic" ? 80000 + (u.bedrooms - 1) * 10000 : 110000 + (u.bedrooms - 1) * 10000,
            firstMonthFree: 0, petFriendly: u.petFriendly ? 1 : 0, hasAquarium: u.hasAquarium ? 1 : 0,
          }),
        })),
      };
    },
  }),

  switchApartment: defineAction({
    description: "Moves the player into one of the viewed available apartments in the complex, putting down a simple deposit equal to one month's rent.",
    request: z.object({ unitKey: z.enum(["b1", "b2", "b3", "l1", "l2", "l3"]) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const units: Record<string, { tier: "basic" | "luxury"; bedrooms: number; bathrooms: number; floor: number; sqft: number; petFriendly: number; hasAquarium: number }> = {
        b1: { tier: "basic", bedrooms: 1, bathrooms: 1, floor: 1, sqft: 840, petFriendly: 0, hasAquarium: 0 },
        b2: { tier: "basic", bedrooms: 2, bathrooms: 2, floor: 2, sqft: 960, petFriendly: 1, hasAquarium: 0 },
        b3: { tier: "basic", bedrooms: 3, bathrooms: 2, floor: 2, sqft: 1080, petFriendly: 1, hasAquarium: 1 },
        l1: { tier: "luxury", bedrooms: 1, bathrooms: 1, floor: 3, sqft: 1050, petFriendly: 0, hasAquarium: 0 },
        l2: { tier: "luxury", bedrooms: 2, bathrooms: 2, floor: 4, sqft: 1290, petFriendly: 1, hasAquarium: 1 },
        l3: { tier: "luxury", bedrooms: 3, bathrooms: 2, floor: 3, sqft: 1440, petFriendly: 1, hasAquarium: 0 },
      };
      const u = units[args.unitKey];
      if (!u) throw new Error("That apartment isn't available.");
      const rentCents = u.tier === "basic" ? 80000 + (u.bedrooms - 1) * 10000 : 110000 + (u.bedrooms - 1) * 10000;
      // Simple and fun, never complicated: the deposit is exactly one
      // month's rent, one tap, done.
      const deposit = rentCents;
      if (deposit > p.moneyCents) {
        throw new Error(`Moving in takes a $${(deposit / 100).toFixed(0)} deposit — one month's rent — and you have $${(p.moneyCents / 100).toFixed(2)}. The leasing office is happy to hold the apartment while you earn a little.`);
      }
      const balance = p.moneyCents - deposit;
      await db.update(schema.player).set({
        apartmentTier: u.tier, apartmentBedrooms: u.bedrooms, apartmentBathrooms: u.bathrooms,
        apartmentFloor: u.floor, apartmentSqft: u.sqft, rentCents, moneyCents: balance,
        petFriendly: u.petFriendly, hasAquarium: u.hasAquarium,
      }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `You've moved! You put down the $${(deposit / 100).toFixed(0)} deposit — one month's rent, simple as that — and the leasing office hands you a fresh set of keys plus a key card backup for your new ${u.tier} apartment on floor ${u.floor} — ${u.bedrooms} bedroom${u.bedrooms === 1 ? "" : "s"}, ${u.sqft} square feet, $${(rentCents / 100).toFixed(0)} a month.${u.hasAquarium ? " And yes — the big built-in aquarium is really there, glowing softly in the living room." : ""} Everything you own came with you. Your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  payRent: defineAction({
    description: "Pays one month of rent at the leasing office (plus $50 pet rent per pet). The first month is free: paying then simply starts the free month and charges nothing.",
    request: z.object({}),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.firstMonthFree === 1) {
        await db.update(schema.player).set({ firstMonthFree: 0 }).where(eq(schema.player.id, p.id));
        ctx.invalidateQueries();
        return {
          narration: `Good news from the leasing office: your first month is FREE — that's the house rule for everyone who moves in. This visit just starts your free month; you paid $0. Next month, rent is $${(p.rentCents / 100).toFixed(0)}. Enjoy settling in!`,
          balanceCents: p.moneyCents,
        };
      }
      const petRows = await db.select().from(schema.pets);
      const petRent = petRows.length * 5000;
      const total = p.rentCents + petRent;
      if (total > p.moneyCents) {
        throw new Error(`Rent is $${(total / 100).toFixed(2)} this month${petRent ? ` — $${(p.rentCents / 100).toFixed(0)} rent plus $${(petRent / 100).toFixed(0)} pet rent` : ""} — and you have $${(p.moneyCents / 100).toFixed(2)}. The leasing office says: no panic, no penalties in Marina Coast — earn a little and come back.`);
      }
      const balance = p.moneyCents - total;
      await db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Rent paid — $${(total / 100).toFixed(2)}${petRent ? `, including $${(petRent / 100).toFixed(0)} pet rent for your ${petRows.length} pet${petRows.length === 1 ? "" : "s"}` : ""}. The leasing office stamps your receipt with a little snowflake. Your new balance is $${(balance / 100).toFixed(2)}. Home sweet home, all square for another month.`,
        balanceCents: balance,
      };
    },
  }),

  eatFood: defineAction({
    description: "Eats one ready-to-eat food by itself — a single fruit, crackers, a cookie, yogurt, candy, and things like that. The food is used up and hunger improves a little.",
    request: z.object({ foodItemId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.foodItemId));
      if (!item) throw new Error("That food isn't in your things at home anymore.");
      if (item.category !== "food") throw new Error("That's not food you can eat by itself.");
      await db.batch([
        db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, item.id)),
        db.update(schema.player).set({ hunger: clampNeed(p.hunger + 25) }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return { narration: `You eat the ${item.name.toLowerCase()} by itself, bite by bite — eight bites, all finished. Throw trash away is in the kitchen if you want to clean your spot.` };
    },
  }),

  cookMeal: defineAction({
    description: "Cooks a meal at home from a food item the player bought (groceries in their things at home). The food is used up, hunger is restored, and the meal counts toward the cook-a-meal quest.",
    request: z.object({ foodItemId: z.number().int().positive() }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.foodItemId));
      if (!item) throw new Error("That food isn't in your things at home anymore.");
      if (item.category !== "food") throw new Error("That's not food — pick something from your groceries to cook.");
      await db.batch([
        db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, item.id)),
        db.update(schema.player).set({
          hunger: clampNeed(p.hunger + 50),
          mealsCooked: p.mealsCooked + 1,
          knowCooking: p.knowCooking + 1,
          floorDirtiness: clampNeed(p.floorDirtiness + 3),
        }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You cook a meal with the ${item.name.toLowerCase()} ${p.apartmentTier === "luxury" ? "in your big kitchen with the marble counters" : "in your kitchen"}: things sizzle, steam curls up smelling wonderful, and you sit down to a real home-cooked meal. You feel properly fed. That's meal number ${p.mealsCooked + 1} you've cooked at home.`,
        sound: soundForFood(item.name),
      };
    },
  }),

  readBook: defineAction({
    description: "Reads a book on a topic (history, cooking, science, music, or gardening): teaches the next real fact from that subject the player hasn't learned yet, saves it, and raises that knowledge by one.",
    request: z.object({
      topic: z.string().trim().min(1).max(40),
      source: z.enum(["library", "book"]).optional(),
    }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const BOOKS: Record<string, { title: string; authorNote: string; facts: string[] }> = {
        history: {
          title: "Turning Points: A History of the World in Small Moments",
          authorNote: "a sturdy hardcover with maps you can feel out in raised lines",
          facts: [
            "In 1969, Apollo 11 landed on the Moon, and Neil Armstrong and Buzz Aldrin walked on its surface while Michael Collins orbited above.",
            "The Great Wall of China was built and rebuilt over many centuries to guard China's northern border; all its branches together stretch over 13,000 miles.",
            "In 1440s Germany, Johannes Gutenberg's printing press with movable type made books cheap enough for ordinary people to own for the first time.",
            "The ancient Olympic Games began in Greece in 776 BC and were held for nearly 12 centuries before being revived in Athens in 1896.",
            "In 1928, Alexander Fleming noticed a mold killing bacteria in his lab — the accident that led to penicillin, the first widely used antibiotic.",
            "The first lighthouse was the Pharos of Alexandria in Egypt, built around 280 BC; it stood over 330 feet tall and guided ships for more than a thousand years.",
            "In 1869, the transcontinental railroad joined the east and west coasts of the United States, cutting a journey of months down to about a week.",
            "Ancient Romans built concrete harbors that have survived two thousand years of seawater — seawater actually makes their concrete stronger over time.",
            "In 1903, the Wright brothers made the first powered airplane flight at Kitty Hawk; it lasted only 12 seconds and went 120 feet.",
            "The Berlin Wall fell in 1989, reuniting a city that had been divided for 28 years.",
            "Paper money was first used in China over a thousand years ago, during the Song dynasty.",
            "In 1960, Sirimavo Bandaranaike of Ceylon, now Sri Lanka, became the world's first woman prime minister.",
            "The Panama Canal opened in 1914 and lets ships cross between the Atlantic and Pacific oceans in about ten hours instead of sailing around South America.",
          ],
        },
        cooking: {
          title: "The Patient Cook: Technique Before Recipes",
          authorNote: "a hardcover cookbook with flour still dusted on its spine",
          facts: [
            "A hot pan matters: food starts to brown through the Maillard reaction around 285 degrees Fahrenheit, and that browning is where much of a dish's deep flavor comes from.",
            "Salting pasta water doesn't stop the pasta sticking — stirring in the first minute does. The salt is there to season the pasta from the inside.",
            "Carryover cooking is real: a roast keeps rising about 5 to 10 degrees after it leaves the oven, which is why resting meat stays juicier.",
            "Baking powder and baking soda are not twins: soda needs an acid like buttermilk or lemon to rise, while powder carries its own acid and only needs liquid and heat.",
            "Resting pancake batter for ten minutes lets the flour drink up the liquid, so the pancakes cook up fluffier and more tender.",
            "A pinch of salt in sweet recipes does not make them salty — it makes chocolate taste more chocolatey and caramel taste deeper.",
            "Eggs at room temperature whip up bigger and mix into batter more smoothly than eggs straight from the fridge.",
            "Cutting an onion chills its bite: refrigerating an onion for thirty minutes before chopping means fewer tears.",
            "Honey and sugar are not interchangeable cup for cup — honey is sweeter and wetter, so recipes using it need a little less liquid.",
            "Toasting spices in a dry pan for thirty seconds wakes up their oils and makes the whole dish smell richer.",
            "The water in a cucumber is about 96 percent of its weight, which is why cucumbers cool you down on a hot day.",
            "A dull knife is more dangerous than a sharp one: it slips off food instead of biting in, and slipping is how cuts happen.",
          ],
        },
        science: {
          title: "The Curious Universe: Science for Wonderers",
          authorNote: "a hardcover with a raised star chart on the cover",
          facts: [
            "Honey never truly spoils: archaeologists have tasted honey from ancient Egyptian tombs over 3,000 years old and found it still edible, because honey holds almost no water for microbes to live in.",
            "Octopuses have three hearts and blue blood — two hearts pump blood to the gills, and the third pumps it to the body.",
            "A day on Venus is longer than a year on Venus: Venus rotates so slowly that it spins once in about 243 Earth days but orbits the Sun in about 225.",
            "Hot water can sometimes freeze faster than cold water — a puzzle called the Mpemba effect, first described in modern times by a Tanzanian schoolboy in 1963.",
            "Bananas are slightly radioactive because they contain potassium, and a tiny fraction of all potassium is a radioactive form — harmless, but real.",
            "Sea otters hold hands while they sleep so the current does not carry them away from each other.",
            "Sound travels about four times faster in water than in air, which is why whales can call to each other across whole oceans.",
            "Your body makes about 25 million new cells every second, replacing old ones all day and night.",
            "The footprints Apollo astronauts left on the Moon will likely stay there for millions of years, because the Moon has almost no wind or water to erase them.",
            "A bolt of lightning is about five times hotter than the surface of the Sun.",
            "Wombat droppings are cube-shaped, which stops them rolling away and helps wombats mark their territory.",
            "There are more possible ways to shuffle a deck of 52 cards than there are atoms on Earth.",
          ],
        },
        music: {
          title: "Listening Deeply: How Music Works",
          authorNote: "a hardcover with a staff of raised notes across the cover",
          facts: [
            "A piano has 88 keys — 52 white and 36 black — and over 200 strings, which together hold tension like a small car hanging from the frame.",
            "The saxophone is made of brass but belongs to the woodwind family, because its sound comes from a single wooden reed, not the metal.",
            "Beethoven composed some of his most famous music, including the Ninth Symphony, after he had lost almost all of his hearing.",
            "In an orchestra, everyone tunes to the oboe's A — its tone is steady and carries clearly through the whole hall.",
            "The longest piano piece ever written, by Erik Satie, repeats one short theme 840 times and can take over eighteen hours to play.",
            "A violin is made of more than seventy separate pieces of wood, glued together with almost no screws or nails.",
            "The human voice is the oldest instrument: people were singing together long before anyone built a drum or a flute.",
            "In a choir, singers standing in a circle blend better because everyone can hear everyone else equally.",
            "The word orchestra comes from Greek and meant the dancing place in front of the stage in ancient theaters.",
            "A grand piano's lid opens toward the audience to throw the sound out into the hall like a giant seashell.",
            "Church bells were once rung to warn of storms, call people to work, and mark the hours — a whole town ran on bell time.",
            "The ukulele's name means jumping flea in Hawaiian, said to describe how fast a player's fingers move.",
          ],
        },
        gardening: {
          title: "The Year-Round Garden: A Practical Companion",
          authorNote: "a hardcover that smells faintly of rain and soil",
          facts: [
            "Tomatoes and basil are true companions: planted together, basil is said to improve the tomatoes' flavor and help turn away some pests — and they end up together in the kitchen anyway.",
            "Most vegetables want at least an inch of water a week, and watering deeply in the morning beats a daily sprinkle: deep roots follow deep water.",
            "Garlic is planted in the fall, not the spring — each clove needs weeks of cold underground before it will split into a full new bulb by summer.",
            "Earthworms are a gardener's livestock: a single worm can eat its own weight in soil and leaves each day, leaving behind castings that feed plants.",
            "Marigolds planted beside vegetables help turn away some garden pests with their strong scent, and their flowers bring in helpful bees.",
            "A sunflower head is not one flower but hundreds of tiny flowers packed together, each one able to make a seed.",
            "Coffee grounds and crushed eggshells around plants can discourage slugs, who dislike crawling over sharp, dry grit.",
            "Herbs like mint spread so eagerly that gardeners plant mint in its own pot, or it will take over the whole bed.",
            "The best time to pick most herbs is in the morning, after the dew dries but before the sun cooks off their fragrant oils.",
            "Beans and peas feed the soil: their roots host bacteria that pull nitrogen from the air and leave it in the ground for the next crop.",
            "A pumpkin is a fruit, botanically — so are cucumbers, peppers, and tomatoes, because they all grow from a flower and carry seeds.",
            "Mulch is a garden blanket: a layer of straw or bark keeps soil moist, blocks weeds, and feeds the soil as it breaks down.",
          ],
        },
      };
      const EXTRA: Record<string,[string[],string[]]> = {
        ocean:[["The ocean covers about 71 percent of Earth's surface.","The Mariana Trench is the deepest ocean trench, nearly 7 miles down.","Sea turtles navigate using Earth's magnetic field."],["Blue whales are the largest animals known to have lived.","Coral reefs support about a quarter of ocean species.","Octopus blood is blue because it uses copper-based hemocyanin."]],
        space:[["The Moon is drifting away from Earth about 1.5 inches a year.","A year on Mercury is 88 Earth days.","Neutron stars can spin hundreds of times a second."],["Jupiter's Great Red Spot is a storm wider than Earth.","Light from the Sun takes about 8 minutes to reach Earth.","Saturn would float in a big enough bathtub because it is less dense than water."]],
        animals:[["A group of flamingos is called a flamboyance.","Cows have best friends and get stressed when separated.","Sea otters hold hands while sleeping."],["Axolotls can regrow parts of their heart and brain.","A snail can sleep for up to three years.","Reindeer eyes change color with the seasons."]],
        art:[["The Mona Lisa has no visible eyebrows or eyelashes.","Van Gogh sold only one painting in his lifetime.","The color blue was once made from crushed lapis lazuli and cost more than gold."],["Leonardo da Vinci wrote notes in mirror writing.","The Great Wave is a woodblock print, not a painting.","Ancient cave paintings are over 40,000 years old."]],
        geography:[["Russia spans eleven time zones.","The Sahara is almost as large as the United States.","Mount Everest grows about 4 millimeters a year."],["Canada has more lakes than the rest of the world combined.","The Nile and Amazon debate which river is longest.","Iceland is splitting apart along tectonic plates."]],
        weather:[["A lightning bolt is five times hotter than the Sun's surface.","Raindrops are shaped more like hamburger buns than teardrops.","The highest recorded temperature was 134 degrees Fahrenheit in Death Valley."],["Snowflakes always have six sides.","A hurricane releases energy equal to many atomic bombs.","Fog is a cloud that touches the ground."]],
        inventions:[["The first computer programmer was Ada Lovelace in the 1840s.","Bubble wrap was originally invented as wallpaper.","The microwave oven was discovered after a chocolate bar melted near radar equipment."],["Velcro was inspired by burrs stuck to a dog's fur.","The first airplane flight lasted 12 seconds.","Penicillin was discovered from mold in 1928."]],
        sports:[["The Olympic rings represent inhabited continents.","A marathon is 26.2 miles because of a royal viewing box in 1908.","Table tennis balls can travel over 60 miles per hour."],["Golf balls have dimples to fly farther.","The first World Cup was held in Uruguay in 1930.","A baseball has exactly 108 stitches."]],
        fashion:[["High heels were originally worn by men, including Persian cavalry.","Jeans were invented for miners in 1873.","The little black dress was popularized by Coco Chanel in 1926."],["Buttons were decorative for centuries before buttonholes.","Silk comes from silkworm cocoons.","Sneakers got their name because rubber soles are quiet."]],
        plants:[["Bamboo can grow almost a meter in a day.","Some plants communicate through underground fungal networks.","The oldest living tree is over 4,800 years old."],["Sunflowers track the sun when young.","A strawberry is not a botanical berry, but a banana is.","Trees can recognize their own offspring through roots."]],
        "human body":[["Your nose can remember 50,000 different scents.","Bones are about five times stronger than steel of the same density.","Your heart beats about 100,000 times a day."],["Taste buds are replaced every 10 to 14 days.","Humans share about 60 percent of DNA with bananas.","Your brain generates about 20 watts of electrical power."]],
        cars:[["The first speeding ticket was for going 8 miles per hour.","The average car has about 30,000 parts.","Windshield wipers were invented by Mary Anderson in 1903."],["The world's first traffic light was installed in London in 1868.","A Formula 1 car can go from 0 to 100 and back to 0 in about 4 seconds.","The best-selling car model ever is the Toyota Corolla."]],
        movies:[["The first feature-length animated film was Snow White in 1937.","The Wilhelm scream is a stock sound used in hundreds of films.","Psycho was the first film to show a toilet flushing."],["Toy Story was the first fully computer-animated feature film.","The longest film ever made runs over 35 days.","Jaws' shark was nicknamed Bruce."]],
        languages:[["There are over 7,000 languages spoken today.","The word for tea traveled as cha by land and tea by sea.","Hawaiian has only 13 letters in its alphabet."],["Spanish is the second most spoken native language.","Some languages have no word for left or right, using compass directions instead.","English borrows words from over 350 languages."]],
        holidays:[["Christmas trees were popularized in England by Prince Albert.","Halloween comes from the ancient Celtic festival Samhain.","Thanksgiving leftovers inspired the first TV dinners."],["New Year is celebrated at different dates in many cultures.","Valentine cards are second only to Christmas cards.","Diwali is known as the festival of lights."]],
        "famous people":[["Marie Curie won Nobel Prizes in two different sciences.","Leonardo da Vinci was left-handed and wrote backwards.","Amelia Earhart was the first woman to fly solo across the Atlantic."],["Einstein failed his first university entrance exam.","Frida Kahlo painted many self-portraits while recovering from injury.","Beethoven composed while deaf."]],
        baking:[["Baking soda needs acid to rise; baking powder has its own.","Room-temperature butter creams better with sugar.","Resting cookie dough deepens flavor."],["Yeast is a living fungus that makes bread rise.","Sourdough starters can live for decades.","A pinch of salt makes chocolate taste more chocolatey."]],
        pets:[["Dogs can smell about 40 times better than humans.","Cats sleep 12 to 16 hours a day.","Goldfish can remember things for months."],["Rabbits' teeth never stop growing.","Parrots can live over 50 years.","A dog's nose print is unique, like a fingerprint."]],
        literature:[["The first novel is often said to be The Tale of Genji, written in 11th-century Japan.","Shakespeare invented over 1,700 English words.","The longest sentence in literature runs over 800 words."],["Alice in Wonderland was written by a mathematician.","Banned books include classics like To Kill a Mockingbird.","The word robot comes from a Czech play in 1920."]],
      };
      for (const [t,[lib,bookFacts]] of Object.entries(EXTRA)) {
        const src = args.source ?? "library";
        const extra = EXTRA_FACTS[t] ?? [[],[]];
        if (t === args.topic) BOOKS[t] = { title: src === "book" ? `Your own book about ${t}` : `Library book about ${t}`, authorNote: src === "book" ? "from your bookshelf at home" : "from the library shelves", facts: src === "book" ? [...bookFacts, ...extra[1]] : [...lib, ...extra[0]] };
      }
      // Library vs bought-book facts are DIFFERENT pools for classic subjects too.
      if ((args.source ?? "library") === "book" && BOOKS[args.topic] && CLASSIC_BOOK_FACTS[args.topic]) {
        const b = BOOKS[args.topic]!; BOOKS[args.topic] = { ...b, title: `Your own book: ${b.title}`, authorNote: "from your bookshelf at home", facts: CLASSIC_BOOK_FACTS[args.topic]! };
      }
      const book = BOOKS[args.topic];
      if (!book) throw new Error("That shelf is empty right now.");
      const learned = await db.select().from(schema.learnedFacts).where(eq(schema.learnedFacts.topic, args.topic));
      const learnedIds = new Set(learned.map((f) => f.id));
      const srcKey = `${args.topic}-${args.source ?? "library"}`; const nextIndex = book.facts.findIndex((_, i) => !learnedIds.has(`${srcKey}-${i}`));
      const col = ({ history: "knowHistory", cooking: "knowCooking", science: "knowScience", music: "knowMusic", gardening: "knowGardening" } as Record<string,string>)[args.topic] as "knowHistory" | "knowCooking" | "knowScience" | "knowMusic" | "knowGardening" | undefined ?? "knowScience";
      const current = p[col];
      // Intelligence is per subject: count of facts learned in THIS subject.
      const subjectLevel = learned.length;
      if (nextIndex === -1) {
        // Endless: cycle the pool, never the same fact twice in a row.
        const idx = book.facts.length > 1 ? subjectLevel % book.facts.length : 0;
        await db.update(schema.player).set({ [col]: current + 1 }).where(eq(schema.player.id, p.id));
        ctx.invalidateQueries();
        return {
          narration: `You settle in with "${book.title}" — ${book.authorNote}. Here's something you learn: ${book.facts[idx]} Your ${args.topic} intelligence grows to ${subjectLevel + 1}. Reading is endless — keep going and you keep learning.`,
          sound: "book",
        };
      }
      const fact = book.facts[nextIndex] ?? "";
      await db.batch([
        db.insert(schema.learnedFacts).values({ id: `${srcKey}-${nextIndex}`, topic: args.topic, text: fact }),
        db.update(schema.player).set({ [col]: current + 1 }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You settle in with "${book.title}" — ${book.authorNote}. Here's something you learn: ${fact} Your ${args.topic} intelligence grows to ${subjectLevel + 1}, and the fact is saved in Your life, under Your knowledge.`,
        sound: "book",
      };
    },
  }),

  getDeliveryCatalog: defineAction({
    description: "Real catalog for one shop in the Phone delivery app — the same items, prices, and colors as shopping in that shop. All 24 shops, including Wonder Toys — toy store.",
    request: z.object({ shop: z.enum(DELIVERY_SHOPS) }),
    response: z.object({ items: z.array(z.object({ key: z.string(), name: z.string(), type: z.string(), category: z.enum(CATEGORIES), priceCents: z.number(), colors: z.array(z.string()), detail: z.string() })) }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      return { items: deliveryCatalogFor(args.shop, p.season) };
    },
  }),
  eveningOrder: defineAction({
    description: "Phone delivery app order for YOURSELF from any shop's real catalog: pay the real total, a worker is offered it first, and if nobody accepts in 30 seconds a courier still delivers it to YOU. Your items are put away where they belong (kitchen cabinets, pantry, fridge, freezer, bathroom, medicine cabinet, bookshelf, garage) with narration. The mailbox is only for drop-offs to someone else.",
    request: z.object({
      shop: z.enum(DELIVERY_SHOPS), shopLabel: z.string().min(1).max(80),
      items: z.array(z.object({ name: z.string().min(1).max(200), qty: z.number().int().min(1).max(12), color: z.string().max(80).optional() })).min(1).max(24),
      autoPutAway: z.boolean().optional(),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), totalCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const catalog = deliveryCatalogFor(args.shop, p.season);
      const resolved = args.items.map((want) => {
        const item = catalog.find((c) => c.name.toLowerCase() === want.name.toLowerCase());
        if (!item) throw new Error(`"${want.name}" is not in ${args.shopLabel}'s real catalog right now. Pick from the list in the delivery app.`);
        return { item, qty: want.qty, color: want.color && item.colors.includes(want.color) ? want.color : (item.colors[0] ?? "") };
      });
      const total = resolved.reduce((a, r) => a + r.item.priceCents * r.qty, 0);
      if (p.moneyCents < total) throw new Error(`That order is $${(total/100).toFixed(2)} but you only have $${(p.moneyCents/100).toFixed(2)}.`);
      const balance = p.moneyCents - total;
      await db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id));
      const grouped = new Map<string, number>();
      for (const r of resolved) for (let i = 0; i < r.qty; i++) {
        const dest = args.autoPutAway === false ? "mailbox" : (autoHomePlaceFor({ name: r.item.name, type: r.item.type, category: r.item.category, section: args.shop }) ?? (r.item.category === "food" ? "pantry" : ""));
        await db.insert(schema.wardrobeItems).values({ name: r.item.name, type: r.item.type, category: r.item.category, color: r.color, priceCents: r.item.priceCents, equipped: 0, homePlace: dest, placement: r.item.category === "furniture" ? "garage — ready to place wherever you want" : "" });
        grouped.set(`${r.color ? r.color + " " : ""}${r.item.name.toLowerCase()}|${dest || "closet"}`, (grouped.get(`${r.color ? r.color + " " : ""}${r.item.name.toLowerCase()}|${dest || "closet"}`) ?? 0) + 1);
      }
      ctx.invalidateQueries();
      const where = [...grouped.entries()].map(([k, c]) => { const [name, dest] = k.split("|"); return `${c} × ${name} ${AUTO_PLACE_LABEL[dest!] ?? "in your closet"}`; }).join("; ");
      const putNote = args.autoPutAway === false
        ? `Automatic put-away is off, so your order is waiting in your mailbox by your front door — Grab it and it goes to your counter for you to place yourself.`
        : `Delivered to you and put away automatically: ${where}.`;
      return { narration: `Order placed with ${args.shopLabel} — real items, real prices, total $${(total/100).toFixed(2)}. Delivery workers were offered it first, labeled real player; if nobody accepts within 30 seconds, a store courier still brings it to you. ${putNote} The mailbox is only for drop-offs when you are delivering for someone else. You paid $${(total/100).toFixed(2)}; balance $${(balance/100).toFixed(2)}.`, balanceCents: balance, totalCents: total };
    },
  }),
  grabMailbox: defineAction({
    description: "Grab one item, or everything, from the mailbox by the front door. With automatic put-away on, each thing goes where it belongs — kitchen cabinets, pantry, fridge, freezer, bathroom, medicine cabinet, bookshelf, garage — and the game narrates where everything went. Off: goes to the counter to place yourself.",
    request: z.object({ id: z.number().int().positive().optional(), autoPutAway: z.boolean().optional() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const rows = (await db.select().from(schema.wardrobeItems)).filter((w) => w.homePlace === "mailbox" && (args.id === undefined || w.id === args.id));
      if (rows.length === 0) throw new Error("Your mailbox by your front door is empty right now.");
      const grouped = new Map<string, number>();
      for (const w of rows) {
        const dest = args.autoPutAway === false ? "counter" : (autoHomePlaceFor({ name: w.name, type: w.type, category: w.category, section: "" }) ?? (w.category === "food" ? "pantry" : ""));
        await db.update(schema.wardrobeItems).set({ homePlace: dest }).where(eq(schema.wardrobeItems.id, w.id));
        grouped.set(`${w.color ? w.color + " " : ""}${w.name.toLowerCase()}|${dest || "closet"}`, (grouped.get(`${w.color ? w.color + " " : ""}${w.name.toLowerCase()}|${dest || "closet"}`) ?? 0) + 1);
      }
      ctx.invalidateQueries();
      const where = [...grouped.entries()].map(([k, c]) => { const [name, dest] = k.split("|"); return `${c} × ${name} ${AUTO_PLACE_LABEL[dest!] ?? (dest === "counter" ? "on the kitchen counter" : "in your closet")}`; }).join("; ");
      return { narration: args.autoPutAway === false ? `Grabbed from your mailbox by your front door: ${where}. Automatic put-away is off, so place things yourself from the counter.` : `Grabbed from your mailbox by your front door and put away automatically: ${where}.` };
    },
  }),
  eveningEarn: defineAction({
    description: "Pays for a completed hands-on evening job step: delivery, hospital supplies order, or bakery restock order.",
    request: z.object({ kind: z.enum(["delivery","hospital-supplies","bakery-restock"]), payCents: z.number().int().min(100).max(30000), detail: z.string().min(1).max(200) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const balance = p.moneyCents + args.payCents;
      await db.update(schema.player).set({ moneyCents: balance, hunger: clampNeed(p.hunger - 5), energy: clampNeed(p.energy - 5) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration: `${args.detail} You got paid $${(args.payCents/100).toFixed(2)}. Your balance is $${(balance/100).toFixed(2)}.`, balanceCents: balance };
    },
  }),

  kidAsk: defineAction({
    description: "A child age 6+ asks their parent for something — money, a specific real item from the store they are in, the park, the beach, a specific store, snacks, toys, books, clothes, homework help, a sleepover idea, and much more. Massive rotating variety by age, personality, and likes, no immediate repeats. Creates a Yes/No request for the parent.",
    request: z.object({ childId: z.number().int().positive(), placeKey: z.string().trim().max(30).optional() }),
    response: z.object({ narration: z.string(), requestId: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      if (child.age < 6) throw new Error(`${child.name} is ${child.age} — big-kid asks start at age 6. Cuddles and snacks still work anytime.`);
      const pending = (await db.select().from(schema.childRequests)).filter((r) => r.childId === child.id && r.status === "pending");
      if (pending.length > 0) throw new Error(`${child.name} is already waiting for your answer: ${pending[0]!.detail || pending[0]!.itemName} Answer Yes or No first — the popup is waiting for you.`);
      const st = kidStateOf(child.kidState);
      const personality = kidPersonalityOf(child);
      const like = kidLikesOf(personality).split(", ")[0] ?? "playing";
      const place = (args.placeKey ?? "").trim();
      let kind = ""; let itemName = ""; let priceCents = 0; let detail = ""; let targetPlace = "";
      const roll = Math.random();
      const shopCatalog = place && (DELIVERY_SHOPS as readonly string[]).includes(place) ? deliveryCatalogFor(place as typeof DELIVERY_SHOPS[number], p.season) : [];
      if (shopCatalog.length > 0 && roll < 0.55) {
        // Specific real item from THIS store's real catalog, real price.
        const cap = child.age <= 8 ? 2500 : child.age <= 12 ? 6000 : child.age <= 17 ? 15000 : 25000;
        const affordable = shopCatalog.filter((i) => i.priceCents <= cap && i.category !== "service" && (child.age < 18 || i.category !== "toy"));
        const item = pickFresh(affordable.length ? affordable : shopCatalog, st.recentAsks, (i) => `item:${i.name}`);
        kind = "buy-item"; itemName = item.name; priceCents = item.priceCents; targetPlace = place;
        detail = `${child.name} asks: "Can I please have the ${item.name}? It's $${(item.priceCents / 100).toFixed(2)} here at ${KID_SHOP_LABELS[place] ?? "this store"}. I'll take really good care of it."`;
      } else if (roll < 0.68) {
        const amounts = child.age <= 8 ? [100, 200, 300, 500] : child.age <= 12 ? [300, 500, 800, 1000] : [500, 1000, 1500, 2000];
        priceCents = amounts[Math.floor(Math.random() * amounts.length)]!;
        const reasons = [`for ${like}`, "to save up for something special", "for a snack later", "to buy a little gift for a friend", "for my piggy bank goal", "so I can pick something myself like a big kid"];
        const reason = reasons[Math.floor(Math.random() * reasons.length)]!;
        kind = "money"; itemName = `$${(priceCents / 100).toFixed(2)} ${reason}`;
        detail = `${child.name} asks: "Can I have $${(priceCents / 100).toFixed(2)} ${reason}, please? I'll be responsible with it, I promise."`;
      } else if (roll < 0.8) {
        const shops = Object.keys(KID_SHOP_LABELS).filter((k) => k !== place);
        targetPlace = shops[Math.floor(Math.random() * shops.length)]!;
        kind = targetPlace === "park" ? "go-park" : targetPlace === "beach" ? "go-beach" : "go-store";
        itemName = KID_SHOP_LABELS[targetPlace]!;
        detail = `${child.name} asks: "Can we go to ${itemName}? Please? I love ${like} and I have a whole plan."`;
      } else {
        const maxAgeFor: Record<string, number> = { toy: 12, homework: 17, sleepover: 16, "late-bed": 17, "phone-time": 17, garden: 17, craft: 17, sport: 99, room: 17, backyard: 17, "allowance-idea": 17, book: 99, clothes: 99, snack: 99, bake: 99, movie: 99, icecream: 99, friend: 99, "read-together": 12, music: 99, pet: 99, "help-cook": 99, library: 99, "go-park": 17, "go-beach": 99 };
        const pool = KID_ASKS.filter((a) => child.age >= a.minAge && child.age <= (maxAgeFor[a.kind] ?? 99));
        const ask = pickFresh(pool, st.recentAsks, (a) => a.kind);
        const text = pickFresh(ask.texts, st.recentAsks, (t) => t).replaceAll("{like}", like);
        kind = ask.kind; priceCents = ask.priceCents; itemName = text; detail = `${child.name} asks: "${text}"${priceCents > 0 ? ` (About $${(priceCents / 100).toFixed(2)}.)` : ""}`;
        if (kind === "go-park") targetPlace = "park";
        if (kind === "go-beach") targetPlace = "beach";
        if (kind === "toy") targetPlace = "toystore";
        if (kind === "book") targetPlace = "toystore";
        if (kind === "library") targetPlace = "library";
      }
      const [row] = await db.insert(schema.childRequests).values({ childId: child.id, itemName, priceCents, kind, detail, placeKey: targetPlace }).returning({ id: schema.childRequests.id });
      st.recentAsks = [`${kind}:${itemName}`, kind, ...st.recentAsks].slice(0, 14);
      await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: `${detail} Answer Yes or No — you are the parent, your word goes.`, requestId: row!.id };
    },
  }),

  kidTalk: defineAction({
    description: "Talk with your child when you are together. The parent picks from a massive rotating variety of topics; the child answers by personality, likes, backstory, and age, and remembers recent yes/no answers and gifts. Not an automated loop — the parent drives every conversation.",
    request: z.object({ childId: z.number().int().positive(), topic: z.string().trim().max(30).optional() }),
    response: z.object({ narration: z.string(), topics: z.array(z.object({ topic: z.string(), label: z.string() })) }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const st = kidStateOf(child.kidState);
      const personality = kidPersonalityOf(child);
      const like = kidLikesOf(personality).split(", ")[0] ?? "playing";
      // Rotating topic menu: fresh six each time, no immediate repeats.
      const talkMax: Record<string, number> = { homework: 17, school: 17, joke: 17, story: 12, read: 12 };
      const ageTalks = KID_TALKS.filter((t) => child.age <= (talkMax[t.topic] ?? 99));
      const shuffled = [...ageTalks].sort(() => Math.random() - 0.5);
      const fresh = shuffled.filter((t) => !st.recentTalks.includes(t.topic));
      const menu = [...fresh, ...shuffled.filter((t) => st.recentTalks.includes(t.topic))].slice(0, 6);
      const topics = menu.map((t) => ({ topic: t.topic, label: t.label }));
      if (!args.topic) {
        return { narration: `You sit with ${child.name}, age ${child.age}. ${child.name} is ${personality}. Pick what to talk about — fresh choices every time.`, topics };
      }
      const talk = KID_TALKS.find((t) => t.topic === args.topic) ?? menu[0]!;
      const memory = st.memory[0] ?? "you adopting me and making me yours";
      const answer = talk.answers[Math.floor(Math.random() * talk.answers.length)]!.replaceAll("{like}", like).replaceAll("{memory}", memory);
      st.recentTalks = [talk.topic, ...st.recentTalks].slice(0, 10);
      if (talk.topic === "room-want") { st.roomWant = answer; remember(st, `${child.name} told you how they want their room: ${answer}`); }
      st.happiness = clampKid(st.happiness + 3); st.talks += 1;
      await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: `You: "${talk.label}" ${child.name} says: "${answer}"`, topics };
    },
  }),

  kidText: defineAction({
    description: "Text your child from the My children tab (Selena, 2027-01-01). The child texts back about their room, food, clothes, places, feelings, and more — by name, age, personality, likes, and memory, and about what the parent actually wrote.",
    request: z.object({ childId: z.number().int().positive(), body: z.string().trim().min(1).max(500) }),
    response: z.object({ narration: z.string(), reply: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const st = kidStateOf(child.kidState);
      const personality = kidPersonalityOf(child);
      const like = kidLikesOf(personality).split(", ")[0] ?? "playing";
      const memory = st.memory[0] ?? "you adopting me and making me yours";
      const text = args.body.toLowerCase();
      const topic =
        /room|decorate|paint|blanket|bed|poster|wall/.test(text) ? "room-want" :
        /eat|food|hungry|cook|dinner|lunch|breakfast|snack|recipe/.test(text) ? "food-want" :
        /wear|clothes|dress|shirt|shoe|outfit|shop/.test(text) ? "clothes-want" :
        /go|park|beach|store|place|visit|trip|outside|play/.test(text) ? "place-want" :
        /love|proud|miss/.test(text) ? "love" :
        /sad|worry|scared|feel|okay|alright/.test(text) ? "feelings" :
        /school|learn|homework|read|book/.test(text) ? (child.age <= 17 ? "school" : "read") :
        /friend/.test(text) ? "friends" :
        /dream|grow up|future|be when/.test(text) ? "dreams" :
        /today|need|want/.test(text) ? "today-want" :
        /day|how are|how was|hi|hello|hey/.test(text) ? "day" : "want";
      const talk = KID_TALKS.find((t) => t.topic === topic) ?? KID_TALKS[0]!;
      const answer = talk.answers[Math.floor(Math.random() * talk.answers.length)]!
        .replaceAll("{like}", like).replaceAll("{memory}", memory);
      const roomNote = topic === "room-want"
        ? ` My room right now is ${st.roomPaint || "cozy"}${st.roomTheme ? ` with a ${st.roomTheme} theme` : ""} — I love talking about how to make it mine.`
        : "";
      const reply = `${answer}${roomNote}`;
      if (topic === "room-want") { st.roomWant = answer; remember(st, `${child.name} texted you how they want their room: ${answer}`); }
      remember(st, `you texted me: "${args.body.slice(0, 80)}"`);
      st.happiness = clampKid(st.happiness + 3); st.talks += 1;
      await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return {
        narration: `You texted ${child.name}, age ${child.age}: "${args.body}" ${child.name} texts back: "${reply}"`,
        reply,
      };
    },
  }),

  kidGiveMoney: defineAction({
    description: "Give your child money from your balance into their saved allowance balance.",
    request: z.object({ childId: z.number().int().positive(), amountCents: z.number().int().min(50).max(10000) }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      if (p.moneyCents < args.amountCents) throw new Error(`You have $${(p.moneyCents / 100).toFixed(2)} — not enough to give $${(args.amountCents / 100).toFixed(2)} right now.`);
      const st = kidStateOf(child.kidState); remember(st, `you gave me $${(args.amountCents / 100).toFixed(2)}`);
      st.happiness = clampKid(st.happiness + 4);
      await db.batch([
        db.update(schema.player).set({ moneyCents: p.moneyCents - args.amountCents }).where(eq(schema.player.id, p.id)),
        db.update(schema.children).set({ allowanceBalanceCents: child.allowanceBalanceCents + args.amountCents, kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id)),
      ]);
      ctx.invalidateQueries();
      return { narration: `You give ${child.name} $${(args.amountCents / 100).toFixed(2)}. ${child.name} lights up: "Thank you! I'll save it carefully." ${child.name} now has $${((child.allowanceBalanceCents + args.amountCents) / 100).toFixed(2)} saved. Your balance is $${((p.moneyCents - args.amountCents) / 100).toFixed(2)}.`, balanceCents: p.moneyCents - args.amountCents };
    },
  }),

  kidLeaveGift: defineAction({
    description: "Leave a gift you bought in your child's room while they are elsewhere (for example at the park). They find it when they come home and react. If they are home, they react right away.",
    request: z.object({ childId: z.number().int().positive(), itemId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.itemId));
      if (!item) throw new Error("That gift is not in your things.");
      const st = kidStateOf(child.kidState);
      const label = `${item.color ? item.color + " " : ""}${item.name}`;
      await db.update(schema.wardrobeItems).set({ homePlace: "kids-room", placement: `${child.name}'s room` }).where(eq(schema.wardrobeItems.id, item.id));
      if (child.whereabouts === "at home" || child.whereabouts.includes("room") || child.whereabouts.includes("backyard")) {
        st.happiness = clampKid(st.happiness + 8); remember(st, `you surprised me with the ${label}`);
        await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
        ctx.invalidateQueries();
        return { narration: `You put the ${label} in ${child.name}'s room. ${child.name} finds it right away: "For me?! Thank you, thank you!" Pure joy. The ${label} lives in ${child.name}'s room now.` };
      }
      st.pendingGifts = [...st.pendingGifts, label];
      await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: `You sneak the ${label} into ${child.name}'s room and leave it where it will be found. ${child.name} is ${child.whereabouts} right now — when ${child.name} comes home, there will be a wonderful surprise waiting.` };
    },
  }),

  kidDesignRoom: defineAction({
    description: "Design your child's room yourself: paint color and theme, even if your child does not know what they want. Furniture, blankets, toys, and bookshelves go in with the room placement buttons.",
    request: z.object({ childId: z.number().int().positive(), paint: z.string().trim().max(60).optional(), theme: z.string().trim().max(60).optional() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const st = kidStateOf(child.kidState);
      let cost = 0; const changes: string[] = [];
      if (args.paint && args.paint !== st.roomPaint) { cost = 3500; st.roomPaint = args.paint; changes.push(`walls painted ${args.paint}`); }
      if (args.theme && args.theme !== st.roomTheme) { st.roomTheme = args.theme; changes.push(`an ${args.theme} theme`); }
      if (changes.length === 0) throw new Error(`${child.name}'s room is already ${st.roomPaint || "its current color"}${st.roomTheme ? ` with a ${st.roomTheme} theme` : ""}. Pick something new.`);
      if (p.moneyCents < cost) throw new Error(`Painting costs $35.00 and you have $${(p.moneyCents / 100).toFixed(2)}.`);
      st.happiness = clampKid(st.happiness + 5); remember(st, `you designed my room with ${changes.join(" and ")}`);
      await db.batch([
        db.update(schema.player).set({ moneyCents: p.moneyCents - cost }).where(eq(schema.player.id, p.id)),
        db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id)),
      ]);
      ctx.invalidateQueries();
      return { narration: `You design ${child.name}'s room yourself: ${changes.join(", ")}. It looks beautiful and personal — made with love${cost ? ", paint $35.00" : ""}. ${child.name} will feel so special in there. Add furniture, blankets, toys, and a bookshelf from your things with the room buttons. Balance $${((p.moneyCents - cost) / 100).toFixed(2)}.`, balanceCents: p.moneyCents - cost };
    },
  }),

  kidPlaceInRoom: defineAction({
    description: "Put one of your things into your child's room or the backyard — furniture, blankets, toys, bookshelf, swing, slide, and more.",
    request: z.object({ childId: z.number().int().positive(), itemId: z.number().int().positive(), dest: z.enum(["room", "backyard"]) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.itemId));
      if (!item) throw new Error("That thing is not in your things.");
      const label = `${item.color ? item.color + " " : ""}${item.name}`;
      await db.update(schema.wardrobeItems).set({ homePlace: args.dest === "room" ? "kids-room" : "backyard", placement: args.dest === "room" ? `${child.name}'s room` : "the backyard" }).where(eq(schema.wardrobeItems.id, item.id));
      ctx.invalidateQueries();
      return { narration: args.dest === "room" ? `The ${label} goes into ${child.name}'s room, right where it belongs. ${child.name}'s room gets cozier every time you add something.` : `The ${label} goes out to the backyard, ready for play. ${child.name} can go outside and enjoy it anytime.` };
    },
  }),

  kidGoPlay: defineAction({
    description: "Your child goes to play in their room, the backyard (houses), or the balcony (apartments) — outside play at home, no permission trip needed.",
    request: z.object({ childId: z.number().int().positive(), where: z.enum(["room", "backyard", "balcony", "home"]) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const st = kidStateOf(child.kidState);
      st.happiness = clampKid(st.happiness + 4); st.energy = clampKid(st.energy - 4); st.hunger = clampKid(st.hunger - 3);
      const map = { room: ["in their room", `${child.name} goes to play in their room — toys, books, and imagination everywhere.`], backyard: ["in the backyard", `${child.name} runs out to the backyard to play — swings, fresh air, and room to zoom around.`], balcony: ["on the balcony", `${child.name} plays on the balcony with toys and fresh air. Apartment kids get outside time too — and the park is always an ask away.`], home: ["at home", `${child.name} comes back inside, happy and a little tired from playing.`] } as const;
      const [whereabouts, narration] = map[args.where];
      await db.update(schema.children).set({ whereabouts, withWhom: "", kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration };
    },
  }),

  kidRead: defineAction({
    description: "Your child reads a kids' book about a subject and gains intelligence in that subject — per child, per subject, saved in their stats.",
    request: z.object({ childId: z.number().int().positive(), subject: z.string().trim().min(1).max(40) }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const subject = args.subject.toLowerCase();
      const pool = [...(EXTRA_FACTS[subject]?.[1] ?? []), ...(CLASSIC_BOOK_FACTS[subject] ?? []), ...(EXTRA_FACTS[subject]?.[0] ?? [])];
      if (pool.length === 0) throw new Error(`There is no kids' book about ${args.subject} yet. Pick a subject from Wonder Toys — toy store.`);
      const st = kidStateOf(child.kidState);
      const level = (st.intelligence[subject] ?? 0) + 1;
      st.intelligence[subject] = level;
      st.happiness = clampKid(st.happiness + 2);
      const fact = pool[(level - 1) % pool.length]!;
      await db.update(schema.children).set({ kidState: JSON.stringify(st) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: `${child.name} reads a kids' book about ${subject}, page by page. ${child.name} learns: ${fact} ${child.name}'s ${subject} intelligence grows to ${level}. Smart kid!`, sound: "book" };
    },
  }),

  kidAuto: defineAction({
    description: "Gentle autonomous child moment at home: wants a snack, goes outside to play, reads in their room, and more. Throttled so it is never spammy; leaving home still needs parent Yes.",
    request: z.object({ childId: z.number().int().positive() }),
    response: z.object({ narration: z.string(), acted: z.boolean() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      const st = kidStateOf(child.kidState);
      const now = Date.now();
      if (now - st.lastAutoAt < 4 * 60 * 1000) return { narration: "", acted: false };
      if (!["at home", "in their room", "in the backyard", "on the balcony"].includes(child.whereabouts)) return { narration: "", acted: false };
      st.lastAutoAt = now;
      const like = kidLikesOf(kidPersonalityOf(child)).split(", ")[0] ?? "playing";
      const moments: { text: string; where?: string; dh?: number; dHun?: number; dE?: number }[] = [
        { text: `${child.name} wants a snack and gets one from the kitchen, munching happily.`, dHun: 18 },
        { text: `${child.name} is going outside to play in the backyard.`, where: "in the backyard", dh: 5, dE: -5 },
        { text: `${child.name} curls up in their room reading about ${like}.`, where: "in their room", dh: 4 },
        { text: `${child.name} is playing quietly in their room, humming a little song.`, where: "in their room", dh: 4 },
        { text: `${child.name} gets a glass of water and brings you one too. Sweet kid.`, dh: 3 },
        { text: `${child.name} is practicing ${like} and getting better at it.`, dh: 5 },
        { text: `${child.name} tidies their room a little, then flops on the bed with a book.`, where: "in their room", dh: 3, dE: -3 },
        { text: `${child.name} wants a hug, gets one, and runs off happy.`, dh: 6 },
        { text: `${child.name} comes running through the house, little feet pattering, laughing all the way.`, dh: 5, dE: -4 },
        { text: `${child.name} is running around ${child.whereabouts === "in the backyard" ? "the backyard" : "the living room"}, racing an imaginary friend and winning.`, dh: 5, dE: -4 },
        { text: `You hear ${child.name} running down the hall to tell you something important, then running back again.`, dh: 4, dE: -3 },
      ];
      const m = moments[Math.floor(Math.random() * moments.length)]!;
      st.happiness = clampKid(st.happiness + (m.dh ?? 0));
      st.hunger = clampKid(st.hunger + (m.dHun ?? -2));
      st.energy = clampKid(st.energy + (m.dE ?? -2));
      await db.update(schema.children).set({ kidState: JSON.stringify(st), ...(m.where ? { whereabouts: m.where, withWhom: "" } : {}) }).where(eq(schema.children.id, child.id));
      ctx.invalidateQueries();
      return { narration: m.text, acted: true };
    },
  }),

  serveChild: defineAction({
    description: "A named child eats at the table; child hunger notice clears.",
    request: z.object({ childId: z.number().int().positive(), food: z.string().min(1).max(80) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const [child] = await db.select().from(schema.children).where(eq(schema.children.id, args.childId));
      if (!child) throw new Error("That child is not in your family.");
      ctx.invalidateQueries();
      return { narration: `${child.name} comes to the table where a plate of ${args.food} is waiting. ${child.name} eats happily, bite by bite, and says thank you. ${child.name} is not hungry anymore.` };
    },
  }),

  publicTankRemoveOwn: defineAction({
    description: "Removes your own sea creatures from your save after they go into the shared public tank.",
    request: z.object({ ids: z.array(z.number().int().positive()).min(1).max(24) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      for (const id of args.ids) await db.update(schema.seaCreatures).set({ location: "sold" }).where(eq(schema.seaCreatures.id, id));
      ctx.invalidateQueries();
      return { narration: "In the public tank now, swimming for everyone." };
    },
  }),
  publicTankTakeHome: defineAction({
    description: "Brings a creature taken from the public tank into your kitchen, ready to cook.",
    request: z.object({ species: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(120), rarity: z.string().trim().max(30), size: z.string().trim().max(30), sellPriceCents: z.number().int().min(0).max(1000000), canCook: z.boolean(), fromUsername: z.string().trim().max(60) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      await db.insert(schema.seaCreatures).values({ species: args.species, label: args.label, rarity: args.rarity, size: args.size, location: "kitchen", source: "public-tank", sellPriceCents: args.sellPriceCents, canTank: 1, canCook: args.canCook ? 1 : 0, breedable: 0 });
      ctx.invalidateQueries();
      return { narration: `You take the ${args.label} out of the public tank${args.fromUsername ? ` — ${args.fromUsername} shared it` : ""} — and bring it home to your kitchen, ready to cook. Thank you, public tank!` };
    },
  }),
  guestFoodRequest: defineAction({
    description: "Your guest asks for something specific made from what you actually have in your fridge, pantry, and cabinets.",
    request: z.object({}),
    response: z.object({ narration: z.string(), food: z.string() }),
    async handler(ctx) {
      await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      const foods = (await db.select().from(schema.wardrobeItems)).filter((w) => w.category === "food" && ["fridge", "pantry", "cabinets", "freezer", "counter"].includes(w.homePlace));
      if (foods.length === 0) return { narration: "Maya looks in your kitchen with you: \"Your fridge, pantry, and cabinets are empty right now — let's order groceries or shop at Fresh and Go, then I'll ask for something yummy.\"", food: "" };
      const item = foods[Math.floor(Math.random() * foods.length)]!;
      const food = item.name.toLowerCase();
      return { narration: `Maya asks: \"Can you make me something with the ${food} you have? I saw it in your ${item.homePlace === "cabinets" ? "kitchen cabinets" : item.homePlace} and now I can't stop thinking about it.\" Cook it step by step in Recipes or from the counter — plates go on the table for everyone automatically.`, food };
    },
  }),
  eatAtTable: defineAction({
    description: "Everyone eats at the table together: you, guests, and children old enough to eat. Hunger fills, happiness rises.",
    request: z.object({ food: z.string().trim().min(1).max(120), childIds: z.array(z.number().int().positive()).max(12) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx); const db = ctx.db<typeof schema>();
      await db.update(schema.player).set({ hunger: clampNeed(p.hunger + 35), mealsCooked: p.mealsCooked + 1 }).where(eq(schema.player.id, p.id));
      const names: string[] = [];
      for (const id of args.childIds) {
        const [child] = await db.select().from(schema.children).where(eq(schema.children.id, id));
        if (!child || child.age < 2) continue;
        const st = kidStateOf(child.kidState);
        st.hunger = clampKid(st.hunger + 45); st.happiness = clampKid(st.happiness + 6);
        remember(st, `eating ${args.food} together at the table`);
        await db.update(schema.children).set({ kidState: JSON.stringify(st), whereabouts: "at home", withWhom: "" }).where(eq(schema.children.id, child.id));
        names.push(child.name);
      }
      ctx.invalidateQueries();
      return { narration: names.length ? `${names.join(", ")} ${names.length === 1 ? "comes" : "come"} to the table, plates already there. Everyone eats ${args.food} together, bite by bite, talking and laughing. Nobody is hungry anymore.` : `You eat ${args.food} at your table, plate in front of you, bite by bite. Full and happy.` };
    },
  }),

  experimentCook: defineAction({
    description: "Cooking freedom: mixes as many owned grocery ingredients as you want — no limit (Selena, 2027-01-01). Known combinations discover brand-new dishes (saved forever, cooking knowledge up); unknown ones produce a fun experiment. The ingredients are used up either way.",
    request: z.object({ ingredientIds: z.array(z.number().int().positive()).min(1).max(200) }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.ingredientIds)];
      if (ids.length < 1) throw new Error("Pick at least one ingredient to cook with — as many as you want, no limit.");
      const items: (typeof schema.wardrobeItems.$inferSelect)[] = [];
      for (const id of ids) {
        const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, id));
        if (!item) throw new Error("One of those ingredients isn't in your kitchen anymore.");
        if (item.category !== "food") throw new Error("Only food can go in the experiment pan.");
        items.push(item);
      }
      const names = items.map((i) => i.name.toLowerCase());
      const has = (...words: string[]) => words.some((w) => names.some((n) => n.includes(w)));
      const DISCOVERIES: { dish: string; needs: string[][]; praise: string }[] = [
        { dish: "Fluffy cheese omelette", needs: [["egg"], ["cheese", "cheddar"]], praise: "the eggs puff up golden around melting cheese" },
        { dish: "Grilled cheese sandwich", needs: [["bread"], ["cheese", "cheddar"]], praise: "the bread toasts buttery-gold and the cheese pulls in long strings" },
        { dish: "Cheesy quesadilla", needs: [["tortilla"], ["cheese", "cheddar"]], praise: "the tortilla crisps at the edges around a molten cheese middle" },
        { dish: "Bacon and egg breakfast plate", needs: [["bacon"], ["egg"]], praise: "crisp bacon beside eggs with just-set yolks — a diner classic, made by you" },
        { dish: "Banana oat smoothie bowl", needs: [["banana"], ["yogurt", "milk"]], praise: "thick, cold, and creamy, with banana sweetness all through it" },
        { dish: "Garden salad with lemon", needs: [["lettuce", "tomato"], ["lemon"]], praise: "crunchy, bright, and fresh — the lemon wakes everything up" },
        { dish: "Buttered corn and carrot medley", needs: [["corn"], ["carrot"], ["butter"]], praise: "sweet corn and carrots glossed in butter, simple and perfect" },
        { dish: "Chicken stir-fry", needs: [["chicken"], ["pepper", "broccoli", "beans"]], praise: "the chicken sears, the vegetables stay bright and crisp, and the pan sauce glistens" },
        { dish: "Hearty beef and potato skillet", needs: [["beef"], ["potato"]], praise: "browned beef and crispy-edged potatoes — pure comfort in one pan" },
        { dish: "Strawberry yogurt parfait", needs: [["strawberr"], ["yogurt"]], praise: "layers of tangy yogurt and sweet strawberries, prettier than it has any right to be" },
        { dish: "Avocado toast with egg", needs: [["avocado"], ["bread"], ["egg"]], praise: "creamy avocado on toast with a jammy egg on top — café food, from your own stove" },
        { dish: "Salmon with lemon and broccoli", needs: [["salmon"], ["lemon"], ["broccoli"]], praise: "the salmon flakes at a touch, the lemon cuts the richness, and the broccoli stays green and proud" },
        { dish: "Torta de frijoles refritos — refried bean torta", needs: [["bolillo", "telera", "bread"], ["refried beans"]], praise: "the bolillo toasts crisp, the refried beans fry and spread thick and savory — a proper torta, made by you" },
        { dish: "Torta de jamón — ham torta", needs: [["bolillo", "telera", "bread"], ["ham"]], praise: "warm bread, salty ham, and everything a torta should be" },
        { dish: "Huevos a la mexicana", needs: [["egg"], ["tomato", "onion", "jalapeño"]], praise: "the eggs scramble soft with tomato, onion, and a little kick — breakfast that smells like home" },
        { dish: "Cheesy pasta bake", needs: [["pasta", "penne", "macaroni", "spaghetti"], ["cheese", "cheddar", "mozzarella"]], praise: "the pasta water bubbles, the cheese melts over everything, and dinner is suddenly a celebration" },
        { dish: "Fruit cocktail jello cup", needs: [["jello", "gelatin"], ["fruit cocktail"]], praise: "cut-up jello, fruit cocktail, chopped nuts if you have them, and condensed milk over the top — sweet, wobbly, perfect" },
        { dish: "Hot chocolate with marshmallows", needs: [["hot chocolate", "cocoa"], ["marshmallow", "milk"]], praise: "rich cocoa with marshmallows melting on top — a hug in a mug" },
        { dish: "Banana bread", needs: [["banana"], ["flour"]], praise: "the batter whisks together and the loaf bakes up sweet and golden" },
        { dish: "Cinnamon sugar churro bites", needs: [["flour"], ["cinnamon", "sugar"]], praise: "crisp little bites rolled in cinnamon sugar, warm from the pan" },
      ];
      const found = DISCOVERIES.find((d) => d.needs.every((group) => has(...group)));
      const ingredientList = items.map((i) => i.name.toLowerCase()).join(", ");
      const statements: BatchItem<"sqlite">[] = items.map((i) => db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, i.id)));
      if (found) {
        const [already] = await db.select().from(schema.discoveredRecipes).where(eq(schema.discoveredRecipes.name, found.dish));
        statements.push(db.update(schema.player).set({
          hunger: clampNeed(p.hunger + 55),
          mealsCooked: p.mealsCooked + 1,
          knowCooking: p.knowCooking + (already ? 1 : 2),
          floorDirtiness: clampNeed(p.floorDirtiness + 3),
        }).where(eq(schema.player.id, p.id)));
        if (!already) {
          statements.push(db.insert(schema.discoveredRecipes).values({ name: found.dish, ingredients: ingredientList }));
        }
        const [first, ...rest] = statements;
        if (first) await db.batch([first, ...rest]);
        ctx.invalidateQueries();
        return {
          narration: already
            ? `You make your discovered dish again — ${found.dish}: ${found.praise}. Your cooking knowledge rises to ${p.knowCooking + 1}.`
            : `NEW DISH DISCOVERED! You mixed ${ingredientList} — and invented ${found.dish}: ${found.praise}. The recipe is saved in Your life, under Your knowledge, forever. Your cooking knowledge rises to ${p.knowCooking + 2}. Now eat up — you earned it.`,
          sound: soundForFood(found.dish + " " + ingredientList),
        };
      }
      statements.push(db.update(schema.player).set({
        hunger: clampNeed(p.hunger + 30),
        mealsCooked: p.mealsCooked + 1,
        knowCooking: p.knowCooking + 1,
        floorDirtiness: clampNeed(p.floorDirtiness + 3),
      }).where(eq(schema.player.id, p.id)));
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      const flops = [
        "an honest experiment: edible, surprising, and absolutely never to be spoken of again",
        "something the cookbook authors never imagined — possibly for good reason, but you eat it proudly anyway",
        "a brave new flavor combination that future generations may or may not thank you for",
      ];
      const flop = flops[(names.join("").length + p.mealsCooked) % flops.length] ?? flops[0];
      return {
        narration: `You mix ${ingredientList} with a free hand and produce ${flop}. No new dish this time — but every experiment teaches a cook something, and your cooking knowledge rises to ${p.knowCooking + 1}. Try another combination: eggs and cheese, bread and cheese, chicken and vegetables… the stove is yours.`,
        sound: "sizzle",
      };
    },
  }),

  cleanHome: defineAction({
    description: "Cleans part of the apartment (tile floors, shower, or bathroom) using cleaning supplies bought at the grocery store. Floors go back to spotless, with the sweeping recording.",
    request: z.object({ area: z.enum(["floors", "shower", "bathroom"]) }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const wardrobe = await db.select().from(schema.wardrobeItems);
      const supply = wardrobe.find((w) => w.category === "supply" && /clean|soap|detergent|spray/i.test(w.name));
      if (!supply) {
        throw new Error("You need cleaning supplies first — the grocery store sells floor cleaner, shower cleaner, bathroom cleaner, and dish soap on the cleaning aisle.");
      }
      const updates: Partial<typeof schema.player.$inferInsert> = {};
      let narration = "";
      if (args.area === "floors") {
        updates.floorDirtiness = 0;
        narration = `You mop the tile floors with the ${supply.name.toLowerCase()} until they shine — no carpet anywhere, just clean, cool tile from the front door to the balcony door. Spotless.`;
      } else if (args.area === "shower") {
        updates.floorDirtiness = clampNeed(p.floorDirtiness - 10);
        narration = `You scrub the shower with the ${supply.name.toLowerCase()}: the waterfall head sparkles, the glass gleams, and the whole bathroom smells fresh.`;
      } else {
        updates.floorDirtiness = clampNeed(p.floorDirtiness - 10);
        updates.hygiene = clampNeed(p.hygiene + 3);
        narration = `You clean the bathroom with the ${supply.name.toLowerCase()}: both of the double sinks gleam, the mirror is streak-free, and everything smells like clean.`;
      }
      await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration, sound: args.area === "floors" ? "sweeping" : "sink-rinse" };
    },
  }),

  doLaundry: defineAction({
    description: "Washes the dirty clothes waiting in the laundry basket. Needs a bought laundry basket; luxury apartments wash free in-unit, basic apartments use the shared laundromat at $10 a load.",
    request: z.object({}),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      void args;
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.dirtyClothes <= 0) throw new Error("Your laundry basket is empty — nothing to wash. Clothes land in the basket when you shower or change outfits.");
      const wardrobe = await db.select().from(schema.wardrobeItems);
      const basket = wardrobe.find((w) => w.name.toLowerCase().includes("laundry basket"));
      if (!basket) {
        throw new Error("You need a laundry basket first — the grocery store and the furniture store sell rolling baskets and carry baskets. Your dirty clothes need somewhere to live.");
      }
      const luxury = p.apartmentTier === "luxury";
      const fee = luxury ? 0 : 1000;
      if (fee > p.moneyCents) throw new Error("The shared laundromat is $10 a load and you're short — earn a little first, then wash.");
      const balance = p.moneyCents - fee;
      await db.update(schema.player).set({ dirtyClothes: 0, moneyCents: balance }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: luxury
          ? `You load your ${basket.name.toLowerCase()} into your in-unit washer — one of the luxury perks — add detergent, and let it hum and slosh through a full wash. Everything comes out warm, clean, and folded. Basket empty, wardrobe happy.`
          : `You roll your ${basket.name.toLowerCase()} down to the shared laundromat in the complex, feed in $10, and wash the whole load — hum, slosh, spin. Everything comes out warm and clean. Basket empty, wardrobe happy.`,
        balanceCents: balance,
      };
    },
  }),

  hostVisitor: defineAction({
    description: "Hosts a visitor at home in real time: invite them over (doorbell), serve them food the player has at home, or just hang out. A roommate joins in when one lives there.",
    request: z.object({
      mode: z.enum(["invite", "serve", "hangout"]),
      foodItemId: z.number().int().positive().optional(),
    }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const roommateBit = p.roommateName ? ` ${p.roommateName}, your roommate, joins you both.` : "";
      if (args.mode === "invite") {
        return { narration: `Knock, knock, knock! Your friend Maya is at the door — you invited her over and here she is, stamping snow off her boots and hugging you hello.${roommateBit} She's in, the door is closed against the cold, and the apartment is full of company.`, sound: "knocking" };
      }
      if (args.mode === "hangout") {
        return { narration: `You and Maya hang out at your place: music low, hot drinks in hand, talking about everything and nothing while the clock ticks in the corner.${roommateBit} Real company, in real time, right at home.`, sound: "none" };
      }
      if (!args.foodItemId) throw new Error("Pick a food from your things at home to serve.");
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.foodItemId));
      if (!item || item.category !== "food") throw new Error("That food isn't in your things at home anymore.");
      await db.batch([
        db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, item.id)),
        db.update(schema.player).set({ hunger: clampNeed(p.hunger + 15) }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `Maya eats the ${item.name.toLowerCase()} you had at home, on your good plates, and you share it at the table.${roommateBit} She pronounces it delicious and asks for your secret, which is: a home that always has something good in it.`,
        sound: soundForFood(item.name),
      };
    },
  }),

  inviteRoommate: defineAction({
    description: "Invites a roommate to move into the player's apartment and live there with them.",
    request: z.object({ name: z.string().trim().min(1).max(30) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.player).set({ roommateName: args.name }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `${args.name} has moved in as your roommate! Their boxes are stacked by the door, their mug is in the cupboard, and the apartment has that good lived-with feeling. Rent conversations are between you two — the game won't meddle.`,
      };
    },
  }),
  getBakeryState: defineAction({
    description: "Returns the bakery back-room supply stock (big starting stock, low and out flags), the special-order book (pending, ready, and delivered orders), and the Prep batches boxed for the display case or the back room.",
    request: z.object({}),
    response: z.object({
      supplies: z.array(z.object({ key: z.string(), label: z.string(), units: z.number(), low: z.boolean(), out: z.boolean() })),
      orders: z.array(z.object({ id: z.number(), customerName: z.string(), description: z.string(), priceCents: z.number(), status: z.enum(["pending", "ready", "delivered"]) })),
      prepBatches: z.array(z.object({ id: z.number(), itemName: z.string(), amount: z.number(), decoration: z.string(), destination: z.enum(["display", "back"]) })),
    }),
    async handler(ctx) {
      await requirePlayer(ctx);
      const supplies = await ensureBakerySupplies(ctx);
      const db = ctx.db<typeof schema>();
      const orders = await db.select().from(schema.bakeryOrders).orderBy(asc(schema.bakeryOrders.id));
      const prepBatches = await db.select().from(schema.bakeryPrepBatches).orderBy(asc(schema.bakeryPrepBatches.id));
      return {
        supplies,
        orders: orders.map((o) => ({ id: o.id, customerName: o.customerName, description: o.description, priceCents: o.priceCents, status: o.status })),
        prepBatches: prepBatches.map((b) => ({ id: b.id, itemName: b.itemName, amount: b.amount, decoration: b.decoration, destination: b.destination })),
      };
    },
  }),

  useBakerySupplies: defineAction({
    description: "Uses bakery back-room supplies for prepping or baking (manual or automatic). Fails with the out-of-stock sign wording if a supply is out; warns when stock runs low.",
    request: z.object({ keys: z.array(z.string().min(1).max(40)).min(1).max(12) }),
    response: z.object({ narration: z.string(), supplies: z.array(z.object({ key: z.string(), label: z.string(), units: z.number(), low: z.boolean(), out: z.boolean() })) }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const before = await ensureBakerySupplies(ctx);
      const byKey = new Map(before.map((s) => [s.key, s]));
      for (const key of args.keys) {
        const s = byKey.get(key);
        if (!s) throw new Error(`The bakery does not stock ${key}.`);
        if (s.units <= 0) throw new Error(`We are out of ${s.label}. You should probably go buy more at Bulk Supplies — bulk supplies store.`);
      }
      const statements: BatchItem<"sqlite">[] = args.keys.map((key) => {
        const s = byKey.get(key);
        return db.update(schema.bakerySupplies).set({ units: Math.max(0, (s?.units ?? 0) - 1) }).where(eq(schema.bakerySupplies.key, key));
      });
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      const supplies = await ensureBakerySupplies(ctx);
      const warnings = supplies
        .filter((s) => args.keys.includes(s.key) && (s.low || s.out))
        .map((s) => s.out ? `We are out of ${s.label}.` : `${s.label} is running low — you should probably go buy more at Bulk Supplies — bulk supplies store.`);
      return {
        narration: warnings.length > 0 ? warnings.join(" ") : "Supplies used from the bakery back room. The shelves are still well stocked.",
        supplies,
      };
    },
  }),

  placeBakeryOrder: defineAction({
    description: "Writes a special order in the bakery order book (anything: a dozen cupcakes, ten pies, a wedding cake with design, frosting, sprinkles, and message). Ready the next day after prep in the back.",
    request: z.object({
      customerName: z.string().trim().min(1).max(40),
      description: z.string().trim().min(1).max(300),
      priceCents: z.number().int().min(0).max(1000000),
    }),
    response: z.object({ narration: z.string(), orderId: z.number() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.bakeryOrders).values({
        customerName: args.customerName,
        description: args.description,
        priceCents: args.priceCents,
        status: "pending",
      }).returning({ id: schema.bakeryOrders.id });
      ctx.invalidateQueries();
      return {
        narration: `Written in the order book: ${args.customerName} ordered ${args.description}, $${(args.priceCents / 100).toFixed(2)}. Prep it in the back at the end of the day and it will be ready the next day, when ${args.customerName} comes in for it.`,
        orderId: row?.id ?? 0,
      };
    },
  }),

  prepareBakeryOrder: defineAction({
    description: "Preps a special order in the bakery back room, using supplies, so it is ready for the customer the next day.",
    request: z.object({ orderId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [order] = await db.select().from(schema.bakeryOrders).where(eq(schema.bakeryOrders.id, args.orderId));
      if (!order) throw new Error("That order is not in the order book.");
      if (order.status !== "pending") throw new Error(`${order.customerName}'s order is already ${order.status}.`);
      const supplies = await ensureBakerySupplies(ctx);
      const needed = ["flour", "sugar", "butter", "eggs", "cake-boxes"];
      for (const key of needed) {
        const s = supplies.find((x) => x.key === key);
        if (!s || s.units <= 0) throw new Error(`We are out of ${s?.label ?? key}. You should probably go buy more at Bulk Supplies — bulk supplies store, then prep this order.`);
      }
      const statements: BatchItem<"sqlite">[] = needed.map((key) => {
        const s = supplies.find((x) => x.key === key);
        return db.update(schema.bakerySupplies).set({ units: Math.max(0, (s?.units ?? 0) - 1) }).where(eq(schema.bakerySupplies.key, key));
      });
      statements.push(db.update(schema.bakeryOrders).set({ status: "ready" }).where(eq(schema.bakeryOrders.id, order.id)));
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return {
        narration: `You prep ${order.customerName}'s order in the back — ${order.description} — measure, mix, bake, frost, and pack it carefully in a cardboard box. It is ready and waiting for ${order.customerName} the next day.`,
      };
    },
  }),

  deliverBakeryOrder: defineAction({
    description: "Hands a ready special order to the customer who came in for it and takes their payment; the player earns a tip on top of shift pay.",
    request: z.object({ orderId: z.number().int().positive() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [order] = await db.select().from(schema.bakeryOrders).where(eq(schema.bakeryOrders.id, args.orderId));
      if (!order) throw new Error("That order is not in the order book.");
      if (order.status === "pending") throw new Error(`${order.customerName}'s order still needs prepping in the back before it can be handed over.`);
      if (order.status === "delivered") throw new Error(`${order.customerName} already picked that order up.`);
      const tip = Math.round(order.priceCents * 0.15);
      const balance = p.moneyCents + tip;
      await db.batch([
        db.update(schema.bakeryOrders).set({ status: "delivered" }).where(eq(schema.bakeryOrders.id, order.id)),
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You get ${order.customerName}'s order from the back and hand it over — ${order.description}. ${order.customerName} pays $${(order.priceCents / 100).toFixed(2)} and leaves you a $${(tip / 100).toFixed(2)} tip. Your balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  saveBakeryPrepBatch: defineAction({
    description: "Saves a finished bakery Prep batch — what was made, how many, how it was decorated — boxed either for the display case or in the back room for a next-day order.",
    request: z.object({
      itemName: z.string().trim().min(1).max(60),
      amount: z.number().int().min(1).max(200),
      decoration: z.string().trim().min(1).max(80),
      destination: z.enum(["display", "back"]),
    }),
    response: z.object({ narration: z.string(), batchId: z.number() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.bakeryPrepBatches).values({
        itemName: args.itemName,
        amount: args.amount,
        decoration: args.decoration,
        destination: args.destination,
      }).returning({ id: schema.bakeryPrepBatches.id });
      ctx.invalidateQueries();
      return {
        narration: args.destination === "display"
          ? `Boxed up and on display: ${args.amount} ${args.itemName}, ${args.decoration}, in the display case where customers can see them.`
          : `Boxed up and put in the back: ${args.amount} ${args.itemName}, ${args.decoration}, safe in the back room for tomorrow's order.`,
        batchId: row?.id ?? 0,
      };
    },
  }),

  finishPetShopShift: defineAction({
    description: "Pays out a hands-on shift at the pet shop: $12.00 for every animal area cleaned step by step (cat, dog, bunny, bird, and turtle areas, and the fish tanks and aquarium with the filter).",
    request: z.object({ areasCleaned: z.number().int().min(1).max(6) }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), payCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const job = jobById(p.currentJob);
      if (!job || job.id !== "pet-shop-worker") {
        throw new Error("Apply for the Pet shop worker job first — at the pet shop, the Jobs list at home, or the Job Center job board — then these hands-on shifts are yours.");
      }
      const pay = args.areasCleaned * 1200;
      const balance = p.moneyCents + pay;
      await db.update(schema.player).set({ moneyCents: balance, energy: clampNeed(p.energy - 15), hunger: clampNeed(p.hunger - 10) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Pet shop shift complete! You cleaned ${args.areasCleaned} area${args.areasCleaned === 1 ? "" : "s"} at the pet shop, step by step. the pet shop pays $12.00 for every area you finish, so you earned $${(pay / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}. The animals are clean, comfortable, and very pleased with you.`,
        balanceCents: balance,
        payCents: pay,
      };
    },
  }),

  completeBakerySale: defineAction({
    description: "Completes one bakery counter customer: the server adds up every bagged tray item plus the drink itself, so the rung-up total is always the real sum, then takes cash or card with automatic money and change and pays the player a tip.",
    request: z.object({
      customerName: z.string().trim().min(1).max(40),
      items: z.array(z.object({ name: z.string().trim().min(1).max(80), priceCents: z.number().int().min(0).max(100000) })).min(1).max(12),
      drinkName: z.string().trim().min(1).max(160),
      drinkPriceCents: z.number().int().min(0).max(100000),
      payMethod: z.enum(["cash", "card"]),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), tipCents: z.number(), totalCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      // The total is computed HERE from the item list — every bagged
      // pastry plus the drink — never trusted from a single number, so
      // a multi-item tray can never ring up as just the drink.
      const totalCents = args.items.reduce((sum, item) => sum + item.priceCents, 0) + args.drinkPriceCents;
      const tip = Math.max(50, Math.round(totalCents * 0.15));
      const balance = p.moneyCents + totalCents + tip;
      await db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      const itemList = args.items.map((item) => `the ${item.name}, $${(item.priceCents / 100).toFixed(2)}`).join("; ");
      return {
        narration: `${args.customerName} pays $${(totalCents / 100).toFixed(2)} by ${args.payMethod} — ${itemList}; and the ${args.drinkName}, $${(args.drinkPriceCents / 100).toFixed(2)}. That is every bagged item plus the drink, added up exact. The money and change are counted automatically, exact to the penny, and ${args.customerName} leaves you a $${(tip / 100).toFixed(2)} tip. Your balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
        tipCents: tip,
        totalCents,
      };
    },
  }),

  finishBakeryShift: defineAction({
    description: "Pays out a hands-on bakery shift at $20.00 for every two customers served ($10.00 a customer), for a baker or server.",
    request: z.object({ customersServed: z.number().int().min(1).max(20) }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), payCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const job = jobById(p.currentJob);
      if (!job || (job.id !== "baker" && job.id !== "server")) {
        throw new Error("Apply for the Baker job (or Restaurant server) first — then bakery counter shifts are yours.");
      }
      // Bakery counter pay (Selena, Dec 2026): $20.00 for every two
      // customers served — $10.00 a customer, counted per customer so
      // a part-group still pays its share (2 customers = $20.00).
      const pay = args.customersServed * 1000;
      const balance = p.moneyCents + pay;
      await db.update(schema.player).set({ moneyCents: balance, energy: clampNeed(p.energy - 15), hunger: clampNeed(p.hunger - 10) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `Bakery shift complete! You served ${args.customersServed} customer${args.customersServed === 1 ? "" : "s"} at the counter — trays bagged, drinks poured, cake orders taken, the shop bell ringing all shift. The bakery pays $20.00 for every two customers, so you earned $${(pay / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
        payCents: pay,
      };
    },
  }),

  equipItem: defineAction({
    description: "Equips or unequips one owned item from the clothing closet or linen closet. Equipping clothing puts it on — the equipped outfit, the worn outfit, and what the talking mirror judges are always the same outfit. More than one materials item can be equipped at the same time.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      narration: z.string(),
      equipped: z.boolean(),
      isClothing: z.boolean(),
      shoeSound: z.string(),
      outfit: z.object({
        wornTop: z.string().nullable(),
        wornBottom: z.string().nullable(),
        wornDress: z.string().nullable(),
        wornShoes: z.string(),
        wornAccessories: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.id));
      if (!item) throw new Error("That item is not in your closets.");
      const next = item.equipped === 1 ? 0 : 1;
      const label = clothingLabel(item);
      const isClothing = CLOTHING_CATEGORIES.includes(item.category);
      if (!isClothing) {
        await db.update(schema.wardrobeItems).set({ equipped: next }).where(eq(schema.wardrobeItems.id, item.id));
        ctx.invalidateQueries();
        return {
          narration: next === 1
            ? `Equipped: the ${label}. You can equip more than one thing at a time — keep going through your closet and equip whatever you need.`
            : `Unequipped: the ${label} goes back in the closet.`,
          equipped: next === 1,
          isClothing,
          shoeSound: p.shoeSound,
          outfit: await currentOutfit(ctx, p),
        };
      }
      // Clothing: equip = put it on, unequip = take it off. This is
      // the mirror fix — the equipped outfit VoiceOver reads in the
      // closet is now exactly the outfit the mirror judges.
      if (next === 1) {
        const { updates, shoeSound } = wornUpdatesFor(p, item);
        if ((p.wornDress || p.wornTop || p.wornBottom) && item.category !== "accessory") {
          updates.dirtyClothes = p.dirtyClothes + 1;
        }
        await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
        await equipClothingRow(ctx, item);
        ctx.invalidateQueries();
        return {
          narration: `Equipped and wearing: the ${label}. This is your outfit now — the talking mirror will judge exactly this.`,
          equipped: true,
          isClothing,
          shoeSound,
          outfit: await currentOutfit(ctx, p),
        };
      }
      const { updates, shoeSound } = unwornUpdatesFor(p, item);
      if (Object.keys(updates).length > 0) {
        await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      }
      await db.update(schema.wardrobeItems).set({ equipped: 0 }).where(eq(schema.wardrobeItems.id, item.id));
      ctx.invalidateQueries();
      return {
        narration: `Unequipped: the ${label} goes back in the closet, and you are not wearing it anymore.`,
        equipped: false,
        isClothing,
        shoeSound,
        outfit: await currentOutfit(ctx, p),
      };
    },
  }),

  buySeaCreature: defineAction({
    description: "Buys one sea creature at the Sea Shop, either to put in the home tank or to take to the kitchen to cook. Creatures that cannot go in a tank say so plainly.",
    request: z.object({
      speciesId: z.string().trim().min(1).max(60),
      destination: z.enum(["tank", "cook"]),
    }),
    response: z.object({ narration: z.string(), ok: z.boolean() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const sp = seaSpeciesById(args.speciesId);
      if (!sp) throw new Error("The Sea Shop doesn't have that creature.");
      if (args.destination === "tank" && !sp.canTank) {
        return {
          ok: false,
          narration: `Can't put in tank: the ${sp.label} can't go in your tank. ${sp.detail} You can buy it to cook instead${sp.canCook ? " — use the Buy to cook button" : ", or leave it here at the Sea Shop"}.`,
        };
      }
      if (args.destination === "cook" && !sp.canCook) {
        return {
          ok: false,
          narration: `You can't cook the ${sp.label} — that one is for the tank, not the kitchen. Use the Buy for my tank button instead.`,
        };
      }
      if (args.destination === "tank") {
        const inTank = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.location, "tank"));
        if (inTank.length >= tankCapacity(p)) {
          return {
            ok: false,
            narration: `Can't put in tank: your tank is full — ${inTank.length} creatures is all it holds. You can buy the ${sp.label} to cook instead, or make room first by selling or cooking something.`,
          };
        }
      }
      if (p.moneyCents < sp.priceCents) {
        throw new Error(`The ${sp.label} costs $${(sp.priceCents / 100).toFixed(2)}, and you have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      await db.batch([
        db.update(schema.player).set({ moneyCents: p.moneyCents - sp.priceCents }).where(eq(schema.player.id, p.id)),
        db.insert(schema.seaCreatures).values({
          species: sp.id, label: sp.label, rarity: sp.rarity, size: sp.size,
          location: args.destination === "tank" ? "tank" : "kitchen",
          source: "bought at the Sea Shop",
          sellPriceCents: sp.sellPriceCents,
          canTank: sp.canTank ? 1 : 0, canCook: sp.canCook ? 1 : 0,
          breedable: sp.breedable ? 1 : 0,
        }),
      ]);
      ctx.invalidateQueries();
      return {
        ok: true,
        narration: args.destination === "tank"
          ? `You buy the ${sp.label} for $${(sp.priceCents / 100).toFixed(2)} and it goes straight into your home aquarium, exploring its new water. ${sp.breedable ? "It can breed if it has a partner of the same kind in the tank." : ""}`
          : `You buy the ${sp.label} for $${(sp.priceCents / 100).toFixed(2)} to cook. It waits in your kitchen — cook it from your aquarium and kitchen list at home whenever you're ready.`,
      };
    },
  }),

  sellSeaCreature: defineAction({
    description: "Sells one sea creature to the Sea Shop for its sell price. Rare catches sell for a lot.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.id, args.id));
      if (!row || row.location === "sold" || row.location === "cooked") throw new Error("That creature is not yours to sell anymore.");
      const balance = p.moneyCents + row.sellPriceCents;
      await db.batch([
        db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
        db.update(schema.seaCreatures).set({ location: "sold" }).where(eq(schema.seaCreatures.id, row.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `The Sea Shop buys your ${row.label} (${row.rarity}) for $${(row.sellPriceCents / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  bulkSeaCreatures: defineAction({
    description: "Grouped tank action (Selena, 2026-12-28): sell, take out to kitchen, put in tank, or cook a typed amount of one grouped kind of creature at once, in every tank/list.",
    request: z.object({
      ids: z.array(z.number().int().positive()).min(1).max(500),
      action: z.enum(["sell", "kitchen", "tank", "cook"]),
    }),
    response: z.object({ narration: z.string(), count: z.number(), balanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.seaCreatures);
      const byId = new Map(all.map((r) => [r.id, r]));
      const rows = [...new Set(args.ids)].map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r) && r!.location !== "sold" && r!.location !== "cooked");
      if (rows.length === 0) throw new Error("Those creatures are not here anymore.");
      const label = rows[0]!.label;
      let usable = rows;
      if (args.action === "kitchen" || args.action === "cook") usable = rows.filter((r) => r.canCook === 1);
      if (args.action === "tank") usable = rows.filter((r) => r.canTank === 1 && r.location !== "tank");
      if (args.action === "cook") usable = usable.filter((r) => r.location === "kitchen");
      if (usable.length === 0) {
        throw new Error(args.action === "tank"
          ? `Can't put in tank: the ${label} can't go in your tank, or it is already there.`
          : `You can't cook the ${label}.`);
      }
      if (args.action === "tank") {
        const inTank = all.filter((r) => r.location === "tank").length;
        const room = Math.max(0, tankCapacity(p) - inTank);
        if (room === 0) throw new Error(`Can't put in tank: your tank is full at ${inTank} creatures.`);
        usable = usable.slice(0, room);
      }
      const dest = args.action === "sell" ? "sold" : args.action === "cook" ? "cooked" : args.action;
      const total = usable.reduce((sum, r) => sum + r.sellPriceCents, 0);
      const balance = args.action === "sell" ? p.moneyCents + total : p.moneyCents;
      const statements: BatchItem<"sqlite">[] = usable.map((r) =>
        db.update(schema.seaCreatures).set({ location: dest }).where(eq(schema.seaCreatures.id, r.id)));
      if (args.action === "sell") {
        statements.push(db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)));
      }
      if (args.action === "cook") {
        statements.push(db.update(schema.player).set({
          hunger: clampNeed(p.hunger + 30),
          mealsCooked: p.mealsCooked + usable.length,
          knowCooking: p.knowCooking + usable.length,
        }).where(eq(schema.player.id, p.id)));
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      const n = usable.length;
      const narration =
        args.action === "sell"
          ? `Sold ${n} ${label} to the Sea Shop for $${(total / 100).toFixed(2)} altogether. Your new balance is $${(balance / 100).toFixed(2)}.`
          : args.action === "kitchen"
            ? `You take ${n} ${label} out to the kitchen, ready to cook.`
            : args.action === "tank"
              ? `${n} ${label} go into your home aquarium and settle into the water.`
              : `You cook ${n} ${label} and eat them hot and fresh. Delicious.`;
      return { narration, count: n, balanceCents: balance };
    },
  }),

  moveSeaCreature: defineAction({
    description: "Moves one sea creature between the catch basket, the home tank, and the kitchen. Says plainly when a creature can't put in tank.",
    request: z.object({
      id: z.number().int().positive(),
      destination: z.enum(["tank", "kitchen"]),
    }),
    response: z.object({ narration: z.string(), ok: z.boolean() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.id, args.id));
      if (!row || row.location === "sold" || row.location === "cooked") throw new Error("That creature is not here anymore.");
      if (args.destination === "tank") {
        if (row.canTank !== 1) {
          return { ok: false, narration: `Can't put in tank: the ${row.label} can't go in your tank. You can take it to the kitchen to cook instead${row.canCook === 1 ? "" : ", or sell it at the Sea Shop"}.` };
        }
        const inTank = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.location, "tank"));
        if (row.location !== "tank" && inTank.length >= tankCapacity(p)) {
          return { ok: false, narration: `Can't put in tank: your tank is full at ${inTank.length} creatures. Cook or sell something first, or work toward a Marina Bay house with the massive outside aquarium.` };
        }
      }
      if (args.destination === "kitchen" && row.canCook !== 1) {
        return { ok: false, narration: `You can't cook the ${row.label} — that one belongs in the tank or back at the Sea Shop.` };
      }
      await db.update(schema.seaCreatures).set({ location: args.destination }).where(eq(schema.seaCreatures.id, row.id));
      ctx.invalidateQueries();
      return {
        ok: true,
        narration: args.destination === "tank"
          ? `The ${row.label} goes into your home aquarium and settles into the water.`
          : `You take the ${row.label} out to the kitchen, ready to cook.`,
      };
    },
  }),

  cookSeaCreature: defineAction({
    description: "Cooks one sea creature waiting in the kitchen and eats it, satisfying hunger.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ narration: z.string(), sound: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.id, args.id));
      if (!row || row.location !== "kitchen") throw new Error("That creature is not waiting in your kitchen. Take it out to cook first.");
      if (row.canCook !== 1) throw new Error(`You can't cook the ${row.label}.`);
      await db.batch([
        db.update(schema.seaCreatures).set({ location: "cooked" }).where(eq(schema.seaCreatures.id, row.id)),
        db.update(schema.player).set({
          hunger: clampNeed(p.hunger + 30),
          mealsCooked: p.mealsCooked + 1,
          knowCooking: p.knowCooking + 1,
        }).where(eq(schema.player.id, p.id)),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You cook the ${row.label} in your kitchen — sizzling in the pan with butter and a squeeze of lemon — and eat it hot and fresh. Delicious, and your cooking knowledge grows.`,
        sound: "sizzle",
      };
    },
  }),

  breedAllSeaCreatures: defineAction({
    description: "Breeds every eligible pair in the home aquarium at once. Babies are added to the tank and every pairing is written in the breeding journal.",
    request: z.object({}),
    response: z.object({ narration: z.string() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const inTank = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.location, "tank"));
      const bySpecies = new Map<string, typeof inTank>();
      for (const row of inTank) {
        if (row.breedable !== 1) continue;
        const list = bySpecies.get(row.species) ?? [];
        list.push(row);
        bySpecies.set(row.species, list);
      }
      const capacity = tankCapacity(p);
      const room = Math.max(0, capacity - inTank.length);
      if (room === 0) {
        return { narration: `Your tank is full at ${inTank.length} creatures, so there is no room for babies right now. Sell or cook a few, or work toward the massive house aquarium.` };
      }
      const statements: BatchItem<"sqlite">[] = [];
      const lines: string[] = [];
      let babiesTotal = 0;
      for (const [species, rows] of bySpecies.entries()) {
        const pairs = Math.floor(rows.length / 2);
        if (pairs === 0) continue;
        const sp = seaSpeciesById(species);
        if (!sp) continue;
        let babies = 0;
        for (let i = 0; i < pairs; i++) {
          babies += species === "shrimp" ? 4 + Math.floor(Math.random() * 7)
            : species === "snail" ? 3 + Math.floor(Math.random() * 6)
            : 3 + Math.floor(Math.random() * 5);
        }
        babies = Math.min(babies, room - babiesTotal);
        if (babies <= 0) break;
        babiesTotal += babies;
        for (let i = 0; i < babies; i++) {
          statements.push(db.insert(schema.seaCreatures).values({
            species: sp.id, label: `baby ${sp.label}`, rarity: sp.rarity, size: sp.size,
            location: "tank", source: "bred in your aquarium",
            sellPriceCents: Math.max(100, Math.round(sp.sellPriceCents * 0.7)),
            canTank: sp.canTank ? 1 : 0, canCook: sp.canCook ? 1 : 0,
            breedable: sp.breedable ? 1 : 0,
          }));
        }
        const note = `${pairs} pair${pairs === 1 ? "" : "s"} of ${sp.label} made ${babies} babies.`;
        statements.push(db.insert(schema.breedingJournal).values({
          species: sp.id, label: sp.label, babies, note,
        }));
        lines.push(note);
      }
      if (babiesTotal === 0) {
        return { narration: "No eligible pairs in the tank yet. Breeding needs two of the same kind that can breed — shrimp, little fish, snails, clownfish, seahorses, and a few more. Your starter pairs are already in the tank." };
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return {
        narration: `Breed all! ${lines.join(" ")} That is ${babiesTotal} new babies in your aquarium, all written down in your breeding journal. Keep them, cook some when they grow, or sell them at the Sea Shop.`,
      };
    },
  }),

  careForAquarium: defineAction({
    description: "Care for all: feeds every creature in the home aquarium and fixes what the tank needs — filters, water, and cleaning.",
    request: z.object({}),
    response: z.object({ narration: z.string() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const inTank = await db.select().from(schema.seaCreatures).where(eq(schema.seaCreatures.location, "tank"));
      await db.update(schema.player).set({ energy: clampNeed(p.energy - 3) }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      const where = p.homeKind === "house" && p.houseHasAquarium === 1
        ? "your massive outside aquarium"
        : "your outside aquarium";
      return {
        narration: `Care for all at ${where}: you feed all ${inTank.length} creatures, check the filter and get it humming clean, top up the water at just the right temperature, wipe the glass, and tidy the gravel. Everyone is fed, the water is clear, and the whole tank looks happy.`,
      };
    },
  }),

  buyNet: defineAction({
    description: "Buys one casting net at Fresh and Go — grocery store: small, medium, or large. The net is automatically equipped to the player when bought, ready for the pier or Casting Dock with no closet step. Nets never tear.",
    request: z.object({ size: z.enum(["small", "medium", "large"]) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const prices = { small: 1500, medium: 3000, large: 6000 } as const;
      const price = prices[args.size];
      if (p.moneyCents < price) {
        throw new Error(`A ${args.size} net costs $${(price / 100).toFixed(2)}, and you have $${(p.moneyCents / 100).toFixed(2)}.`);
      }
      await db.batch([
        db.update(schema.player).set({ moneyCents: p.moneyCents - price }).where(eq(schema.player.id, p.id)),
        db.insert(schema.nets).values({ size: args.size, location: "owned", equipped: 1 }),
      ]);
      ctx.invalidateQueries();
      return {
        narration: `You buy a ${args.size} casting net for $${(price / 100).toFixed(2)} at Fresh and Go — grocery store, and it is automatically equipped to you — no closet, no extra steps, it is with you and ready. ${args.size === "large" ? "A large net can catch massive things. " : ""}Nets never tear or rip. Set it out at the pier or leave it at the Casting Dock — up to 12 nets at once, any mix you want.`,
      };
    },
  }),

  setNet: defineAction({
    description: "Sets one owned net out at the pier or leaves it at the Casting Dock. Up to 12 nets set out at once, any mix.",
    request: z.object({
      id: z.number().int().positive(),
      location: z.enum(["pier", "dock"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [net] = await db.select().from(schema.nets).where(eq(schema.nets.id, args.id));
      if (!net) throw new Error("That net is not yours.");
      if (net.location !== "owned") throw new Error(`That ${net.size} net is already set out. Retrieve it first.`);
      const all = await db.select().from(schema.nets);
      const setOut = all.filter((n) => n.location !== "owned").length;
      if (setOut >= 12) {
        throw new Error("You already have 12 nets set out — that is the most at once, any mix. Retrieve some nets first.");
      }
      await db.update(schema.nets).set({ location: args.location, setAt: new Date() }).where(eq(schema.nets.id, net.id));
      ctx.invalidateQueries();
      return {
        narration: args.location === "pier"
          ? `You throw your ${net.size} net down from the pier into the water. That is ${setOut + 1} of 12 nets set out. Leave it as long as you like, then Retrieve nets to hear everything you caught.`
          : `You leave your ${net.size} net at the Casting Dock. That is ${setOut + 1} of 12 nets set out. Leave it there as long as you want — it catches a lot — then Retrieve nets to hear everything you caught.`,
      };
    },
  }),

  retrieveNets: defineAction({
    description: "Retrieves every net set out at the pier or the Casting Dock and reports everything caught. Catches wait in your catch basket for tank, cook, or sell choices.",
    request: z.object({ location: z.enum(["pier", "dock"]) }),
    response: z.object({ narration: z.string(), caughtCount: z.number() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const setOut = await db.select().from(schema.nets).where(eq(schema.nets.location, args.location));
      if (setOut.length === 0) {
        throw new Error(args.location === "pier"
          ? "No nets are set out at the pier. Throw a net down first."
          : "No nets are left at the Casting Dock. Leave a net there first.");
      }
      const now = Date.now();
      const statements: BatchItem<"sqlite">[] = [];
      const caughtLabels: string[] = [];
      let totalSell = 0;
      for (const net of setOut) {
        const soakMinutes = net.setAt ? Math.max(0, (now - net.setAt.getTime()) / 60000) : 0;
        const soakBonus = args.location === "dock"
          ? Math.min(6, Math.floor(soakMinutes / 5) + 2)
          : Math.min(3, Math.floor(soakMinutes / 10));
        for (const sp of catchForNet(net.size, soakBonus)) {
          caughtLabels.push(`${sp.label} (${sp.rarity}${sp.size === "massive" ? ", massive" : ""})`);
          totalSell += sp.sellPriceCents;
          statements.push(db.insert(schema.seaCreatures).values({
            species: sp.id, label: sp.label, rarity: sp.rarity, size: sp.size,
            location: "catch",
            source: args.location === "pier" ? "caught at the pier" : "caught at the Casting Dock",
            sellPriceCents: sp.sellPriceCents,
            canTank: sp.canTank ? 1 : 0, canCook: sp.canCook ? 1 : 0,
            breedable: sp.breedable ? 1 : 0,
          }));
        }
        statements.push(db.update(schema.nets).set({ location: "owned", setAt: null }).where(eq(schema.nets.id, net.id)));
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      const where = args.location === "pier" ? "the pier" : "the Casting Dock";
      return {
        narration: `Retrieve nets at ${where}: you haul in ${setOut.length} net${setOut.length === 1 ? "" : "s"} — none of them torn, nets never tear — and here is everything you caught, ${caughtLabels.length} in all: ${caughtLabels.join("; ")}. Together they would sell for about $${(totalSell / 100).toFixed(2)} at the Sea Shop. They are waiting in your catch basket below: put each one in your tank, take it to cook, or sell it at the Sea Shop. Anything that can't put in tank will tell you so.`,
        caughtCount: caughtLabels.length,
      };
    },
  }),

  walkBeach: defineAction({
    description: "Walks one stretch of the endless Harbor Bay beach, collecting shells in the basket someone gave you. Each shell shows its rarity with its own sell-or-keep choice.",
    request: z.object({}),
    response: z.object({ narration: z.string(), beachSteps: z.number() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const steps = p.beachSteps + 1;
      const finds: string[] = [];
      const statements: BatchItem<"sqlite">[] = [
        db.update(schema.player).set({ beachSteps: steps, energy: clampNeed(p.energy - 1) }).where(eq(schema.player.id, p.id)),
      ];
      const findCount = Math.random() < 0.35 ? 2 : 1;
      for (let i = 0; i < findCount; i++) {
        const find = pickShellFind();
        finds.push(`${find.name} — ${find.rarity}, sells for $${(find.sellPriceCents / 100).toFixed(2)}`);
        statements.push(db.insert(schema.shells).values({
          name: find.name, rarity: find.rarity, status: "basket",
          sellPriceCents: find.sellPriceCents,
        }));
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return {
        narration: `You walk stretch ${steps} of the endless beach, waves rolling in soft beside you, your basket swinging. In the wet sand you find: ${finds.join("; and ")}. Each shell is in your basket below with its own sell or keep choice. Keep walking as long as you like — the beach never ends — or go back to the beginning, or Auto Walk anywhere from where you stop.`,
        beachSteps: steps,
      };
    },
  }),

  beachBackToBeginning: defineAction({
    description: "Walks back to the beginning of the Harbor Bay beach.",
    request: z.object({}),
    response: z.object({ narration: z.string() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.player).set({ beachSteps: 0 }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return { narration: "You turn around and walk back to the beginning of the beach, right where the path comes down from Harbor Bay. The waves keep rolling in, soft and steady." };
    },
  }),

  shellChoice: defineAction({
    description: "Makes the sell-or-keep choice for one shell, or takes a kept shell to be crafted into something cool.",
    request: z.object({
      id: z.number().int().positive(),
      choice: z.enum(["sell", "keep", "craft"]),
      craftInto: z.enum(["seashell brooch", "shell necklace", "shell bracelet", "shell keychain", "shell wind chime"]).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [shell] = await db.select().from(schema.shells).where(eq(schema.shells.id, args.id));
      if (!shell || shell.status === "sold" || shell.status === "crafted") throw new Error("That shell is not in your basket anymore.");
      if (args.choice === "sell") {
        const balance = p.moneyCents + shell.sellPriceCents;
        await db.batch([
          db.update(schema.player).set({ moneyCents: balance }).where(eq(schema.player.id, p.id)),
          db.update(schema.shells).set({ status: "sold" }).where(eq(schema.shells.id, shell.id)),
        ]);
        ctx.invalidateQueries();
        return { narration: `You sell the ${shell.name} (${shell.rarity}) for $${(shell.sellPriceCents / 100).toFixed(2)}. Your new balance is $${(balance / 100).toFixed(2)}.` };
      }
      if (args.choice === "keep") {
        await db.update(schema.shells).set({ status: "kept" }).where(eq(schema.shells.id, shell.id));
        ctx.invalidateQueries();
        return { narration: `You keep the ${shell.name} (${shell.rarity}). It goes in your kept shells at home — or take it to be made into something cool, like a seashell brooch.` };
      }
      const made = args.craftInto ?? "seashell brooch";
      await db.batch([
        db.update(schema.shells).set({ status: "crafted", craftedInto: made }).where(eq(schema.shells.id, shell.id)),
        db.insert(schema.wardrobeItems).values({
          name: `${made} made from a ${shell.name}`,
          type: made,
          category: made === "seashell brooch" || made === "shell necklace" || made === "shell bracelet" ? "accessory" : "other",
          color: shell.rarity,
          priceCents: shell.sellPriceCents * 2,
          equipped: 0,
        }),
      ]);
      ctx.invalidateQueries();
      return { narration: `You take the ${shell.name} to the shell crafter, who turns it into a ${made} while you listen to the little tools tap and polish. It is yours now, in your clothing closet${made === "seashell brooch" ? " — wear it like your other brooches" : ""}.` };
    },
  }),

  cleanBeachShift: defineAction({
    description: "Works 10 minutes as the Harbor Bay beach cleaner and earns $25. Requires the Beach cleaner job.",
    request: z.object({}),
    response: z.object({ narration: z.string(), balanceCents: z.number() }),
    async handler(ctx) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.currentJob !== "beach-cleaner") {
        throw new Error("Apply for the Beach cleaner job first — Jobs list at home or the Job Center job board — then clean the beach here for $25 every 10 minutes.");
      }
      const balance = p.moneyCents + 2500;
      await db.update(schema.player).set({
        moneyCents: balance,
        energy: clampNeed(p.energy - 8),
        hunger: clampNeed(p.hunger - 5),
      }).where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `You clean the beach for 10 minutes: litter into the bag, sand raked smooth, the shore left beautiful with the waves rolling in beside you. Beach cleaner pay is $25.00 every 10 minutes — your new balance is $${(balance / 100).toFixed(2)}.`,
        balanceCents: balance,
      };
    },
  }),

  buyHouse: defineAction({
    description: "Buys one of the 40 numbered Marina Bay beach houses (ten each of 1, 2, 3, and 4 bedrooms; wraparound porch and massive outside aquarium in every mix) outright or with a Harbor Bank house loan (10% down, the rest on loan). Players can own as many houses as they can afford or get loans for, and customize a bought house however they like. moveIn chooses whether this becomes the home they live in.",
    request: z.object({
      houseNumber: z.number().int().min(1).max(40),
      useLoan: z.boolean().optional(),
      moveIn: z.boolean().optional(),
    }),
    response: z.object({ narration: z.string(), balanceCents: z.number(), loanBalanceCents: z.number() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const house = houseFor(args.houseNumber);
      const owned = await db.select().from(schema.ownedHouses);
      const already = owned.some((h) => h.houseNumber === args.houseNumber)
        || (p.homeKind === "house" && p.houseNumber === args.houseNumber);
      const moveIn = args.moveIn !== false;
      if (already) {
        if (moveIn && !(p.homeKind === "house" && p.houseNumber === args.houseNumber)) {
          const ownedRow = owned.find((h) => h.houseNumber === args.houseNumber);
          const bedrooms = ownedRow?.bedrooms ?? house.bedrooms;
          const hasAquarium = ownedRow ? ownedRow.hasAquarium === 1 : house.hasAquarium;
          const hasPorch = ownedRow ? ownedRow.hasPorch === 1 : house.hasPorch;
          await db.update(schema.player).set({
            homeKind: "house", houseNumber: house.number,
            houseBedrooms: bedrooms, houseHasAquarium: hasAquarium ? 1 : 0,
            houseHasPorch: hasPorch ? 1 : 0,
            petFriendly: 1, hasAquarium: 1,
          }).where(eq(schema.player.id, p.id));
          ctx.invalidateQueries();
          return { narration: `You move into House ${house.number} in Marina Bay — one of your own houses, ${bedrooms} bedroom${bedrooms === 1 ? "" : "s"} and ${bedrooms} bathroom${bedrooms === 1 ? "" : "s"}, with ${houseFeaturesText({ hasPorch, hasAquarium })}, waves audible all the time. Customize it however you like.`, balanceCents: p.moneyCents, loanBalanceCents: p.loanBalanceCents };
        }
        throw new Error(`House ${args.houseNumber} is already one of your houses. You can buy as many other houses as you can afford or get a Harbor Bank loan for.`);
      }
      const useLoan = args.useLoan === true;
      const downCents = useLoan ? Math.round(house.priceCents * 0.1) : house.priceCents;
      const loanCents = useLoan ? house.priceCents - downCents : 0;
      if (p.moneyCents < downCents) {
        throw new Error(useLoan
          ? `A Harbor Bank house loan for House ${house.number} needs a 10% down payment of $${(downCents / 100).toFixed(2)} (the house costs $${(house.priceCents / 100).toFixed(2)}), and you have $${(p.moneyCents / 100).toFixed(2)} in cash. Jobs, quests, rare catches, and shell selling all add up — or withdraw cash at the ATM next to Harbor Bank.`
          : `House ${house.number} costs $${(house.priceCents / 100).toFixed(2)}, and you have $${(p.moneyCents / 100).toFixed(2)} in cash. You can buy it with a Harbor Bank house loan instead: 10% down ($${(Math.round(house.priceCents * 0.1) / 100).toFixed(2)}), and the bank loans the rest.`);
      }
      const balance = p.moneyCents - downCents;
      const loanBalance = p.loanBalanceCents + loanCents;
      const updates: Partial<typeof schema.player.$inferInsert> = {
        moneyCents: balance, loanBalanceCents: loanBalance,
      };
      if (moveIn) {
        updates.homeKind = "house";
        updates.houseNumber = house.number;
        updates.houseBedrooms = house.bedrooms;
        updates.houseHasAquarium = house.hasAquarium ? 1 : 0;
        updates.houseHasPorch = house.hasPorch ? 1 : 0;
        updates.petFriendly = 1;
        updates.hasAquarium = 1;
      }
      await db.batch([
        db.update(schema.player).set(updates).where(eq(schema.player.id, p.id)),
        db.insert(schema.ownedHouses).values({
          houseNumber: house.number, bedrooms: house.bedrooms,
          hasAquarium: house.hasAquarium ? 1 : 0,
          hasPorch: house.hasPorch ? 1 : 0,
          priceCents: house.priceCents, loanCents,
        }),
      ]);
      ctx.invalidateQueries();
      const loanText = useLoan
        ? ` Harbor Bank approved your house loan: you paid the 10% down payment of $${(downCents / 100).toFixed(2)} and the bank loaned $${(loanCents / 100).toFixed(2)}. Total house loan owed: $${(loanBalance / 100).toFixed(2)} — repay it any time at Harbor Bank.`
        : ` You paid $${(house.priceCents / 100).toFixed(2)} outright, no loan.`;
      return {
        narration: `House ${house.number} in Marina Bay is yours${moveIn ? " — you live here now" : " — added to your houses; move in whenever you like"}. ${house.bedrooms} bedroom${house.bedrooms === 1 ? "" : "s"} and ${house.bathrooms} bathroom${house.bathrooms === 1 ? "" : "s"}, a big kitchen with fridge, microwave, stove, and oven, walk-in closets, and a washer and dryer, near the beach so you hear the waves all the time. It has ${houseFeaturesText(house)}. Customize it however you like: tear off the flooring, put in new flooring, repaint, add or remove the porch or aquarium, anything.${loanText} Cash in hand: $${(balance / 100).toFixed(2)}. You can buy as many houses as you can afford or get loans for.`,
        balanceCents: balance, loanBalanceCents: loanBalance,
      };
    },
  }),

  visitHouse: defineAction({
    description: "Walks over to visit a numbered Marina Bay beach house.",
    request: z.object({ houseNumber: z.number().int().min(1).max(40) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const house = houseFor(args.houseNumber);
      const ownedRows = await ctx.db<typeof schema>().select().from(schema.ownedHouses);
      const yours = (p.homeKind === "house" && p.houseNumber === args.houseNumber)
        || ownedRows.some((h) => h.houseNumber === args.houseNumber);
      return {
        narration: yours
          ? `You walk over to House ${args.houseNumber} — one of your own beach houses, ${house.bedrooms} bedroom${house.bedrooms === 1 ? "" : "s"}, with ${houseFeaturesText(house)}, waves rolling in behind you. Home.`
          : `You walk over to House ${args.houseNumber} in Marina Bay: a beach house, ${house.bedrooms} bedroom${house.bedrooms === 1 ? "" : "s"} and ${house.bathrooms} bathroom${house.bathrooms === 1 ? "" : "s"}, with ${houseFeaturesText(house)}, and the waves audible the whole way. ${house.priceCents <= p.moneyCents ? `It costs $${(house.priceCents / 100).toFixed(2)} — you could buy it.` : `It costs $${(house.priceCents / 100).toFixed(2)} — a goal to work toward.`} You knock, say hello, and enjoy the sea air a while.`,
      };
    },
  }),

  redecorateHouse: defineAction({
    description: "Customizes the player's own Marina Bay beach house however they like: repaint the walls, tear off the flooring, put in new flooring, add or remove a wraparound porch, add or remove the massive outside aquarium — anything. Owners only, for the house they live in.",
    request: z.object({
      wallColor: z.string().trim().min(1).max(60).optional(),
      flooring: z.string().trim().min(1).max(60).optional(),
      tearOffFlooring: z.boolean().optional(),
      hasPorch: z.boolean().optional(),
      hasAquarium: z.boolean().optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      if (p.homeKind !== "house" || !p.houseNumber) throw new Error("Buy a Marina Bay beach house first — then customize it however you like.");
      const updates: Partial<typeof schema.player.$inferInsert> = {};
      const changes: string[] = [];
      if (args.wallColor) { updates.houseWallColor = args.wallColor; changes.push(`walls repainted ${args.wallColor}`); }
      if (args.tearOffFlooring) {
        updates.houseFlooring = "torn off — bare subfloor, ready for new flooring";
        changes.push("old flooring torn off, bare subfloor ready for new flooring");
      } else if (args.flooring) {
        updates.houseFlooring = args.flooring;
        changes.push(`new ${args.flooring} flooring put in`);
      }
      if (args.hasPorch !== undefined) {
        updates.houseHasPorch = args.hasPorch ? 1 : 0;
        changes.push(args.hasPorch ? "a wraparound porch built on" : "the wraparound porch taken off");
      }
      if (args.hasAquarium !== undefined) {
        updates.houseHasAquarium = args.hasAquarium ? 1 : 0;
        changes.push(args.hasAquarium ? "a massive, massive outside aquarium added, with a Care for all button" : "the massive outside aquarium taken out");
      }
      if (changes.length === 0) throw new Error("Pick a change first — wall color, flooring, porch, or aquarium.");
      await db.update(schema.player).set(updates).where(eq(schema.player.id, p.id));
      // Keep the owned-house record in step, so moving out and back
      // in keeps every customization.
      const ownedUpdates: Partial<typeof schema.ownedHouses.$inferInsert> = {};
      if (args.hasPorch !== undefined) ownedUpdates.hasPorch = args.hasPorch ? 1 : 0;
      if (args.hasAquarium !== undefined) ownedUpdates.hasAquarium = args.hasAquarium ? 1 : 0;
      if (Object.keys(ownedUpdates).length > 0) {
        await db.update(schema.ownedHouses).set(ownedUpdates)
          .where(eq(schema.ownedHouses.houseNumber, p.houseNumber));
      }
      ctx.invalidateQueries();
      return {
        narration: `Done — House ${p.houseNumber} customized your way: ${changes.join("; ")}. It is your home; tear out, replace, or add anything you like.`,
      };
    },
  }),

  sendGiftBasket: defineAction({
    description: "Fills a basket you own and gives it to a visiting friend, or sends it to a friend by typing their house number.",
    request: z.object({
      itemId: z.number().int().positive(),
      houseNumber: z.number().int().min(1).max(40).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, args.itemId));
      if (!item) throw new Error("That basket is not in your linen closet.");
      if (!item.name.toLowerCase().includes("basket")) throw new Error("That is not a basket. Gift baskets and shell baskets live in the basket aisle at Fresh and Go — grocery store.");
      const note = args.houseNumber
        ? `Sent to House ${args.houseNumber} in Marina Bay.`
        : "Given to a visiting friend at home.";
      await db.batch([
        db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, item.id)),
        db.insert(schema.giftBasketSends).values({
          basketName: item.name,
          houseNumber: args.houseNumber ?? null,
          note,
        }),
      ]);
      ctx.invalidateQueries();
      return {
        narration: args.houseNumber
          ? `You fill the ${item.name.toLowerCase()} with good things, tie it with ribbon, and send it to your friend at House ${args.houseNumber} in Marina Bay. It arrives with a knock and a smile.`
          : `You fill the ${item.name.toLowerCase()} with good things and give it to your visiting friend, who hugs it like treasure.`,
      };
    },
  }),


  putInBasket: defineAction({
    description: "Puts anything you own — food, treats, any thing at all — into a gift basket you grabbed from your supplies closet.",
    request: z.object({ itemId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.wardrobeItems);
      const basket = rows.find(
        (r) => r.name.toLowerCase().includes("gift basket") && r.homePlace !== "gift-basket",
      );
      if (!basket) {
        throw new Error("Grab a gift basket first: gift baskets live in the basket aisle at Fresh and Go — grocery store, and in your supplies closet once you own one. Open your supplies closet and tap Grab gift basket.");
      }
      const item = rows.find((r) => r.id === args.itemId);
      if (!item) throw new Error("That thing is not in your supplies closet.");
      if (item.id === basket.id) throw new Error("The basket cannot go inside itself.");
      if (item.homePlace === "gift-basket") throw new Error(`The ${item.name.toLowerCase()} is already in your gift basket.`);
      await db.update(schema.wardrobeItems)
        .set({ homePlace: "gift-basket", equipped: 0 })
        .where(eq(schema.wardrobeItems.id, item.id));
      ctx.invalidateQueries();
      const count = rows.filter((r) => r.homePlace === "gift-basket").length + 1;
      return {
        narration: `You put the ${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()} in your gift basket. The basket now holds ${count} thing${count === 1 ? "" : "s"}. Put in anything you like — food, treats, clothing, cute things — then send it from the Apartments tab.`,
      };
    },
  }),

  takeOutOfBasket: defineAction({
    description: "Takes a thing back out of your gift basket and puts it back in your supplies closet.",
    request: z.object({ itemId: z.number().int().positive() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.wardrobeItems)
        .where(eq(schema.wardrobeItems.id, args.itemId)).limit(1);
      if (!item || item.homePlace !== "gift-basket") {
        throw new Error("That thing is not in your gift basket.");
      }
      await db.update(schema.wardrobeItems)
        .set({ homePlace: "" })
        .where(eq(schema.wardrobeItems.id, item.id));
      ctx.invalidateQueries();
      return { narration: `You take the ${item.name.toLowerCase()} back out of the gift basket and put it in your supplies closet.` };
    },
  }),

  emptyGiftBasket: defineAction({
    description: "After a customized gift basket is sent, the basket and everything that was in it leave your supplies closet — they are on their way to the other player.",
    request: z.object({ itemIds: z.array(z.number().int().positive()).max(24) }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.wardrobeItems);
      const basket = rows.find(
        (r) => r.name.toLowerCase().includes("gift basket") && r.homePlace !== "gift-basket",
      );
      for (const id of args.itemIds) {
        await db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, id));
      }
      if (basket) {
        await db.delete(schema.wardrobeItems).where(eq(schema.wardrobeItems.id, basket.id));
      }
      ctx.invalidateQueries();
      return { narration: "Your gift basket, with everything you put in it, is on its way." };
    },
  }),

  buyGiftCombo: defineAction({
    description: "Buys a ready-made cute gift to send another player: a basket of goodies, a random basket, chocolate and a teddy bear, a decorative mug, or another combo. The contents are returned so the gift can be sent to wait by their front door.",
    request: z.object({
      combo: z.enum(["goodies", "random", "chocolate-teddy", "mug", "cozy", "beach"]),
    }),
    response: z.object({
      narration: z.string(),
      title: z.string(),
      contents: z.array(z.object({
        name: z.string(), type: z.string(),
        category: z.enum(CATEGORIES), color: z.string(), priceCents: z.number(),
      })),
    }),
    async handler(ctx, args) {
      const p = await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const item = (name: string, type: string, category: Category, priceCents: number, color = "") =>
        ({ name, type, category, priceCents, color });
      const combos: Record<string, { title: string; priceCents: number; contents: ReturnType<typeof item>[] }> = {
        goodies: {
          title: "basket of goodies", priceCents: 2500,
          contents: [
            item("chocolate truffles", "candy", "food", 900),
            item("butter cookies", "cookies", "food", 700),
            item("strawberry jam", "jam", "food", 600),
            item("sparkling lemonade", "drink", "food", 500),
            item("gift basket with ribbon", "basket", "other", 800),
          ],
        },
        random: {
          title: "random surprise basket", priceCents: 2000,
          contents: [],
        },
        "chocolate-teddy": {
          title: "chocolate and a teddy bear", priceCents: 2200,
          contents: [
            item("box of chocolates", "candy", "food", 1000),
            item("soft teddy bear", "plush", "toy", 1200, "warm brown"),
          ],
        },
        mug: {
          title: "decorative mug gift", priceCents: 1500,
          contents: [
            item("decorative mug with seashells", "mug", "other", 900, "seafoam green"),
            item("hot chocolate mix", "drink", "food", 600),
          ],
        },
        cozy: {
          title: "cozy night basket", priceCents: 3000,
          contents: [
            item("soft throw blanket", "blanket", "other", 1600, "dusty blue"),
            item("vanilla candle", "candle", "other", 700),
            item("chamomile tea", "tea", "food", 700),
          ],
        },
        beach: {
          title: "beach day basket", priceCents: 2400,
          contents: [
            item("beach towel", "towel", "other", 900, "striped coral"),
            item("sunscreen", "supply", "supply", 600),
            item("seashell necklace", "jewelry", "accessory", 900),
          ],
        },
      };
      const combo = combos[args.combo]!;
      if (args.combo === "random") {
        const pool = [
          item("gummy bears", "candy", "food", 500),
          item("lemon drops", "candy", "food", 450),
          item("tiny plush turtle", "plush", "toy", 900, "sea green"),
          item("scented soap bar", "soap", "supply", 600, "lavender"),
          item("picture postcard of Harbor Bay", "postcard", "other", 300),
          item("chocolate bar", "candy", "food", 400),
          item("fuzzy socks", "socks", "accessory", 700, "pink"),
          item("mini puzzle", "puzzle", "toy", 800),
        ];
        const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
        combo.contents = [...picked, item("gift basket with ribbon", "basket", "other", 800)];
      }
      if (p.moneyCents < combo.priceCents) {
        throw new Error(`The ${combo.title} costs $${(combo.priceCents / 100).toFixed(2)} and you have $${(p.moneyCents / 100).toFixed(2)}. Earn a little more first — quests pay every day.`);
      }
      await db.update(schema.player)
        .set({ moneyCents: p.moneyCents - combo.priceCents })
        .where(eq(schema.player.id, p.id));
      ctx.invalidateQueries();
      return {
        narration: `You buy the ${combo.title} for $${(combo.priceCents / 100).toFixed(2)}: ${combo.contents.map((i) => i.name).join(", ")}.`,
        title: combo.title,
        contents: combo.contents,
      };
    },
  }),

  addCollectedGift: defineAction({
    description: "Puts everything from a collected front-door gift into your supplies closet, once per gift.",
    request: z.object({
      giftId: z.number().int().positive(),
      contents: z.array(z.object({
        name: z.string().trim().min(1).max(120),
        type: z.string().trim().max(60),
        category: z.enum(CATEGORIES),
        color: z.string().trim().max(80),
        priceCents: z.number().int().min(0).max(1000000),
      })).min(1).max(24),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      await requirePlayer(ctx);
      const db = ctx.db<typeof schema>();
      const marker = `collected-gift:${args.giftId}`;
      const done = await db.select().from(schema.completedQuests)
        .where(eq(schema.completedQuests.questId, marker)).limit(1);
      if (done.length > 0) {
        return { narration: "That gift is already in your supplies closet." };
      }
      for (const item of args.contents) {
        await db.insert(schema.wardrobeItems).values({
          name: item.name, type: item.type || "gift", category: item.category,
          color: item.color, priceCents: item.priceCents, equipped: 0, homePlace: "",
        });
      }
      await db.insert(schema.completedQuests).values({ questId: marker }).onConflictDoNothing();
      ctx.invalidateQueries();
      return {
        narration: `Everything from the gift is in your supplies closet now: ${args.contents.map((i) => i.name).join(", ")}.`,
      };
    },
  }),

  // People tab, 18 Pro phone, texts, calls, and real voice chat.
  ...phoneActions,
  // Apartments directory, door visits, invites, together, nearby,
  // gifts, and real phone notifications (shared database).
  ...socialActions,
} satisfies ActionsModule;
