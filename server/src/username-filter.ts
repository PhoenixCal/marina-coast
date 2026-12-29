// Inappropriate-username filter (Selena, 2026-12-28): "make sure that
// when they enter a username it's not inappropriate."
//
// Checked on account registration, character naming, and phone
// username changes. Existing accounts are never renamed by this —
// it only gates NEW names. Normalization folds accents, leetspeak
// (f*ck / sh1t / a55hole style), and separators so spacing or
// punctuation cannot sneak a bad word through, while short roots
// are matched as whole tokens so ordinary names that merely contain
// those letters (Scunthorpe, cocktail, peacock, Dickens, class)
// stay allowed.

const STRONG_SUBSTRINGS = [
  "fuck", "fck", "fvck", "motherfuck", "bitch", "asshole", "bastard",
  "whore", "slut", "nigger", "nigga", "faggot", "retard",
  "pedophile", "rapist", "porn", "blowjob", "handjob", "dildo",
  "vibrator", "cumshot", "jerkoff", "jackoff", "boner", "orgasm",
  "horny", "pussy", "shithead", "dickhead", "cockhead", "wanker",
  "molest", "sexy", "childporn", "kiddyporn", "sexslave", "sextoy",
];

const TOKEN_WORDS = new Set([
  "shit", "dick", "cock", "cunt", "ass", "sex", "sexy", "rape",
  "pedo", "nude", "nudes", "cum", "tit", "tits", "boob", "boobs",
  "penis", "vagina", "anus", "wank", "prick", "twat", "fag",
  "homo", "dyke", "tranny", "spic", "chink", "kike", "wetback",
  "beaner", "gook", "coon", "darkie", "paki", "raghead",
]);

function fold(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/!/g, "i");
}

export function isInappropriateUsername(value: string): boolean {
  const folded = fold(value);
  const tokens = folded.split(/[^a-z]+/).filter(Boolean);
  const compact = tokens.join("");
  if (!compact) return false;
  if (STRONG_SUBSTRINGS.some((word) => compact.includes(word))) return true;
  if (tokens.some((token) => TOKEN_WORDS.has(token))) return true;
  // A short root glued to a number/other word with no separator,
  // e.g. "dick123" (digits already folded) or "sexman": token
  // starts or ends with the root and is only a little longer.
  for (const token of tokens) {
    for (const word of ["dick", "cock", "cunt", "sex", "rape", "pedo", "nude", "cum"]) {
      if (
        token.length > word.length &&
        token.length <= word.length + 3 &&
        (token.startsWith(word) || token.endsWith(word))
      ) {
        return true;
      }
    }
  }
  return false;
}

export const INAPPROPRIATE_USERNAME_MESSAGE =
  "That username isn't allowed in Marina Coast. Pick a kind, clean username and try again.";
