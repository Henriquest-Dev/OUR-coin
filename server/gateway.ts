/**
 * SQL for the protected gateway function used by the REST storage (see restStorage.ts).
 *
 * The project's public (publishable) key can only call this function; every table keeps RLS
 * on with no policies, so the public key alone reads nothing. The function runs a batch of
 * statements in one transaction, and only for a caller holding the server token, whose SHA-256
 * is baked in below. Each statement gets its parameters as one jsonb array ($1); statements
 * marked `run` (the schema, kept up to date by the server) are executed as given.
 */
export function gatewaySql(tokenSha256: string): string {
  if (!/^[0-9a-f]{64}$/.test(tokenSha256)) throw new Error("token hash must be 64 hex chars");
  return `
create or replace function public.oc_exec(p_token text, p_statements jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  st jsonb;
  res jsonb;
  outv jsonb := '[]'::jsonb;
begin
  if p_token is null or encode(sha256(convert_to(p_token, 'UTF8')), 'hex') <> '${tokenSha256}' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  for st in select value from jsonb_array_elements(p_statements) loop
    if coalesce((st->>'run')::boolean, false) then
      -- schema upkeep: plain statements, no parameters, nothing returned
      execute st->>'q';
      outv := outv || jsonb_build_array('[]'::jsonb);
      continue;
    end if;
    execute format('with t as (%s) select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from t', st->>'q')
      into res using coalesce(st->'p', '[]'::jsonb);
    if st ? 'expect' and jsonb_array_length(res) <> (st->>'expect')::int then
      raise exception 'ourcoin_conflict' using errcode = 'P0001';
    end if;
    outv := outv || jsonb_build_array(res);
  end loop;
  return outv;
end
$fn$;

revoke all on function public.oc_exec(text, jsonb) from public;
grant execute on function public.oc_exec(text, jsonb) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
`;
}
