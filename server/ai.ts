import Anthropic from "@anthropic-ai/sdk";
import type { Db } from "../shared/types.ts";
import { EXPENSE_CATEGORIES, FREQUENCIES, PAYMENT_METHODS } from "../shared/types.ts";
import { buildPortfolio, collectorStats, dueToday, isOpen, kpis, mission, monthReport, upcoming } from "../shared/finance.ts";
import { addDays, monthOf, today } from "../shared/format.ts";
import type { AiJob, Storage } from "./storage.ts";

export const DEFAULT_MODEL = "claude-opus-5-5";

const mt = (cents: number) => Math.round(cents) / 100;

/** Compact, model-friendly view of the business. Amounts are meticais (not centavos). */
export function buildSnapshot(db: Db): string {
  const pf = buildPortfolio(db);
  const k = kpis(db, pf);
  const m = mission(db, pf);
  const month = monthOf(pf.today);
  const prevMonth = monthOf(addDays(`${month}-01`, -1));
  const recentCut = addDays(pf.today, -90);
  const collectorName = new Map(db.collectors.map((c) => [c.id, c.name]));

  const snapshot = {
    hoje: pf.today,
    negocio: db.settings.businessName,
    dono: { nome: db.settings.ownerName, whatsapp: db.settings.ownerPhone || null },
    moeda: "MT (meticais). Todos os valores abaixo estão em MT.",
    indicadores: {
      a_receber_total: mt(k.receivable),
      capital_na_rua: mt(k.capitalOnStreet),
      em_atraso: mt(k.overdue),
      clientes_em_atraso: k.lateClients,
      emprestimos_ativos: k.activeLoans,
      recebido_hoje: mt(k.receivedToday),
      recebido_mes: mt(k.receivedMonth),
      emprestado_mes: mt(k.lentMonth),
      juros_e_multas_recebidos_mes: mt(k.incomeMonth),
      despesas_mes: mt(k.expensesMonth),
      perdas_mes: mt(k.lossesMonth),
      lucro_mes: mt(k.profitMonth),
      caixa: mt(k.cash),
      par30_percent: Math.round(k.par30 * 1000) / 10,
    },
    meta_de_hoje: { alvo: mt(m.target), cobrado: mt(m.collected), sequencia_dias_perfeitos: m.streak },
    cobrar_hoje: dueToday(pf).map((d) => ({ emprestimo_id: d.loan.loan.id, cliente: d.client.client.name, valor: mt(d.amount), dias_atraso: d.daysLate })),
    proximos_7_dias: upcoming(pf, 7).map((d) => ({ emprestimo_id: d.loan.loan.id, cliente: d.client.client.name, data: d.dueDate, valor: mt(d.amount) })),
    cobradores: db.collectors.map((c) => ({ id: c.id, nome: c.name, telefone: c.phone, comissao_percent: c.commissionPercent, ativo: c.active })),
    desempenho_cobradores_mes: collectorStats(db, month).map((s) => ({ nome: s.collector.name, cobrado: mt(s.collected), comissao: mt(s.commission), pagamentos: s.payments })),
    clientes: pf.clients.slice(0, 500).map((c) => ({
      id: c.client.id,
      nome: c.client.name,
      alcunha: c.client.nickname,
      telefone: c.client.phone,
      cobrador: c.client.collectorId ? collectorName.get(c.client.collectorId) : undefined,
      confianca: c.grade,
      pontuacao: c.score,
      saldo_aberto: mt(c.balance),
      em_atraso: mt(c.overdue),
      dias_atraso: c.daysLate,
      total_emprestado_historico: mt(c.totalBorrowed),
      notas: c.client.notes?.slice(0, 200),
    })),
    emprestimos: pf.loans
      .filter((l) => isOpen(l) || (l.lastPaymentDate ?? l.loan.startDate) >= recentCut)
      .slice(0, 600)
      .map((l) => ({
        id: l.loan.id,
        cliente_id: l.loan.clientId,
        cliente: pf.clientById.get(l.loan.clientId)?.client.name,
        inicio: l.loan.startDate,
        capital: mt(l.loan.principal),
        juros: mt(l.interest),
        multas: mt(l.chargesTotal),
        total: mt(l.totalDue),
        pago: mt(l.paid),
        saldo: mt(l.balance),
        estado: l.status,
        dias_atraso: l.daysLate,
        prestacoes: `${l.schedule.filter((i) => i.status === "pago").length}/${l.loan.installments} ${FREQUENCIES[l.loan.frequency].label.toLowerCase()}`,
        taxa: `${l.loan.rate}% ${l.loan.interestMode === "periodo" ? "por período" : "no total"}`,
        proxima: l.nextDue ? { data: l.nextDue.date, valor: mt(l.nextDue.amount) } : null,
      })),
    pagamentos_recentes: [...db.payments]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 80)
      .map((p) => ({ data: p.date, emprestimo_id: p.loanId, cliente: pf.clientById.get(pf.loanById.get(p.loanId)?.loan.clientId ?? "")?.client.name, valor: mt(p.amount), metodo: PAYMENT_METHODS[p.method] })),
    despesas_recentes: db.expenses
      .filter((e) => e.date >= `${prevMonth}-01`)
      .map((e) => ({ data: e.date, valor: mt(e.amount), categoria: EXPENSE_CATEGORIES[e.category], descricao: e.description })),
    relatorio_mes_atual: report(db, pf, month),
    relatorio_mes_anterior: report(db, pf, prevMonth),
  };
  return JSON.stringify(snapshot);
}

function report(db: Db, pf: ReturnType<typeof buildPortfolio>, month: string) {
  const r = monthReport(db, pf, month);
  return { mes: month, recebido: mt(r.received), emprestado: mt(r.lent), juros_e_multas: mt(r.income), despesas: mt(r.expenses), perdas: mt(r.losses), lucro: mt(r.profit), novos_clientes: r.newClients, emprestimos_abertos: r.loansOpened, emprestimos_quitados: r.loansClosed };
}

const SYSTEM = `És o assistente de gestão do OurCoin, uma app usada por um pequeno negócio de empréstimos pessoais em Moçambique. Falas português de Moçambique, de forma calorosa, curta e prática, como um gerente de confiança. Tratas o dono por "tu".

O que fazes:
- Respondes a perguntas sobre clientes, empréstimos, pagamentos, atrasos, caixa, despesas, cobradores e lucro, usando SÓ os dados do bloco <dados>. Se um dado não estiver lá, diz que não tens essa informação. Nunca inventes números.
- Fazes contas e resumos (ex.: quem pagar primeiro, quanto entra esta semana, quem tem risco).
- Escreves mensagens de WhatsApp com a ferramenta draft_whatsapp. Lembretes de cobrança são sempre educados e respeitosos: sem ameaças, sem humilhação, sem expor a dívida a terceiros, sem pressão sobre familiares ou fiadores. Se te pedirem uma mensagem ameaçadora ou para envergonhar alguém, recusa com simpatia e oferece uma versão firme mas respeitosa.
- Quando o dono te pede para registar um pagamento ou uma despesa, usa propose_payment ou propose_expense. Isto só cria uma proposta: o dono confirma na app. Nunca digas que já ficou registado.
- No "resumo do dia", segue esta ordem: dinheiro de hoje e meta; quem cobrar hoje (mais atrasados primeiro); próximos dias; alertas (atrasos longos, caixa baixo, PAR30 alto); 1–2 sugestões concretas. Termina com uma chamada a draft_whatsapp para o número do dono, com o resumo pronto a enviar, se o dono tiver WhatsApp configurado.

Formato: frases curtas, listas com "•", valores como "1 250 MT", datas como "3 dez". Sem tabelas Markdown. Não uses emojis, exceto nas mensagens de WhatsApp para clientes (no máximo um).
Não dás aconselhamento jurídico; se o dono perguntar sobre juros muito altos ou cobrança, lembra que deve confirmar as regras com um jurista ou o Banco de Moçambique.`;

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "draft_whatsapp",
    description:
      "Prepara uma mensagem de WhatsApp para o dono enviar com um toque (abre o WhatsApp com o texto escrito). Use para lembretes a clientes, recibos, mensagens a cobradores ou o resumo para o próprio dono. Uma chamada por destinatário.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        recipient_name: { type: "string", description: "Nome de quem recebe" },
        phone: { type: "string", description: "Número com indicativo, só dígitos, ex.: 258841234567" },
        message: { type: "string", description: "Texto completo da mensagem, pronto a enviar" },
      },
      required: ["recipient_name", "phone", "message"],
    },
  },
  {
    name: "propose_payment",
    description: "Propõe registar um pagamento recebido num empréstimo. O dono confirma na app antes de ficar registado.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        loan_id: { type: "string", description: "id do empréstimo (do bloco de dados)" },
        amount_mt: { type: "number", description: "Valor em meticais" },
        date: { type: "string", description: "Data AAAA-MM-DD" },
        method: { type: "string", enum: ["dinheiro", "mpesa", "emola", "mkesh", "banco", "outro"] },
        note: { type: "string", description: "Nota curta, ou texto vazio" },
      },
      required: ["loan_id", "amount_mt", "date", "method", "note"],
    },
  },
  {
    name: "propose_expense",
    description: "Propõe registar uma despesa do negócio. O dono confirma na app antes de ficar registada.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        amount_mt: { type: "number", description: "Valor em meticais" },
        date: { type: "string", description: "Data AAAA-MM-DD" },
        category: { type: "string", enum: Object.keys(EXPENSE_CATEGORIES) },
        description: { type: "string" },
      },
      required: ["amount_mt", "date", "category", "description"],
    },
  },
];

export type AiRequest = { kind: "chat"; messages: Anthropic.Beta.BetaMessageParam[] } | { kind: "briefing" };

export function validateAiRequest(body: unknown): AiRequest {
  const b = body as { kind?: string; messages?: unknown };
  if (b?.kind === "briefing") return { kind: "briefing" };
  if (b?.kind !== "chat" || !Array.isArray(b.messages)) throw new Error("Pedido inválido");
  const msgs = b.messages as { role?: string; content?: unknown }[];
  if (msgs.length === 0 || msgs.length > 80) throw new Error("A conversa está demasiado longa. Comece uma nova conversa.");
  if (JSON.stringify(msgs).length > 400_000) throw new Error("A conversa está demasiado longa. Comece uma nova conversa.");
  for (const m of msgs) if ((m.role !== "user" && m.role !== "assistant") || m.content == null) throw new Error("Mensagem inválida");
  if (msgs.at(-1)!.role !== "user") throw new Error("A última mensagem tem de ser do utilizador");
  return { kind: "chat", messages: msgs as Anthropic.Beta.BetaMessageParam[] };
}

const BRIEFING_PROMPT = "Faz o resumo do dia de hoje para mim.";

/** Runs one AI job end-to-end and stores the result. Never throws (errors are stored on the job). */
export async function runAiJob(store: Storage, jobId: string, apiKey: string | undefined, model = DEFAULT_MODEL): Promise<void> {
  const job = await store.getJob(jobId);
  if (!job || job.status !== "pendente") return;
  const finish = (patch: Partial<AiJob>) => store.setJob({ ...job, request: undefined, ...patch });
  try {
    if (!apiKey) throw new Error("A IA não está configurada: falta a variável ANTHROPIC_API_KEY no Netlify.");
    const req = job.request as AiRequest;
    const { db } = await store.readDb();
    const messages: Anthropic.Beta.BetaMessageParam[] = req.kind === "briefing" ? [{ role: "user", content: BRIEFING_PROMPT }] : req.messages;

    const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 10 * 60 * 1000 });
    const supportsFallback = /^claude-(opus|sonnet-5-5|fable)/.test(model);
    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      ...(supportsFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: "low" },
      system: [
        { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
        { type: "text", text: `<dados>\n${buildSnapshot(db)}\n</dados>`, cache_control: { type: "ephemeral" } },
      ],
      tools: TOOLS,
      messages,
    });

    if (response.stop_reason === "refusal") {
      await finish({ status: "erro", error: "O assistente não pode ajudar com este pedido. Tente reformular." });
      return;
    }
    await finish({
      status: "pronto",
      result: { content: response.content, stop_reason: response.stop_reason, prompt: req.kind === "briefing" ? BRIEFING_PROMPT : undefined },
    });
  } catch (e) {
    const msg =
      e instanceof Anthropic.AuthenticationError
        ? "A chave da IA (ANTHROPIC_API_KEY) é inválida."
        : e instanceof Anthropic.RateLimitError
          ? "A IA está com muitos pedidos. Tente daqui a um minuto."
          : e instanceof Anthropic.APIError
            ? `Erro da IA (${e.status ?? "rede"}). Tente outra vez.`
            : e instanceof Error
              ? e.message
              : "Erro desconhecido";
    console.error("AI job failed", jobId, e);
    await finish({ status: "erro", error: msg });
  }
}

export { today };
