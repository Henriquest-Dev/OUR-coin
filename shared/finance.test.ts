import { describe, expect, it } from "vitest";
import { annualRate, buildPortfolio, buildSchedule, cashBalance, evaluateLoan, kpis, mission } from "./finance.ts";
import { addMonths, formatMT, normalizePhone, parseMT } from "./format.ts";
import { emptyDb, type Loan, type Payment } from "./types.ts";

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: "L1",
  clientId: "C1",
  principal: 100_000, // 1 000 MT
  interestMode: "total",
  rate: 30,
  frequency: "semanal",
  installments: 4,
  startDate: "2026-11-01",
  firstDueDate: "2026-11-08",
  charges: [],
  createdAt: "2026-11-01T10:00:00Z",
  ...over,
});
const pay = (amount: number, date: string, id = date + amount): Payment => ({
  id,
  loanId: "L1",
  date,
  amount,
  method: "dinheiro",
  createdAt: `${date}T12:00:00Z`,
});

describe("format", () => {
  it("formats and parses meticais", () => {
    expect(formatMT(125_000)).toBe("1 250 MT");
    expect(formatMT(125_050)).toBe("1 250,50 MT");
    expect(parseMT("1 250,50")).toBe(125_050);
    expect(parseMT("1.250")).toBe(125_000);
    expect(parseMT("abc")).toBeNull();
  });
  it("normalizes Mozambican phones", () => {
    expect(normalizePhone("84 123 4567")).toBe("258841234567");
    expect(normalizePhone("+258 84 123 4567")).toBe("258841234567");
  });
  it("clamps month ends", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });
});

describe("schedule", () => {
  it("splits total with remainder on the last installment", () => {
    const s = buildSchedule(loan({ principal: 100_000, rate: 33, installments: 3 }));
    expect(s.map((i) => i.amount)).toEqual([44_300, 44_300, 44_400]);
    expect(s.map((i) => i.dueDate)).toEqual(["2026-11-08", "2026-11-15", "2026-11-22"]);
  });
  it("per-period interest multiplies by installments", () => {
    const s = buildSchedule(loan({ interestMode: "periodo", rate: 10, installments: 2 }));
    expect(s.reduce((a, i) => a + i.amount, 0)).toBe(120_000);
  });
  it("annualises the rate over the loan duration", () => {
    // 30 % over 28 days ≈ 391 % a year
    expect(Math.round(annualRate(loan()))).toBe(391);
  });
});

describe("evaluateLoan", () => {
  it("allocates payments to installments and detects lateness", () => {
    const v = evaluateLoan(loan(), [pay(32_500, "2026-11-08"), pay(10_000, "2026-11-16")], "2026-11-20");
    expect(v.totalDue).toBe(130_000);
    expect(v.schedule[0].status).toBe("pago");
    expect(v.schedule[0].paidAt).toBe("2026-11-08");
    expect(v.schedule[1].status).toBe("atrasado");
    expect(v.schedule[1].remaining).toBe(22_500);
    expect(v.daysLate).toBe(5);
    expect(v.status).toBe("atrasado");
    expect(v.balance).toBe(87_500);
  });
  it("charges are paid before installments", () => {
    const v = evaluateLoan(loan({ charges: [{ id: "x", date: "2026-11-10", amount: 5_000, note: "multa" }] }), [pay(5_000, "2026-11-11")], "2026-11-11");
    expect(v.schedule[0].paid).toBe(0);
    expect(v.overdue).toBe(32_500);
  });
  it("is settled when fully paid", () => {
    const v = evaluateLoan(loan(), [pay(130_000, "2026-11-08")], "2026-12-01");
    expect(v.status).toBe("quitado");
    expect(v.balance).toBe(0);
  });
});

describe("portfolio", () => {
  it("computes cash, income and streak", () => {
    const db = emptyDb();
    db.cash.push({ id: "k", date: "2026-11-01", type: "aporte", amount: 500_000, createdAt: "" });
    db.clients.push({ id: "C1", name: "Ana Macuácua", phone: "258841234567", createdAt: "2026-11-01T00:00:00Z" });
    db.loans.push(loan());
    db.payments.push(pay(32_500, "2026-11-08"), pay(32_500, "2026-11-15"));
    expect(cashBalance(db)).toBe(500_000 - 100_000 + 65_000);
    const pf = buildPortfolio(db, "2026-11-16");
    const k = kpis(db, pf);
    expect(k.incomeMonth).toBe(15_000); // 30/130 of 65 000
    expect(mission(db, pf).streak).toBe(2);
    expect(pf.clients[0].grade).toBe("A");
  });
});
