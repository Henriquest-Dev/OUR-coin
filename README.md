# Caderno — gestão de empréstimos com IA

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

O repositório já tem o `netlify.toml`: o Netlify faz o build (`npm run build`), publica `dist/` e cria as funções do servidor. Os dados ficam no **Netlify Blobs**, que é ativado automaticamente.

Em **Site configuration → Environment variables**, cria:

| Variável | Obrigatória | O que é |
| --- | --- | --- |
| `APP_PASSWORD` | sim | A palavra-passe para entrar na app. |
| `SESSION_SECRET` | sim | Um texto aleatório e longo (32+ caracteres). Assina as sessões. Gera um, por exemplo, com `openssl rand -hex 32`. |
| `ANTHROPIC_API_KEY` | para a IA | Chave da API da Anthropic (console.anthropic.com). Sem ela, a app funciona toda menos o assistente. |
| `AI_MODEL` | não | Modelo da IA. Por defeito `claude-opus-5-5`. Para gastar menos, usa `claude-haiku-5-5`. |

Depois de criares as variáveis, faz **Deploys → Trigger deploy**.

Sobre a IA:
- Cada pergunta envia ao modelo um resumo dos dados do negócio (cerca de 6 mil tokens para 20 clientes).
- As respostas correm numa função em segundo plano (até 15 min), por isso não são cortadas pelo limite de tempo das funções normais.
- Está ligado o *fallback* automático da Anthropic: se o modelo principal recusar um pedido, outro modelo responde.

## Desenvolver localmente

```bash
npm install
cp .env.example .env     # opcional: APP_PASSWORD, SESSION_SECRET, ANTHROPIC_API_KEY
npm run dev              # http://localhost:5173 — palavra-passe por defeito: caderno
node --experimental-strip-types dev/seed.ts   # (opcional) dados de demonstração em .data/
npm test                 # testes da lógica financeira e da API
```

Em desenvolvimento, a API corre dentro do Vite e os dados ficam em `.data/db.json`.

## Estrutura

```
shared/      domínio partilhado: tipos, cálculo de prestações/juros/atrasos, indicadores, mensagens de WhatsApp
server/      API (login, dados, validação com zod), armazenamento (Netlify Blobs / ficheiro), IA (Claude)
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
