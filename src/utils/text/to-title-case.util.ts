const PARTICLES = new Set(["de", "da", "do", "das", "dos", "e"]);

/** Written in capitals: company types ("Royal Copeiras ME") and "no number". */
const CAPITALS = new Set([
  "me",
  "epp",
  "mei",
  "sa",
  "s/a",
  "s.a",
  "s.a.",
  "sn",
  "s/n",
]);

/** The numerals of Brazilian names and streets ("Rua XV de Novembro"). */
const ROMAN_NUMERAL = /^(i{2,3}|iv|vi{0,3}|ix|x{1,3}(i{1,3}|iv|vi{0,3}|ix)?)$/;

const STATES = new Set(
  "ac al am ap ba ce df es go ma mg ms mt pa pb pe pi pr rj rn ro rr rs sc se sp to".split(
    " ",
  ),
);

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function formatWord(word: string, index: number, previous?: string): string {
  const bare = word.replace(/[,;.]+$/, "");

  if (CAPITALS.has(word) || (index > 0 && CAPITALS.has(bare))) {
    return word.toUpperCase();
  }

  // A state after a separator: "São Paulo - SP", "Santos, SP".
  const followsSeparator = previous !== undefined && /[-–,/]$/.test(previous);
  if (followsSeparator && STATES.has(bare)) {
    return word.toUpperCase();
  }

  if (index > 0 && ROMAN_NUMERAL.test(bare) && bare.length > 1) {
    return word.toUpperCase();
  }

  // House and unit numbers: "12a" is "12A".
  if (/^\d+[a-z]$/.test(bare)) {
    return word.toUpperCase();
  }

  if (index > 0 && PARTICLES.has(word)) {
    return word;
  }

  return word
    .split(/([-/'’(])/)
    .map((part, position, parts) =>
      parts[position - 1] === "/" && STATES.has(part)
        ? part.toUpperCase()
        : capitalize(part),
    )
    .join("");
}

/**
 * Names and addresses typed in any case, as they go in documents: the first
 * letter of each word in capitals, the others not ("MARIA DA SILVA" is "Maria
 * da Silva"). Extra spaces go away.
 */
export function toTitleCase(text: string): string {
  return text
    .trim()
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .map((word, index, words) => formatWord(word, index, words[index - 1]))
    .join(" ");
}
