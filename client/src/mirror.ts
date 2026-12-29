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
  "white", "cream", "black", "charcoal gray", "light gray", "gray", "grey", "silver", "tan", "brown", "nude",
]);
const WARM = new Set([
  "red", "cranberry red", "burgundy", "coral", "mustard yellow", "yellow", "orange", "sunset-orange", "gold", "pink", "light pink", "magenta",
]);
const COOL = new Set([
  "navy", "navy blue", "blue", "sky blue", "sky-blue", "royal blue", "teal", "green", "emerald green", "sage green", "purple", "lavender",
]);

function family(color: string): "neutral" | "warm" | "cool" | "other" {
  if (NEUTRALS.has(color)) return "neutral";
  if (WARM.has(color)) return "warm";
  if (COOL.has(color)) return "cool";
  return "other";
}

/** A color that reliably goes with the given color. */
function partnerFor(color: string): string {
  const f = family(color);
  if (f === "warm") return "cream";
  if (f === "cool") return "white";
  return "navy blue";
}

const describe = (p: MirrorPiece) => `${p.color ? `${p.color} ` : ""}${p.name.toLowerCase()}`;

export function askMirror(pieces: MirrorPiece[], season: string, where: "home" | "store" = "store"): MirrorVerdict {
  const dress = pieces.find((p) => p.category === "dress");
  const top = pieces.find((p) => p.category === "top" || p.category === "outerwear");
  const bottom = pieces.find((p) => p.category === "bottom");
  const shoes = pieces.find((p) => p.category === "shoes");

  if (pieces.length === 0) {
    return {
      headline: "The mirror is waiting.",
      detail: "Try something on first, and I'll tell you honestly how it looks.",
      suggestion: null,
    };
  }

  const main: MirrorPiece | undefined = dress ?? top;
  const second: MirrorPiece | undefined = dress ? shoes : (bottom ?? shoes);

  if (!main) {
    return {
      headline: "A good start!",
      detail: `Those ${describe(pieces[0]!)} are lovely. Add a top or a dress and I'll judge the whole outfit.`,
      suggestion: null,
    };
  }
  if (!second) {
    return {
      headline: "That works beautifully on its own.",
      detail: `The ${describe(main)} suits you. Everything fits, no tugging, no fuss. Add one more piece if you'd like my full opinion.`,
      suggestion: null,
    };
  }

  const a = main.color;
  const b = second.color;
  const fa = family(a);
  const fb = family(b);
  const accessories = pieces.filter((piece) => piece.category === "accessory");
  const accessoryText = accessories.length > 0
    ? `, with the ${accessories.map(describe).join(" and the ")}`
    : "";
  const outfitText = `the ${describe(main)} with the ${describe(second)}${accessoryText}`;

  // Red and green: a clash most of the year — but festive at Christmas time.
  const redGreen =
    (WARM.has(a) && (a === "red" || a === "cranberry red") && b === "emerald green") ||
    (WARM.has(b) && (b === "red" || b === "cranberry red") && a === "emerald green");
  if (redGreen) {
    if (season === "winter") {
      return {
        headline: "Oh, that's festive!",
        detail: `Honestly? ${outfitText[0]!.toUpperCase() + outfitText.slice(1)} is pure Christmas. Red and green together, in winter, in Marina Coast? Perfect.`,
        suggestion: null,
      };
    }
    return {
      headline: "Hmm, that red and green are competing.",
      detail: where === "home"
        ? `${outfitText[0]!.toUpperCase() + outfitText.slice(1)} reads a little Christmassy, and it isn't winter. For a softer color match, a ${partnerFor(b)} piece instead of the ${describe(main)} would calm it right down — that's my color suggestion, from your own closet whenever you like.`
        : `${outfitText[0]!.toUpperCase() + outfitText.slice(1)} reads a little Christmassy, and it isn't winter. A ${partnerFor(b)} piece instead of the ${describe(main)} would calm it right down. Want me to have the shop assistant bring it over?`,
      suggestion: where === "home" ? null : { pieceId: main.id, color: partnerFor(b), pieceName: main.name },
    };
  }

  if (fa === "neutral" || fb === "neutral") {
    return {
      headline: "That matches — honestly, it does.",
      detail: `${outfitText[0]!.toUpperCase() + outfitText.slice(1)}: one of those colors goes with everything, so the pair looks easy and put-together. I'd wear that out.`,
      suggestion: null,
    };
  }

  if (fa === fb && fa !== "other") {
    return {
      headline: "Lovely — those colors are family.",
      detail: `${outfitText[0]!.toUpperCase() + outfitText.slice(1)} sit in the same color family, so they blend instead of fighting. Soft, calm, and flattering.`,
      suggestion: null,
    };
  }

  if (a === b) {
    return {
      headline: "A matching set — bold and tidy.",
      detail: `${outfitText[0]!.toUpperCase() + outfitText.slice(1)} in the exact same color looks like a planned set. Very neat.`,
      suggestion: null,
    };
  }

  // Warm against cool with no neutral to mediate: the classic gentle clash.
  return {
    headline: "Honestly? They're fighting a little.",
    detail: where === "home"
      ? `The ${a} and the ${b} in ${outfitText} are pulling in different directions. For a softer color match, a ${partnerFor(b)} ${main.type} would sit much softer with the ${describe(second)} — that's my color suggestion, from your own closet whenever you like.`
      : `The ${a} and the ${b} in ${outfitText} are pulling in different directions. A ${partnerFor(b)} ${main.type} would sit much softer with the ${describe(second)}. Want me to have the shop assistant bring it over?`,
    suggestion: where === "home" ? null : { pieceId: main.id, color: partnerFor(b), pieceName: main.name },
  };
}

/** Colors the mirror can recognize at the start of a worn label like
 *  "blue button-up shirt, soft and neat" or "sky blue dress".
 *  Longest first so "sky blue" wins over "blue". */
const KNOWN_COLORS = [
  "charcoal gray", "cranberry red", "mustard yellow", "emerald green",
  "sage green", "royal blue", "navy blue", "sky blue", "sky-blue",
  "light gray", "light pink", "sunset-orange",
  "white", "cream", "black", "gray", "grey", "silver", "tan", "brown",
  "nude", "red", "burgundy", "coral", "yellow", "orange", "gold",
  "pink", "magenta", "navy", "blue", "teal", "green", "purple",
  "lavender", "sparkly pink", "sparkly red", "sparkly blue",
  "sparkly purple", "sparkly white", "sparkly black", "pearly",
];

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
  add(outfit.wornShoes, "shoes", "shoes");
  // Bows and brooches are part of the outfit too — the mirror names
  // them, so what it says matches the full outfit VoiceOver reads.
  for (const accessory of outfit.wornAccessories.split(", ").filter(Boolean)) {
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
