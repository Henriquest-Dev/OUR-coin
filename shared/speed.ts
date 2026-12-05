/* Which messages need the slower, thinking model (shared so the app can pick the fastest way to ask). */

/** Only questions that need real reasoning go to the slower model; everything else is answered at once. */
export function needsThinking(text: string): boolean {
  const t = text.toLowerCase();
  if (t.length > 280) return true;
  return /analis|plano|planea|planej|estrat[eé]g|compar|previs|proje[cç]|porqu[eê]|por que|aconselh|conselho|devo |vale a pena|investir|poupar mais|or[cç]amento|simula|explica|como posso|o que achas|relat[oó]rio (do|deste) m[eê]s|resumo (do|deste) m[eê]s|tend[eê]ncia/.test(t);
}

