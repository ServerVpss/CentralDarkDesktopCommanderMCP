-- CentralDark Desktop Commander MCP
-- Protecao das conexoes OAuth.
-- Preserva acesso autenticado e backend.

DO $guard$
BEGIN
    SET LOCAL lock_timeout = '3s';

    DROP POLICY IF EXISTS oauth_connections_anon_read
        ON public.oauth_connections;

    REVOKE SELECT ON TABLE public.oauth_connections
        FROM anon;

    IF has_any_column_privilege(
        'anon', 'public.oauth_connections', 'SELECT'
    ) THEN
        RAISE EXCEPTION 'Acesso anonimo residual';
    END IF;

    IF NOT has_table_privilege(
        'authenticated', 'public.oauth_connections', 'SELECT'
    ) THEN
        RAISE EXCEPTION 'Regressao authenticated';
    END IF;

    IF NOT has_table_privilege(
        'service_role', 'public.oauth_connections', 'SELECT'
    ) THEN
        RAISE EXCEPTION 'Regressao backend';
    END IF;
END
$guard$;
