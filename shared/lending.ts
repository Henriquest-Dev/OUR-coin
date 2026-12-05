/** Pages of the Empréstimos panel; everything else is the Finanças panel. */
export const LENDING_PATHS = ["/cobrancas", "/clientes", "/emprestimos", "/caixa", "/relatorios", "/equipa"];
export const isLendingPath = (path: string) => LENDING_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
