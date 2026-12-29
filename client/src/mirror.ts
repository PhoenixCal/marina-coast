// The honest talking mirror. It looks at the colors of the outfit being
// tried on and says, kindly and honestly, whether they go together — and
// when they don't, it suggests a color that would work better.
//
// Selena (2026-12-28): the mirror at HOME only gives color-matching
// suggestions and feedback on the actual outfit — it must NEVER offer
// to bring an assistant. The assistant offer belongs only to the
// clothing store mirror, where accepting has a shop assistant bring
// that piece over.

export interface MirrorPiece {
  id: number;
  name: string;
  type: string;
  category: string;
  color: string;
  priceCents: number;
}

export interface MirrorVerdict {
  headline: string;
  detail: string;
  /** When set, the mirror is suggesting a swap: replace this piece's color. */
  suggestion: { pieceId: number; color: string; pieceName: string } | null;
}

const NEUTRALS = new Set([
  "white", "cream", "black", "charcoal", "gray", "grey", "silver", "tan", "brown", "nude", "beige", "pearly",
]);

/** Reduce a color name to its base hue, so shades are judged as the
 *  color they really are: light pink and sparkly pink are pink,
 *  navy blue and sky blue are blue, cranberry red is red. */
function baseColor(color: string): string {
  const c = color.toLowerCase().replace(/^(sparkly|pearly)\s+/, "").trim();
  if (!c) return "";
  if (NEUTRALS.has(c) || c.endsWith(" gray") || c.endsWith(" grey")) return "neutral";
  if (c.includes("magenta") || c === "hot pink") return "magenta";
  if (c.includes("pink")) return "pink";
  if (c.includes("coral")) return "coral";
  if (c.includes("orange") || c.includes("peach") || c === "rust") return "orange";
  if (c.includes("burgundy") || c.includes("maroon") || c.includes("cranberry")) return "burgundy";
  if (c.includes("red")) return "red";
  if (c.includes("mustard") || c.includes("yellow") || c === "gold") return "yellow";
  if (c.includes("teal") || c.includes("turquoise") || c.includes("aqua")) return "teal";
  if (c.includes("green") || c.includes("olive") || c.includes("mint") || c.includes("sage")) return "green";
  if (c.includes("blue") || c.includes("navy") || c.includes("denim")) return "blue";
  if (c.includes("purple") || c.includes("lavender") || c.includes("lilac")) return "purple";
  return "other";
}

/** Vivid pairs that genuinely fight. Warm against cool is NOT a
 *  clash by itself — pink with blue jeans is a classic match, and
 *  the old warm/cool rule called Selena's starter outfit a fight. */
const CLASHES = new Set([
  "coral|magenta", "magenta|orange", "magenta|red", "orange|red",
  "magenta|yellow", "orange|purple", "purple|red", "coral|purple",
  "coral|red", "magenta|pink", "orange|pink",
]);
const pairKey = (a: string, b: string) => [a, b].sort().join("|");

type PairResult = "good" | "clash" | "festive" | "unknown";

function judgePair(a: MirrorPiece, b: MirrorPiece, season: string): PairResult {
  const ba = baseColor(a.color);
  const bb = baseColor(b.color);
  if (!ba || !bb || ba === "other" || bb === "other") return "unknown";
  if (ba === "neutral" || bb === "neutral") return "good";
  if (ba === bb) return "good";
  // True red with true green: festive in winter, competing otherwise.
  // Muted cousins (burgundy with sage) are not this pair and match fine.
  const redGreen =
    (a.color.toLowerCase().includes("red") && /emerald|forest/.test(b.color.toLowerCase())) ||
    (b.color.toLowerCase().includes("red") && /emerald|forest/.test(a.color.toLowerCase()));
  if (redGreen) return season === "winter" ? "festive" : "clash";
  if (CLASHES.has(pairKey(ba, bb))) return "clash";
  return "good";
}

/** A calm color that reliably goes with the piece staying on. */
function partnerFor(piece: MirrorPiece): string {
  const base = baseColor(piece.color);
  if (base === "blue" || base === "teal" || base === "green") return "cream";
  if (base === "pink" || base === "coral" || base === "orange" || base === "red" || base === "magenta") return "navy blue";
  return "white";
}

/** Smaller pieces are the ones to swap first: shoes and accessories
 *  before a bottom, a bottom before the top or dress. */
function swapRank(piece: MirrorPiece): number {
  if (piece.category === "accessory") return 0;
  if (piece.category === "shoes") return 1;
  if (piece.category === "bottom") return 2;
  return 3;
}

const describe = (p: MirrorPiece) => {
  const name = p.name.toLowerCase();
  if (!p.color || name.startsWith(p.color.toLowerCase())) return name;
  return `${p.color} ${name}`;
};

export function askMirror(pieces: MirrorPiece[], season: string, where: "home" | "store" = "store"): MirrorVerdict {
  if (pieces.length === 0) {
    return {
      headline: "The mirror is waiting.",
      detail: "Try something on first, and I'll tell you honestly how it looks.",
      suggestion: null,
    };
  }
  const outfitText = pieces.map((piece) => `the ${describe(piece)}`).join(", ");
  const main = pieces.find((piece) => ["dress", "top", "outerwear"].includes(piece.category));

  if (!main) {
    return {
      headline: "A good start!",
      detail: `I see ${outfitText}. Add a top or a dress and I'll judge the whole outfit.`,
      suggestion: null,
    };
  }
  if (pieces.length === 1) {
    return {
      headline: "That works beautifully on its own.",
      detail: `The ${describe(main)} suits you. Everything fits, no tugging, no fuss. Add one more piece if you'd like my full opinion.`,
      suggestion: null,
    };
  }

  // Judge EVERY pair actually worn or tried on — shoes and bows
  // included. The old mirror only compared top against bottom, so a
  // clashing pair of shoes was never even looked at.
  let clash: [MirrorPiece, MirrorPiece] | null = null;
  let festive = false;
  let unknown: MirrorPiece | null = null;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const result = judgePair(pieces[i]!, pieces[j]!, season);
      if (result === "clash" && !clash) clash = [pieces[i]!, pieces[j]!];
      if (result === "festive") festive = true;
      if (result === "unknown" && !unknown) {
        unknown = baseColor(pieces[i]!.color) === "other" || !pieces[i]!.color ? pieces[i]! : pieces[j]!;
      }
    }
  }

  if (clash) {
    const [first, second] = clash;
    const swap = swapRank(first) <= swapRank(second) ? first : second;
    const keep = swap === first ? second : first;
    const partner = partnerFor(keep);
    const redGreen = /red/.test(first.color.toLowerCase()) && /emerald|forest/.test(second.color.toLowerCase()) ||
      /red/.test(second.color.toLowerCase()) && /emerald|forest/.test(first.color.toLowerCase());
    const why = redGreen
      ? "that red and green read a little Christmassy, and it isn't winter"
      : `the ${first.color} and the ${second.color} are both shouting at once`;
    return {
      headline: "Honestly? They're fighting a little.",
      detail: where === "home"
        ? `Looking at ${outfitText}: ${why}. For a softer color match, ${partner} ${swap.type} instead of the ${describe(swap)} would calm it right down — that's my color suggestion, from your own closet whenever you like.`
        : `Looking at ${outfitText}: ${why}. ${partner[0]!.toUpperCase() + partner.slice(1)} ${swap.type} instead of the ${describe(swap)} would calm it right down. Want me to have the shop assistant bring it over?`,
      suggestion: where === "home" ? null : { pieceId: swap.id, color: partner, pieceName: swap.name },
    };
  }

  if (unknown) {
    return {
      headline: "I can see exactly what you have on.",
      detail: `That's ${outfitText}. I don't recognize the color name on the ${describe(unknown)}, so I won't pretend to judge that pairing.`,
      suggestion: null,
    };
  }

  if (festive) {
    return {
      headline: "Oh, that's festive!",
      detail: `Honestly? ${outfitText[0]!.toUpperCase() + outfitText.slice(1)} — red and green together, in winter, in Marina Coast? Pure Christmas. Perfect.`,
      suggestion: null,
    };
  }

  return {
    headline: "That matches — honestly, it does.",
    detail: `${outfitText[0]!.toUpperCase() + outfitText.slice(1)}: those colors sit together nicely. Easy, put-together, and I'd wear that out.`,
    suggestion: null,
  };
}

/** Colors the mirror can recognize at the start of a worn label like
 *  "blue button-up shirt, soft and neat" or "sky blue dress".
 *  Longest first so "sky blue" wins over "blue". */
const KNOWN_COLORS = [
  "charcoal gray", "cranberry red", "mustard yellow", "emerald green",
  "sage green", "royal blue", "navy blue", "sky blue", "sky-blue",
  "light gray", "light pink", "sunset-orange", "sea-glass blue",
  "dusty blue", "denim blue", "forest green", "mint green", "hot pink",
  "baby pink", "sparkly pink", "sparkly red", "sparkly blue",
  "sparkly purple", "sparkly white", "sparkly black", "sparkly gold",
  "white", "cream", "black", "gray", "grey", "silver", "tan", "brown",
  "nude", "beige", "red", "burgundy", "maroon", "coral", "yellow",
  "orange", "peach", "rust", "gold", "pink", "magenta", "navy", "blue",
  "teal", "turquoise", "aqua", "green", "olive", "mint", "purple",
  "lavender", "lilac", "pearly", "charcoal", "mustard",
].sort((a, b) => b.length - a.length);

export interface WornOutfit {
  wornTop: string | null;
  wornBottom: string | null;
  wornDress: string | null;
  wornShoes: string;
  wornAccessories: string;
}

/** Turn the player's ACTUAL worn labels into mirror pieces. This is
 *  the only source the home mirror judges from, so it can never name
 *  a color or piece the player is not wearing — a blue top is judged
 *  as the blue top it is, never as some pink top. */
export function wornPieces(outfit: WornOutfit): MirrorPiece[] {
  const pieces: MirrorPiece[] = [];
  let nextId = -1;
  const add = (label: string | null, category: string, type: string) => {
    if (!label) return;
    const lower = label.toLowerCase();
    const color = KNOWN_COLORS.find((c) => lower === c || lower.startsWith(`${c} `)) ?? "";
    const name = color ? label.slice(color.length).trim() : label;
    pieces.push({ id: nextId--, name: name || label, type, category, color, priceCents: 0 });
  };
  add(outfit.wornDress, "dress", "dress");
  if (!outfit.wornDress) {
    add(outfit.wornTop, "top", "top");
    add(outfit.wornBottom, "bottom", "bottom");
  }
  // Bare feet have no color to judge — never name them as a piece.
  if (outfit.wornShoes && outfit.wornShoes.toLowerCase() !== "bare feet") {
    add(outfit.wornShoes, "shoes", "shoes");
  }
  // Bows and brooches are part of the outfit too — the mirror names
  // them, so what it says matches the full outfit VoiceOver reads.
  // Accessories are stored joined with ", ", but one accessory's own
  // description can contain a comma too. Only split where a new
  // accessory plainly starts (a known color), so the mirror never
  // names a chopped-off fragment as if it were a piece.
  const accessoryStarts = KNOWN_COLORS.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const accessories = outfit.wornAccessories
    ? outfit.wornAccessories.split(new RegExp(`, (?=(?:${accessoryStarts}) )`, "i")).filter(Boolean)
    : [];
  for (const accessory of accessories) {
    add(accessory, "accessory", "accessory");
  }
  return pieces;
}

/** Plain list of everything actually being worn, accessories included. */
export function wornList(outfit: WornOutfit): string[] {
  return [
    outfit.wornDress ?? outfit.wornTop,
    outfit.wornDress ? null : outfit.wornBottom,
    outfit.wornShoes,
    outfit.wornAccessories || null,
  ].filter((part): part is string => Boolean(part));
}
