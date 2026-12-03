# OurCoin — gestão de empréstimos com assistente

App web (funciona no telemóvel e no computador, e pode ser instalada no ecrã inicial) para gerir um negócio de empréstimos pessoais em Moçambique: clientes, empréstimos, cobranças, caixa, despesas, cobradores e relatórios. Inclui um assistente de IA que responde a perguntas sobre o negócio e prepara mensagens de WhatsApp.

Valores em meticais (MT), telefones +258, fuso horário de Maputo.

## O que tem

- **Início ao estilo das apps de banco modernas:** cartão escuro com o caixa (com botão para esconder valores), ações rápidas em círculos, a meta do dia num cartão lima e uma sequência 🔥 de dias com a cobrança toda feita.
  - Análise com separadores: carteira por risco (gráfico em anel), fluxo dos últimos 30 dias e tendência dos últimos 6 meses.
  - Próximos vencimentos em cartões deslizantes e um aviso inteligente sobre o estado do negócio.
  - Lista "Cobrar hoje" com botões **Lembrar** (WhatsApp) e **Recebi**.
  - Indicadores: caixa, dinheiro na rua, atrasos, lucro do mês e carteira em risco (PAR30).
- **Clientes:** ficha completa (BI, morada, fiador, cobrador), histórico e nota de confiança A–D calculada pelo historial de pagamentos.
- **Empréstimos:** assistente em 4 passos (cliente → valor → condições → rever).
  - Juros por prestação ou sobre o total, prestações diárias, semanais, quinzenais ou mensais.
  - Taxa anual equivalente sempre visível, com aviso quando é muito alta.
  - O acordo é enviado ao cliente por WhatsApp.
  - Na ficha, cada prestação aparece numa linha do tempo com o seu estado.
  - Multas só são adicionadas à mão e ficam visíveis no extrato.
  - Um empréstimo pode ser dado como perdido, cancelado ou reaberto.
- **Pagamentos:** registados em segundos (Dinheiro, M-Pesa, e-Mola, mKesh, Banco), com recibo por WhatsApp.
- **Caixa:** capital posto e retirado, despesas por categoria e movimentos do mês.
- **Relatórios:** mês a mês (recebido, emprestado, juros, despesas, perdas, lucro) com comparação ao mês anterior.
  - Exportação CSV de pagamentos e empréstimos.
  - Cópia de segurança e restauro dos dados.
- **Equipa:** cobradores com comissão, clientes atribuídos e a lista de cobrança do dia enviada por WhatsApp.
- **Assistente IA (Claude):** responde a perguntas sobre os dados reais e faz o resumo do dia.
  - Escreve lembretes e mensagens com um botão para abrir no WhatsApp.
  - Propõe pagamentos e despesas que tu confirmas com um toque; nunca regista nada sozinho.
- **Resumo do dia no teu WhatsApp:** funciona mesmo sem IA.

## Pôr no ar (Netlify)

O repositório já tem o `netlify.toml`: o Netlify faz o build (`npm run build`), publica `dist/` e cria as funções do servidor.

### Base de dados

A app escolhe sozinha onde guarda os dados:

| Variável presente | Onde ficam os dados |
| --- | --- |
| `NETLIFY_DATABASE_URL` (criada ao ligar a **Netlify DB**) | PostgreSQL (Neon) |
| `DATABASE_URL` (qualquer Postgres: Supabase, Neon, Railway…) | PostgreSQL |
| nenhuma | Netlify Blobs (sem configuração) |

**Supabase (recomendado para este projeto):**
1. No Supabase, abre **Connect → Transaction pooler** e copia a connection string. Tem o formato `postgresql://postgres.<projeto>:<PALAVRA-PASSE>@aws-…pooler.supabase.com:6543/postgres`.
   - Não uses a "Direct connection" (`db.<projeto>.supabase.co:5432`): só tem IPv6 e o Netlify não a consegue usar.
   - Se a palavra-passe tiver símbolos (`@`, `#`, `/`, `?`…), escreve-os codificados (ex.: `@` → `%40`).
2. No Netlify, cria a variável `DATABASE_URL` com essa string e faz um novo deploy.
3. As tabelas são criadas sozinhas no primeiro acesso. Se preferires criá-las antes, cola o conteúdo de `supabase-schema.sql` em **SQL Editor → New query → Run**.

A chave pública (*publishable key*) do Supabase não é usada pela app. Todas as tabelas têm *Row Level Security* ativa, por isso essa chave não dá acesso aos dados; só o servidor da app, com a connection string, os consegue ler.

**Netlify DB / outro Postgres:**
1. Em **Extensions → Neon** (Netlify DB), carrega em **Connect database**. O Netlify cria a variável `NETLIFY_DATABASE_URL` sozinho.
   - Se usares outro Postgres, cria antes a variável `DATABASE_URL` com a connection string (no Supabase, usa a do *connection pooler*).
2. Faz um novo deploy.

As tabelas são criadas automaticamente no primeiro acesso: `clients`, `loans`, `payments`, `expenses`, `cash_entries`, `collectors`, `settings`, `ai_jobs` e `ourcoin_meta`. O esquema completo está em `server/schema.ts`.

Se já tinhas dados no Netlify Blobs, exporta-os antes em **Relatórios → Cópia de segurança** e restaura-os depois de ligar a base de dados.

### Variáveis de ambiente

Em **Site configuration → Environment variables**, cria:

| Variável | Obrigatória | O que é |
| --- | --- | --- |
| `APP_PASSWORD` | sim | A palavra-passe para entrar na app. |
| `SESSION_SECRET` | sim | Um texto aleatório e longo (32+ caracteres). Assina as sessões. Gera um, por exemplo, com `openssl rand -hex 32`. |
| `ANTHROPIC_API_KEY` | para o assistente | Chave da API da Anthropic (console.anthropic.com). Sem ela, a app funciona toda menos o assistente. |
| `AI_MODEL` | não | Modelo do assistente. Por defeito `claude-opus-5-5`. Para gastar menos, usa `claude-haiku-5-5`. |
| `DATABASE_URL` | não | Só se usares um Postgres que não seja a Netlify DB. |

Depois de criares as variáveis, faz **Deploys → Trigger deploy**.

Sobre o assistente:
- Cada pergunta envia ao modelo um resumo dos dados do negócio (cerca de 6 mil tokens para 20 clientes).
- As respostas correm numa função em segundo plano (até 15 min).
- Está ligado o *fallback* automático da Anthropic: se o modelo principal recusar um pedido, outro modelo responde.

## Desenvolver localmente

```bash
npm install
cp .env.example .env     # opcional: APP_PASSWORD, SESSION_SECRET, ANTHROPIC_API_KEY
npm run dev              # http://localhost:5173 — palavra-passe por defeito: ourcoin
node --experimental-strip-types dev/seed.ts   # (opcional) dados de demonstração em .data/
npm test                 # testes da lógica financeira e da API
TEST_DATABASE_URL=postgres://…/base_descartavel npm test   # inclui os testes contra PostgreSQL
```

Para usar Postgres em desenvolvimento, põe `DATABASE_URL=…` no `.env`.

Em desenvolvimento, a API corre dentro do Vite e os dados ficam em `.data/db.json`.

## Estrutura

```
shared/      domínio partilhado: tipos, cálculo de prestações/juros/atrasos, indicadores, mensagens de WhatsApp
server/      API (login, dados, validação com zod), armazenamento (PostgreSQL / Netlify Blobs / ficheiro), assistente (Claude)
netlify/functions/api.mts      /api/*  — API principal
netlify/functions/ai-run.mts   função em segundo plano que fala com a IA
src/         interface React (páginas em src/pages, componentes em src/components)
dev/         servidor da API para desenvolvimento e dados de demonstração
```

Os valores são guardados em centavos inteiros, para não haver erros de arredondamento. As prestações são arredondadas ao metical e a última absorve a diferença.

## Notas importantes

- **Uso legal:** emprestar dinheiro com juros como atividade regular pode exigir licença do Banco de Moçambique. Juros excessivos podem ser considerados usurários (Código Civil, art. 1146.º). Confirma a tua situação com um jurista. A app mostra a taxa anual equivalente e avisa quando é alta.
- **Cobrança com respeito:** todas as mensagens são educadas, e o assistente recusa escrever ameaças ou mensagens para envergonhar clientes.
- **Cópias de segurança:** em Relatórios → Cópia de segurança, descarrega um ficheiro com todos os dados. Faz isto uma vez por semana.
- **WhatsApp:** por agora, os botões abrem o WhatsApp com a mensagem escrita e tu carregas em enviar. Envio 100% automático (ex.: resumo às 8h) precisa da API oficial do WhatsApp Business (Meta) e pode ser ligado depois.
