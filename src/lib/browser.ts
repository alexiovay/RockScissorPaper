/** Uniform float in [0, 1) from the platform CSPRNG, for a computer you cannot read. */
export function cryptoRandom(): number {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value / 2 ** 32;
}

/**
 * The visitor's likely country from their browser language ("de" becomes DE),
 * so the leaderboard can show a flag without asking a geo-IP service.
 */
export function guessCountry(language: string = navigator.language): string | undefined {
  try {
    const region = new Intl.Locale(language).maximize().region;
    return region && /^[A-Z]{2}$/.test(region) ? region : undefined;
  } catch {
    return undefined;
  }
}

/** Regional indicator pair for an ISO country code: "TH" becomes the Thai flag. */
export function flagOf(country: string | undefined): string {
  if (!country || !/^[A-Z]{2}$/.test(country)) return '';
  return String.fromCodePoint(...[...country].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
}
