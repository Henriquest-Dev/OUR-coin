/*
 * Icons for expense fields, stored as short keys (never emoji). Older data may still hold an
 * emoji: iconKey() turns it into the matching key, or guesses one from the field's name.
 */
export const ICON_KEYS = [
  "cart", "utensils", "home", "bolt", "water", "bus", "car", "fuel", "phone", "wifi", "tv",
  "health", "pill", "book", "school", "baby", "family", "heart", "church", "party", "gift",
  "shirt", "scissors", "dumbbell", "plane", "coffee", "beer", "music", "game", "pet", "tools",
  "truck", "store", "briefcase", "handshake", "coins", "piggy", "card", "bank", "receipt",
  "box", "sparkles", "sprout", "shield", "laptop", "trend",
] as const;
export type IconKey = (typeof ICON_KEYS)[number];

const EMOJI: Record<string, IconKey> = {
  "🛒": "cart", "🏠": "home", "💡": "bolt", "🚌": "bus", "📱": "phone", "💊": "pill", "📚": "book",
  "👨‍👩‍👧": "family", "🎉": "party", "📦": "box", "🍽️": "utensils", "🍽": "utensils", "⛽": "fuel", "👕": "shirt",
  "💇": "scissors", "🎁": "gift", "⛪": "church", "🐷": "piggy", "💼": "briefcase", "🤝": "handshake",
  "🏪": "store", "✨": "sparkles", "💳": "card", "🚗": "car", "🧾": "receipt",
};

const BY_NAME: [RegExp, IconKey][] = [
  [/aliment|comida|mercado|super|compras/, "cart"],
  [/restaur|refei|almo|jantar/, "utensils"],
  [/renda|casa|aluguer|habita/, "home"],
  [/energia|luz|eletric|credelec/, "bolt"],
  [/agua|fipag/, "water"],
  [/transport|chapa|machimbombo|txopela/, "bus"],
  [/combust|gasolina|gasoleo/, "fuel"],
  [/carro|viatura|mecanic/, "car"],
  [/credito|internet|telefone|recarga|megas/, "phone"],
  [/tv|dstv|zap|netflix/, "tv"],
  [/saude|hospital|medic|farmac/, "health"],
  [/educa|escola|propina|faculdade|universidade|curso/, "school"],
  [/bebe|crianca|filho/, "baby"],
  [/famil|pais|mae|pai/, "family"],
  [/igreja|dizimo|oferta/, "church"],
  [/lazer|festa|saida/, "party"],
  [/presente/, "gift"],
  [/roupa|vestu/, "shirt"],
  [/cabel|salao|barbe|beleza/, "scissors"],
  [/ginas|desporto/, "dumbbell"],
  [/viage|ferias/, "plane"],
  [/poupan/, "piggy"],
  [/divida|emprest|prestac/, "card"],
  [/banco|taxa/, "bank"],
  [/salario|ordenado/, "briefcase"],
  [/comiss/, "handshake"],
  [/negocio|loja|venda/, "store"],
  [/investi|juro|lucro/, "trend"],
  [/seguro/, "shield"],
  [/animal|cao|gato/, "pet"],
];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function iconKey(icon: string | undefined, name = "", kind: "despesa" | "receita" = "despesa"): IconKey {
  if (icon && (ICON_KEYS as readonly string[]).includes(icon)) return icon as IconKey;
  if (icon && EMOJI[icon]) return EMOJI[icon];
  const n = norm(name);
  for (const [re, k] of BY_NAME) if (re.test(n)) return k;
  return kind === "receita" ? "coins" : "box";
}
