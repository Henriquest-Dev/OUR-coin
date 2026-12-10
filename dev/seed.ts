/**
 * Fills .data/db.json with realistic DEMO data for local development only.
 *   node --experimental-strip-types dev/seed.ts
 * Never run against production: it overwrites the local database file.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { emptyDb, type Loan, type PaymentMethod } from "../shared/types.ts";
import { addDays, today } from "../shared/format.ts";
import { buildSchedule } from "../shared/finance.ts";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const id = () => crypto.randomUUID();
const t = today();
const db = emptyDb();
db.settings = { ...db.settings, businessName: "OurCoin Maputo", ownerName: "Dércio Mondlane", ownerPhone: "258841112233" };

const names = ["Ana Macuácua", "Celso Nhantumbo", "Felizarda Cossa", "Júlio Mabunda", "Rosa Chissano", "Edson Matsinhe", "Isabel Tembe", "Aurélio Sitoe", "Lurdes Muianga", "Hélio Cumbe", "Marta Mondlane", "Nelson Bila", "Telma Langa", "Osvaldo Zandamela", "Sónia Machava", "Arlindo Mucavele", "Graça Nhaca", "Benedito Massingue"];
const bairros = ["Polana Caniço", "Maxaquene", "Chamanculo", "Malhangalene", "Mafalala", "Hulene", "Zimpeto", "Matola Rio", "Laulane"];
db.collectors.push({ id: "col-1", name: "Zeca Muchanga", phone: "258845556677", commissionPercent: 5, active: true, createdAt: `${addDays(t, -120)}T08:00:00Z` });
db.collectors.push({ id: "col-2", name: "Amélia Vilanculos", phone: "258866667788", commissionPercent: 4, active: true, createdAt: `${addDays(t, -90)}T08:00:00Z` });
db.cash.push({ id: id(), date: addDays(t, -100), type: "aporte", amount: 30_000_000, note: "Capital inicial", createdAt: "" });

for (const [i, name] of names.entries()) {
  db.clients.push({
    id: `c${i}`,
    name,
    phone: `25884${String(1000000 + Math.floor(rnd() * 8999999))}`,
    address: pick(bairros),
    collectorId: i % 3 === 0 ? undefined : i % 3 === 1 ? "col-1" : "col-2",
    createdAt: `${addDays(t, -95 + i)}T09:00:00Z`,
    ...(i % 4 === 0 ? { nickname: name.split(" ")[0].slice(0, 3) + "inho" } : {}),
  });
}

const methods: PaymentMethod[] = ["dinheiro", "mpesa", "mpesa", "emola", "mkesh"];
for (let k = 0; k < 26; k++) {
  const c = db.clients[k % db.clients.length];
  const start = addDays(t, -Math.floor(rnd() * 80) - 3);
  const freq = pick(["semanal", "mensal", "quinzenal", "semanal"] as const);
  const n = freq === "mensal" ? pick([1, 2, 3]) : pick([2, 4, 6]);
  const loan: Loan = {
    id: `l${k}`,
    clientId: c.id,
    principal: pick([200_000, 300_000, 500_000, 800_000, 1_000_000, 1_500_000, 2_500_000]),
    interestMode: freq === "mensal" ? "total" : "periodo",
    rate: freq === "mensal" ? pick([20, 25, 30]) : pick([5, 7, 10]),
    frequency: freq,
    installments: n,
    startDate: start,
    firstDueDate: freq === "mensal" ? addDays(start, 30) : freq === "quinzenal" ? addDays(start, 14) : addDays(start, 7),
    charges: [],
    createdAt: `${start}T10:00:00Z`,
  };
  db.loans.push(loan);
  const behaviour = rnd(); // good payer, late payer, defaulter
  for (const inst of buildSchedule(loan)) {
    if (inst.dueDate > t) break;
    if (behaviour < 0.6) db.payments.push({ id: id(), loanId: loan.id, date: inst.dueDate, amount: inst.amount, method: pick(methods), collectorId: c.collectorId, createdAt: `${inst.dueDate}T12:00:00Z` });
    else if (behaviour < 0.85) {
      const late = addDays(inst.dueDate, 2 + Math.floor(rnd() * 6));
      if (late <= t) db.payments.push({ id: id(), loanId: loan.id, date: late, amount: inst.amount, method: pick(methods), collectorId: c.collectorId, createdAt: `${late}T12:00:00Z` });
    } else break;
  }
}
for (let d = 60; d >= 0; d -= 4) {
  db.expenses.push({ id: id(), date: addDays(t, -d), amount: pick([15_000, 25_000, 50_000, 10_000]), category: pick(["transporte", "comunicacao", "transporte", "escritorio"]), description: pick(["Chapa para cobranças", "Recarga Vodacom", "Megas", "Material de escritório"]), createdAt: "" });
}
db.expenses.push({ id: id(), date: addDays(t, -2), amount: 600_000, category: "salarios", description: "Salário do Zeca", createdAt: "" });

mkdirSync(".data/jobs", { recursive: true });
writeFileSync(".data/db.json", JSON.stringify(db, null, 1));
console.log(`seeded ${db.clients.length} clients, ${db.loans.length} loans, ${db.payments.length} payments`);
