DO $guard$
BEGIN
  SET LOCAL lock_timeout = '3s';

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='oauth_connections'
    AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'RLS ausente: operacao cancelada';
  END IF;

  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
    ON TABLE public.oauth_connections FROM anon, authenticated;

  IF EXISTS (
    SELECT 1 FROM (VALUES ('anon'), ('authenticated')) r(role_name)
    CROSS JOIN (VALUES ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) p(privilege)
    WHERE has_table_privilege(r.role_name, 'public.oauth_connections', p.privilege)
  ) OR EXISTS (
    SELECT 1 FROM (VALUES ('anon'), ('authenticated')) r(role_name)
    WHERE has_any_column_privilege(r.role_name, 'public.oauth_connections', 'REFERENCES')
  ) THEN
    RAISE EXCEPTION 'Privilegio administrativo residual: operacao cancelada';
  END IF;

  IF EXISTS (
    SELECT 1 FROM (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) p(privilege)
    WHERE has_table_privilege('anon', 'public.oauth_connections', p.privilege)
       OR NOT has_table_privilege('authenticated', 'public.oauth_connections', p.privilege)
       OR NOT has_table_privilege('service_role', 'public.oauth_connections', p.privilege)
  ) OR has_any_column_privilege('anon', 'public.oauth_connections', 'SELECT,INSERT,UPDATE')
  THEN
    RAISE EXCEPTION 'Regressao de acesso: operacao cancelada';
  END IF;
END
$guard$;
