/*
 * The icon bank (about 1900 Font Awesome Free icons, grouped) and how an icon is picked from a
 * name the way people write it in Mozambique: "Skate" → a skater, "Pão" → bread, "Netflix" → the
 * Netflix logo. Icons are stored as "fa:<name>" (or "fab:<name>" for brands and apps); the short
 * keys in icons.ts keep working for older data.
 */
import { ICON_BANK, ICON_GROUPS } from "./iconBank.data.ts";

export { ICON_GROUPS };

export interface BankIcon {
  id: string;
  name: string;
  group: number;
  brand: boolean;
  /** words from the icon's name and aliases (strong) */
  own: string[];
  /** English search words (weaker) */
  terms: string[];
}

let list: BankIcon[] | null = null;
let byId: Map<string, BankIcon> | null = null;

export function iconBank(): BankIcon[] {
  if (list) return list;
  list = ICON_BANK.split("\n").map((l) => {
    const [id, g, aliases, terms] = l.split("|");
    const name = id.slice(id.indexOf(":") + 1);
    return { id, name, group: Number(g), brand: id.startsWith("fab:"), own: [...name.split("-"), ...aliases.split(/[\s-]+/)].filter(Boolean), terms: terms.split(" ").filter(Boolean) };
  });
  byId = new Map(list.map((i) => [i.id, i]));
  return list;
}

export const bankIcon = (id: string | undefined): BankIcon | undefined => {
  if (!id || !/^fab?:[a-z0-9-]+$/.test(id)) return undefined;
  iconBank();
  return byId!.get(id);
};

/*
 * Portuguese (as written in Mozambique) → English words used by the icon bank.
 * Keys without accents, lower case. Several words: any of them may match.
 */
const PT: Record<string, string> = {
  // comida e bebida
  comida: "utensils bowl food", alimentacao: "basket-shopping utensils food", alimentos: "basket-shopping food", mercearia: "basket-shopping shop", mercado: "basket-shopping shop", supermercado: "cart-shopping",
  pao: "bread-slice bread", padaria: "bread-slice bread", leite: "bottle-water milk", arroz: "bowl-rice rice", farinha: "wheat-awn flour", xima: "bowl-rice", milho: "wheat-awn corn",
  carne: "drumstick-bite meat", frango: "drumstick-bite chicken", galinha: "drumstick-bite chicken", peixe: "fish", marisco: "shrimp", camarao: "shrimp", ovos: "egg", ovo: "egg",
  fruta: "apple-whole fruit", frutas: "apple-whole fruit", banana: "apple-whole fruit", manga: "apple-whole fruit", laranja: "lemon citrus", limao: "lemon", maca: "apple-whole apple",
  legumes: "carrot vegetable", verduras: "leaf carrot", tomate: "carrot vegetable", cebola: "carrot vegetable", batata: "carrot potato", cenoura: "carrot", pimenta: "pepper-hot", piri: "pepper-hot",
  doces: "candy-cane cookie sweets", bolo: "cake-candles cake", bolos: "cake-candles cake", bolachas: "cookie", chocolate: "cookie", gelado: "ice-cream", sorvete: "ice-cream",
  pizza: "pizza-slice", hamburguer: "burger", lanche: "burger sandwich", sandes: "burger", restaurante: "utensils restaurant", refeicao: "utensils", almoco: "utensils lunch", jantar: "utensils dinner",
  pequeno: "mug-saucer breakfast", cafe: "mug-hot coffee", cha: "mug-hot tea", agua: "bottle-water water", sumo: "glass-water juice", refresco: "glass-water soda", refrigerante: "glass-water soda",
  cerveja: "beer-mug-empty beer", bebida: "martini-glass drink", bebidas: "martini-glass drink", vinho: "wine-glass wine", whisky: "whiskey-glass", bar: "martini-glass-citrus bar", copos: "martini-glass",
  gas: "fire-flame-simple gas", carvao: "fire", lenha: "fire", cozinha: "kitchen-set kitchen", takeaway: "bag-shopping", entrega: "truck-fast delivery",
  // compras e roupa
  compras: "cart-shopping shopping", loja: "shop store", roupa: "shirt clothing", roupas: "shirt clothing", camisa: "shirt", camisola: "shirt", calcas: "shirt", vestido: "shirt dress",
  sapatos: "shoe-prints shoe", sapatilhas: "shoe-prints", chinelos: "shoe-prints", capulana: "shirt fabric", tecido: "scissors fabric", alfaiate: "scissors sewing", costura: "scissors sewing",
  oculos: "glasses", relogio: "clock watch", joias: "gem jewelry", ouro: "gem gold", anel: "ring", bolsa: "bag-shopping bag", mala: "suitcase bag", perfume: "spray-can-sparkles perfume",
  maquilhagem: "wand-magic-sparkles makeup", cosmeticos: "spray-can-sparkles", beleza: "spa beauty", cabelo: "scissors hair", cabeleireiro: "scissors hair", salao: "scissors salon", barbeiro: "scissors barber", barbearia: "scissors barber", unhas: "hand-sparkles nails", trancas: "scissors hair",
  // casa e energia
  casa: "house home", renda: "house-chimney rent", aluguer: "house-chimney rent", arrendamento: "house-chimney rent", condominio: "building", apartamento: "building apartment", quarto: "bed bedroom",
  luz: "bolt lightbulb", energia: "bolt plug", eletricidade: "bolt plug", credelec: "bolt", corrente: "plug", gerador: "plug-circle-bolt", solar: "solar-panel sun", painel: "solar-panel",
  fipag: "faucet-drip", torneira: "faucet-drip", limpeza: "broom soap cleaning", detergente: "soap", sabao: "soap", vassoura: "broom", lavandaria: "shirt laundry", engomar: "shirt",
  moveis: "couch furniture", sofa: "couch", cama: "bed", colchao: "bed", mesa: "table", cadeira: "chair", fogao: "fire-burner stove", geleira: "temperature-low fridge", frigorifico: "temperature-low fridge",
  obras: "trowel-bricks helmet-safety construction", construcao: "trowel-bricks construction", cimento: "trowel-bricks", tinta: "paint-roller paint", pintura: "paint-roller paint", ferramentas: "screwdriver-wrench tools", reparacao: "screwdriver-wrench repair", canalizador: "wrench plumber", eletricista: "bolt",
  jardim: "seedling tree", plantas: "seedling plant", empregada: "broom maid", seguranca: "shield-halved security", guarda: "user-shield guard", mudanca: "truck-moving moving",
  // transporte
  transporte: "bus van-shuttle", chapa: "van-shuttle bus", machimbombo: "bus", autocarro: "bus", txopela: "motorcycle", mota: "motorcycle", moto: "motorcycle", bicicleta: "bicycle bike",
  taxi: "taxi", uber: "uber", yango: "taxi", boleia: "car-side", carro: "car", viatura: "car", combustivel: "gas-pump fuel", gasolina: "gas-pump fuel", gasoleo: "gas-pump fuel", oleo: "oil-can",
  mecanico: "wrench car-burst mechanic", oficina: "wrench garage", pneu: "car", parque: "square-parking parking", estacionamento: "square-parking parking", portagem: "road toll", estrada: "road",
  comboio: "train", barco: "ship sailboat", ferry: "ferry", aviao: "plane", voo: "plane flight", aeroporto: "plane-departure", carta: "id-card license", conducao: "car license", inspecao: "clipboard-check",
  // desporto
  desporto: "futbol dumbbell sports", ginasio: "dumbbell gym", gym: "dumbbell", futebol: "futbol soccer", bola: "futbol ball", basquete: "basketball", basquetebol: "basketball", voleibol: "volleyball",
  natacao: "person-swimming swimming", piscina: "person-swimming pool", corrida: "person-running running", correr: "person-running", skate: "person-skating skate", patins: "person-skating skate", patinagem: "person-skating",
  surf: "water wave", ciclismo: "person-biking bicycle", boxe: "hand-fist boxing", luta: "hand-fist", karate: "hand-fist", ioga: "spa yoga", yoga: "spa yoga", tenis: "table-tennis-paddle-ball tennis", golfe: "golf-ball-tee",
  xadrez: "chess", pesca: "fish fishing", caca: "crosshairs", campismo: "campground tent", equipamento: "shirt",
  // saúde
  saude: "heart-pulse health", hospital: "hospital", clinica: "house-medical clinic", medico: "user-doctor doctor", consulta: "stethoscope doctor", farmacia: "prescription-bottle-medical pharmacy",
  remedios: "pills medicine", remedio: "pills medicine", medicamentos: "pills medicine", comprimidos: "pills", vacina: "syringe vaccine", dentista: "tooth dentist", dentes: "tooth", oculista: "glasses eye",
  analises: "vial flask", gravidez: "person-pregnant", maternidade: "baby", seguro: "shield-heart insurance", ambulancia: "truck-medical", fisioterapia: "hands-holding", psicologo: "brain", terapia: "brain",
  // educação
  educacao: "graduation-cap school", escola: "school", propinas: "graduation-cap", propina: "graduation-cap", faculdade: "building-columns university", universidade: "building-columns university", curso: "graduation-cap course",
  explicacao: "chalkboard-user", explicador: "chalkboard-user", livros: "book", livro: "book", material: "pencil", cadernos: "book-open", uniforme: "shirt", mochila: "school", creche: "baby-carriage", formacao: "certificate", ingles: "language", exame: "file-pen",
  // família e pessoas
  familia: "people-roof family", filhos: "children child", filho: "child", filha: "child", criancas: "children", bebe: "baby", fraldas: "baby", brinquedos: "puzzle-piece toy", pais: "people-roof",
  mae: "person-dress", pai: "person", avo: "person-cane", esposa: "heart", marido: "heart", namorada: "heart", namorado: "heart", amor: "heart", casamento: "ring wedding", lobolo: "ring",
  amigos: "user-group friends", festa: "champagne-glasses party", aniversario: "cake-candles birthday", funeral: "cross", luto: "cross", ajuda: "hand-holding-heart", mesada: "hand-holding-dollar", empregados: "users",
  // dinheiro e trabalho
  dinheiro: "money-bill-wave money", salario: "briefcase money-check", ordenado: "money-check", comissao: "handshake", comissoes: "handshake", negocio: "shop business", vendas: "cash-register sales", venda: "cash-register",
  lucro: "chart-line profit", investimento: "chart-line invest", investimentos: "chart-line", acoes: "chart-line", poupanca: "piggy-bank saving", poupar: "piggy-bank", xitique: "people-group piggy-bank", xitiki: "people-group piggy-bank",
  divida: "file-invoice-dollar debt", dividas: "file-invoice-dollar", emprestimo: "hand-holding-dollar loan", prestacao: "calendar-check", juros: "percent", banco: "building-columns bank", taxa: "percent fee", taxas: "percent",
  impostos: "landmark tax", imposto: "landmark tax", multa: "file-invoice", contas: "file-invoice-dollar bill", fatura: "file-invoice", recibo: "receipt", cartao: "credit-card card", mpesa: "mobile-screen money", emola: "mobile-screen",
  trabalho: "briefcase work", escritorio: "building office", freelance: "laptop", biscato: "screwdriver-wrench", biscates: "screwdriver-wrench", bonus: "gift", premio: "trophy", gorjeta: "coins tip",
  doacao: "hand-holding-heart donation", caridade: "hand-holding-heart charity", oferta: "gift", ofertas: "gift", presente: "gift", presentes: "gift",
  // viagens e lazer
  viagem: "plane-departure suitcase travel", viagens: "suitcase-rolling travel", ferias: "umbrella-beach vacation", praia: "umbrella-beach beach", hotel: "hotel", alojamento: "bed hotel", passaporte: "passport", visto: "passport",
  lazer: "face-smile", passeio: "person-hiking", cinema: "film movie", filme: "film", filmes: "film", teatro: "masks-theater", concerto: "music concert", discoteca: "music", saida: "champagne-glasses", saidas: "champagne-glasses",
  // música, filmes e jogos
  musica: "music", guitarra: "guitar", viola: "guitar", piano: "music", bateria: "drum", tambor: "drum", microfone: "microphone", auscultadores: "headphones", aulas: "chalkboard-user", aula: "chalkboard-user", karaoke: "microphone", jogos: "gamepad game", jogo: "gamepad game", videojogos: "gamepad", playstation: "playstation", xbox: "xbox", aposta: "dice bet", apostas: "dice bet", lotaria: "ticket", bilhete: "ticket", bilhetes: "ticket",
  televisao: "tv", tv: "tv", dstv: "satellite-dish tv", gotv: "satellite-dish", zap: "satellite-dish", startimes: "satellite-dish", streaming: "tv", netflix: "tv film", showmax: "tv film", disney: "tv film", radio: "radio", livraria: "book",
  // tecnologia e comunicação
  credito: "mobile-screen-button phone", recarga: "mobile-screen-button", megas: "wifi signal", internet: "wifi", dados: "signal wifi", telefone: "phone", telemovel: "mobile-screen-button phone", celular: "mobile-screen-button",
  computador: "laptop computer", portatil: "laptop", impressora: "print printer", software: "code", assinatura: "rotate subscription", assinaturas: "rotate", app: "mobile", apps: "mobile", camera: "camera", fotos: "camera-retro photo",
  vodacom: "signal", movitel: "signal", tmcel: "signal", correio: "envelope mail", correios: "envelope", encomenda: "box package", encomendas: "box",
  // animais e natureza
  racao: "bowl-food paw", animais: "paw pet", animal: "paw", cao: "dog", caes: "dog", gato: "cat", gatos: "cat", veterinario: "shield-dog paw", galinhas: "kiwi-bird", gado: "cow", vaca: "cow", cabrito: "cow", porco: "piggy-bank",
  machamba: "seedling wheat-awn farm", agricultura: "tractor seedling", sementes: "seedling", adubo: "seedling", natureza: "tree leaf",
  // religião
  igreja: "church", dizimo: "church hands-praying", mesquita: "mosque", oracao: "hands-praying", religiao: "place-of-worship",
  // outros
  documentos: "file-lines id-card", bi: "id-card", advogado: "scale-balanced lawyer", tribunal: "gavel", notario: "stamp", policia: "shield-halved", fumar: "smoking", tabaco: "smoking", cigarros: "smoking",
  emergencia: "kit-medical", diversos: "box", outros: "box", outras: "box", extra: "plus",
};

const STOP = new Set(["de", "do", "da", "dos", "das", "e", "o", "a", "os", "as", "em", "no", "na", "para", "com", "meu", "minha", "meus", "minhas", "um", "uma", "despesas", "despesa", "gastos", "gasto"]);

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));

/** English words to look for, for one Portuguese (or English) word */
function wantsFor(w: string): { word: string; weight: number }[] {
  const out: { word: string; weight: number }[] = [];
  const tr = PT[w] ?? (w.endsWith("s") ? (PT[w.slice(0, -1)] ?? (w.endsWith("es") ? PT[w.slice(0, -2)] : undefined)) : undefined);
  if (tr) {
    // the first word is the icon meant; the rest are hints
    tr.split(" ").forEach((x, i) => out.push({ word: x, weight: i === 0 ? 1.4 : 1 }));
  }
  out.push({ word: w, weight: tr ? 0.6 : 1 });
  return out;
}

function scoreIcon(icon: BankIcon, wants: { word: string; weight: number }[][]): number {
  let total = 0;
  for (const alts of wants) {
    let best = 0;
    for (const { word, weight } of alts) {
      let s = 0;
      if (word.includes("-")) s = icon.name === word ? 20 : 0;
      else if (icon.name === word) s = 16;
      else if (icon.own.includes(word)) s = 10;
      else if (icon.terms.includes(word)) s = 6;
      else if (word.length >= 5 && icon.own.some((o) => o.length >= 5 && (o.startsWith(word) || word.startsWith(o)))) s = 6;
      else if (word.length >= 4 && icon.own.some((o) => o.length >= 4 && (o.startsWith(word) || word.startsWith(o)))) s = 3;
      else if (word.length >= 5 && icon.terms.some((o) => o.length >= 5 && (o.startsWith(word) || word.startsWith(o)))) s = 1.5;
      best = Math.max(best, s * weight);
    }
    total += best;
  }
  // brands only when the brand itself is named; simpler (shorter) icons first
  if (icon.brand && total < 16) total *= 0.4;
  return total - icon.name.length * 0.01;
}

/** icons matching what was typed (Portuguese or English), best first */
export function searchIcons(query: string, limit = 80): BankIcon[] {
  const words = norm(query);
  if (!words.length) return [];
  const wants = words.map(wantsFor);
  return iconBank()
    .map((i) => ({ i, s: scoreIcon(i, wants) }))
    .filter((x) => x.s >= 1.4)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.i);
}

/** the icon for a name ("Skate" → fa:person-skating), only when the match is clear */
export function pickIcon(name: string): string | undefined {
  const words = norm(name);
  if (!words.length) return undefined;
  const wants = words.map(wantsFor);
  let best: { id: string; s: number } | undefined;
  for (const i of iconBank()) {
    const s = scoreIcon(i, wants);
    if (!best || s > best.s) best = { id: i.id, s };
  }
  return best && best.s >= 5.5 ? best.id : undefined;
}
