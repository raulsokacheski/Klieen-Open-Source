// Intencionalmente vazio. Todo acesso a dados é server-side via `@/lib/db-client/server`
// (adaptador Postgres local `createPgSupabase`). Uploads usam signed URL em `@/lib/actions/storage`.
// Não importar cliente DB no browser nem `@supabase/ssr` createBrowserClient.
