/** Characters of the standard PDF fonts, besides the Latin-1 ones. */
const EXTRA_CHARACTERS = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";

/** Letters of Cameroonian languages (and others) with no accent to remove. */
const PLAIN_LETTERS: Record<string, string> = {
  Ŋ: "N", ŋ: "n", Ɛ: "E", ɛ: "e", Ə: "E", ə: "e", Ɔ: "O", ɔ: "o",
  Ɓ: "B", ɓ: "b", Ɗ: "D", ɗ: "d", Ɨ: "I", ɨ: "i", Ʉ: "U", ʉ: "u",
  Ł: "L", ł: "l", Đ: "D", đ: "d", ı: "i", İ: "I", ʼ: "'", ꞌ: "'",
};

function isPrintable(character: string): boolean {
  return /^[\u0020-\u007e\u00a0-\u00ff]$/.test(character) || EXTRA_CHARACTERS.includes(character);
}

/**
 * The standard PDF fonts only know Western European letters and silently print
 * a wrong one instead of the others. Those become the closest plain letter.
 */
export function toPdfText(text: string): string {
  return [...text.normalize("NFC").replace(/\u202f/g, "\u00a0")]
    .map((character) => {
      if (isPrintable(character)) return character;
      const base = character.normalize("NFD").replace(/\p{M}/gu, "");
      return [...base]
        .map((letter) => (isPrintable(letter) ? letter : (PLAIN_LETTERS[letter] ?? "?")))
        .join("");
    })
    .join("");
}
