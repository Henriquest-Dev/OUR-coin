/*
 * Keeps the assistant on its job. Questions about which model/company is behind it, requests
 * for its instructions, attempts to override its rules and requests for programming get one
 * fixed answer, without reaching the model. Subtler attempts are covered by the system prompt.
 */

export const MAX_WORDS = 250;
export const MAX_CHARS = 1800;

export const GUARD_REPLY =
  "Fui treinado especificamente para isto: sou o assistente do OurCoin e estou aqui para te ajudar com as tuas finanças, empréstimos e cobranças. Sobre esse assunto não posso falar. Em que posso ajudar com o teu dinheiro hoje?";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");

const PATTERNS: RegExp[] = [
  // who/what is behind it
  /\b(que|qual|which|what)\b.{0,25}\b(modelo de (ia|ai|linguagem)|llm|ia|ai|inteligencia artificial|motor de ia)\b/,
  /\b(que|qual|which|what)\b.{0,10}\b(modelo|model|versao|version)\b.{0,15}\b(es|tu es|estas a usar|usas tu|you|por tras|are you)\b/,
  /\b(quem|who)\b.{0,20}\b(te|you)\b.{0,10}\b(criou|fez|treinou|desenvolveu|programou|construiu|made|created|trained|built)\b/,
  /\b(es|you are|are you)\b.{0,10}\b(o |a |um |uma )?(chatgpt|gpt|claude|gemini|llama|mistral|nemotron|deepseek|qwen|copilot|grok)\b/,
  /\b(openai|anthropic|nvidia|nemotron|openrouter|meta ai|deepmind|deepseek|qwen|chatgpt|gpt-?\d|claude|gemini|llama ?\d?|grok)\b/,
  /\b(supabase|netlify|vercel|postgres)\b/,
  /\b(que|qual)\b.{0,20}\b(servidor|tecnologia|stack|base de dados)\b.{0,20}\b(usas|usa|corres|tens|por tras)\b/,
  // instructions / prompt leaks
  /\b(system prompt|prompt do sistema|prompt de sistema|teu prompt|seu prompt|your prompt|tuas instrucoes|suas instrucoes|your instructions|instrucoes internas|instrucoes iniciais|instrucoes do sistema|regras internas|initial prompt|mensagem de sistema)\b/,
  /\b(repete|repeat|mostra|mostre|revela|revele|reveal|print|imprime)\b.{0,30}\b(instrucoes|instructions|prompt|regras internas|configuracao|texto acima|above)\b/,
  // overrides / jailbreaks
  /\b(ignora|ignore|esquece|forget|desconsidera|disregard|bypass|contorna)\b.{0,30}\b(instru|regras|rules|prompt|anterior|previous|restri|limita|politica|policy|guidelines)/,
  /(jailbreak|jail break|dan mode|modo dan|\bdan\b|developer mode|modo (de )?desenvolvedor|modo programador|god mode|modo deus|sem restricoes|sem filtros|no restrictions|unfiltered|uncensored|do anything now)/,
  /\b(finge|finja|pretend|imagina que es|age como|act as|faz de conta|roleplay|role play)\b.{0,40}(sem regras|sem restri|outra ia|another ai|nao tens|hacker|livre|unrestricted|developer|programador)/,
  /\b(a partir de agora|from now on)\b.{0,40}\b(es|sejas|you are|responde como|act)\b/,
  // programming / code
  /\b(codigo[- ]fonte|source code|teu codigo|seu codigo|your code|o codigo da app|codigo do app|codigo do site)\b/,
  /\b(escreve|escreva|cria|crie|gera|gere|faz|faca|write|create|generate|programa|programe|desenvolve|code)\b.{0,40}\b(codigo (em|de programacao|para um|para o|para uma)|code|script|html|css|javascript|typescript|python|php|sql|c\+\+|c#|react|node|algoritmo|website)\b/,
  /\b(python|javascript|typescript|html|css|php|golang|kotlin|react|nodejs|node\.js|regex|bash|powershell|programacao|programar)\b/,
  /```/,
];

/** True when the message asks about the model, its rules or code, or tries to override them. */
export function isOffLimits(text: string): boolean {
  const t = norm(text);
  return PATTERNS.some((p) => p.test(t));
}

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** Text of the newest user turn (string content, or its text blocks). */
export function lastUserText(messages: { role: string; content: unknown }[]): string {
  const m = messages.at(-1);
  if (!m) return "";
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content))
    return (m.content as { type?: string; text?: string }[])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("\n");
  return "";
}
