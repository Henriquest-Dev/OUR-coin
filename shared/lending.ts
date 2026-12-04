import type { Db } from "./types.ts";

/** The lending area is off until turned on; accounts that already lend keep it on. */
export const lendingOn = (db: Db) => db.settings.lendingEnabled ?? (db.loans.length > 0 || db.clients.length > 0);

export const LENDING_PATHS = ["/cobrancas", "/clientes", "/emprestimos", "/caixa", "/relatorios", "/equipa"];
export const isLendingPath = (path: string) => LENDING_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
