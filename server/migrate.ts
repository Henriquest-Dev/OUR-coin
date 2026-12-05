import { migrate as fillDefaults, updateDb, type Storage } from "./storage.ts";

export interface MoveReport {
  accounts: number;
  clients: number;
  loans: number;
  payments: number;
}

/**
 * Copies everything from one storage to another: server secret (so sessions and encrypted keys
 * stay valid), site config, accounts with their password hashes and saved keys, and each
 * account's business data. Safe to run twice: existing accounts are kept and their data replaced.
 */
export async function moveData(from: Storage, to: Storage): Promise<MoveReport> {
  await to.setServerSecret(await from.getSecret());
  const siteKey = await from.getConfig("openrouter_key");
  if (siteKey) await to.setConfig("openrouter_key", siteKey);

  const report: MoveReport = { accounts: 0, clients: 0, loans: 0, payments: 0 };
  for (const a of await from.listAccounts()) {
    const existing = await to.findAccountByEmail(a.email);
    if (existing && existing.id !== a.id) continue; // same email already used by another account there
    if (!existing) await to.createAccount(a);
    const key = await from.getAccountSecret(a.id, "openrouter");
    if (key) await to.setAccountSecret(a.id, "openrouter", key);
    for (const meta of await from.forAccount(a.id).listChats()) {
      const c = await from.forAccount(a.id).getChat(meta.id);
      if (c) await to.forAccount(a.id).putChat(c);
    }
    const { db } = await from.forAccount(a.id).readDb();
    const source = fillDefaults(db);
    await updateDb(to.forAccount(a.id), (target) => {
      Object.assign(target, source);
    });
    report.accounts++;
    report.clients += source.clients.length;
    report.loans += source.loans.length;
    report.payments += source.payments.length;
  }
  return report;
}
