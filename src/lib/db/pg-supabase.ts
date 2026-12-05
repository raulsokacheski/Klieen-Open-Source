import 'server-only'

import type { PoolClient } from 'pg'

import { readAppUserByToken } from '@/lib/auth/app-session-store'
import { getAdminPool, getPool } from '@/lib/db/client'
import { createPgAuth } from '@/lib/db/pg-auth'
import {
  buildRowExpr,
  compileFilters,
  parseSelectList,
  quoteIdent,
  type ForeignKey,
  type SqlFilter,
} from '@/lib/db/pg-postgrest'
import { createPgStorage } from '@/lib/db/pg-storage'

type Row = Record<string, unknown>

type Result = {
  data: unknown
  error: { message: string; code?: string } | null
  count: number | null
}

let foreignKeys: ForeignKey[] | null = null

type JsonKind = 'json' | 'jsonb'

let jsonColumns: Map<string, JsonKind> | null = null

async function loadJsonColumns(client: PoolClient): Promise<Map<string, JsonKind>> {
  if (jsonColumns) return jsonColumns
  const { rows } = await client.query<{ table_name: string; column_name: string; typname: JsonKind }>(`
    SELECT c.relname AS table_name,
           a.attname AS column_name,
           t.typname
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_type t ON t.oid = a.atttypid
     WHERE n.nspname = 'public'
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND t.typname IN ('json', 'jsonb')
  `)
  jsonColumns = new Map(rows.map((row) => [`${row.table_name}.${row.column_name}`, row.typname]))
  return jsonColumns
}

/**
 * node-pg manda array JS como array do Postgres. Coluna json/jsonb recebe texto JSON.
 * String já serializada entra crua. Objeto, array, número e boolean passam por stringify uma vez.
 */
function jsonParameter(value: unknown): string {
  if (typeof value === 'string') return value
  return JSON.stringify(value)
}

function jsonPlaceholder(
  table: string,
  column: string,
  value: unknown,
  kinds: Map<string, JsonKind>,
  index: number,
): { sql: string; value: unknown } {
  const kind = kinds.get(`${table}.${column}`)
  if (!kind || value == null) return { sql: `$${index}`, value }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'object') {
    return { sql: `$${index}::${kind}`, value: jsonParameter(value) }
  }
  return { sql: `$${index}`, value }
}

async function loadForeignKeys(client: PoolClient): Promise<ForeignKey[]> {
  if (foreignKeys) return foreignKeys
  const { rows } = await client.query<{
    from_table: string
    from_col: string
    to_table: string
    to_col: string
    from_unique: boolean
  }>(`
    SELECT cl.relname AS from_table,
           a.attname AS from_col,
           cr.relname AS to_table,
           af.attname AS to_col,
           EXISTS (
             SELECT 1
               FROM pg_index i
              WHERE i.indrelid = cl.oid
                AND i.indisunique
                AND i.indnkeyatts = 1
                AND a.attnum = i.indkey[0]
           ) AS from_unique
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_class cr ON cr.oid = c.confrelid
      JOIN pg_namespace n ON n.oid = cl.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      JOIN pg_attribute af ON af.attrelid = c.confrelid AND af.attnum = c.confkey[1]
     WHERE c.contype = 'f'
       AND n.nspname = 'public'
       AND cardinality(c.conkey) = 1
  `)
  foreignKeys = rows.map((row) => ({
    fromTable: row.from_table,
    fromCol: row.from_col,
    toTable: row.to_table,
    toCol: row.to_col,
    fromUnique: row.from_unique,
  }))
  return foreignKeys
}

/**
 * PostgREST devolve o texto do Postgres. O formulário público só tenta de novo
 * quando a mensagem cita a coluna que não existe (patient_email, location_id, …).
 * Os outros erros continuam genéricos no cliente; o texto real fica no log.
 */
function reportedQueryError(error: unknown): { message: string; code?: string } {
  const message = error instanceof Error ? error.message : 'falha'
  const code =
    typeof error === 'object' && error && 'code' in error && error.code != null
      ? String(error.code)
      : undefined
  console.error('Postgres query:', message)
  const missingColumn = code === '42703' || /column .+ does not exist/i.test(message)
  if (missingColumn) return { message, code }
  return { message: 'Não foi possível consultar o banco', code }
}

class PgQuery implements PromiseLike<Result> {
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private fields = '*'
  private filters: SqlFilter[] = []
  private orders: { column: string; ascending: boolean; nullsFirst?: boolean }[] = []
  private max: number | null = null
  private skip = 0
  private payload: Row | Row[] | null = null
  private one: 'many' | 'single' | 'maybe' = 'many'
  private head = false
  private wantCount = false
  private conflict: string | null = null
  private ignoreConflict = false

  constructor(
    private readonly table: string,
    private readonly admin: boolean,
    private userId: string | null,
    private email: string | null,
    private readonly accessToken: string | null,
  ) {}

  select(columns = '*', options?: { count?: 'exact'; head?: boolean }): this {
    this.fields = columns
    this.head = options?.head === true
    this.wantCount = options?.count === 'exact'
    return this
  }

  insert(value: Row | Row[]): this {
    this.mode = 'insert'
    this.payload = value
    return this
  }

  update(value: Row): this {
    this.mode = 'update'
    this.payload = value
    return this
  }

  upsert(value: Row | Row[], options?: { onConflict?: string; ignoreDuplicates?: boolean }): this {
    this.mode = 'insert'
    this.payload = value
    this.conflict = options?.onConflict ?? null
    this.ignoreConflict = options?.ignoreDuplicates === true
    return this
  }

  delete(): this {
    this.mode = 'delete'
    return this
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ op: 'eq', column, value })
    return this
  }

  neq(column: string, value: unknown): this {
    this.filters.push({ op: 'neq', column, value })
    return this
  }

  gt(column: string, value: unknown): this {
    this.filters.push({ op: 'gt', column, value })
    return this
  }

  gte(column: string, value: unknown): this {
    this.filters.push({ op: 'gte', column, value })
    return this
  }

  lt(column: string, value: unknown): this {
    this.filters.push({ op: 'lt', column, value })
    return this
  }

  lte(column: string, value: unknown): this {
    this.filters.push({ op: 'lte', column, value })
    return this
  }

  like(column: string, value: string): this {
    this.filters.push({ op: 'like', column, value })
    return this
  }

  ilike(column: string, value: string): this {
    this.filters.push({ op: 'ilike', column, value })
    return this
  }

  is(column: string, value: null | boolean): this {
    this.filters.push({ op: 'is', column, value })
    return this
  }

  in(column: string, value: unknown[]): this {
    this.filters.push({ op: 'in', column, value })
    return this
  }

  contains(column: string, value: unknown): this {
    this.filters.push({ op: 'cs', column, value })
    return this
  }

  not(column: string, operator: SqlFilter extends { op: infer O } ? O : string, value: unknown): this {
    this.filters.push({
      op: 'not',
      inner: { op: operator as 'eq', column, value },
    })
    return this
  }

  or(raw: string): this {
    this.filters.push({ op: 'or', raw })
    return this
  }

  match(values: Row): this {
    for (const [column, value] of Object.entries(values)) this.eq(column, value)
    return this
  }

  filter(column: string, operator: string, value: unknown): this {
    this.filters.push({ op: operator as 'eq', column, value })
    return this
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }): this {
    this.orders.push({
      column,
      ascending: options?.ascending !== false,
      nullsFirst: options?.nullsFirst,
    })
    return this
  }

  limit(count: number): this {
    this.max = count
    return this
  }

  range(from: number, to: number): this {
    this.skip = from
    this.max = to - from + 1
    return this
  }

  single(): this {
    this.one = 'single'
    return this
  }

  maybeSingle(): this {
    this.one = 'maybe'
    return this
  }

  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }

  private async execute(): Promise<Result> {
    try {
      if (!this.admin && !this.userId && this.accessToken) {
        const row = await readAppUserByToken(this.accessToken)
        this.userId = row?.id ?? null
        this.email = row?.email ?? null
      }
      return await runScoped(this.admin, this.userId, this.email, async (client) => {
        const fks = await loadForeignKeys(client)
        const params: unknown[] = []
        const where = compileFilters(this.filters, params, 't')
        const fields = parseSelectList(this.fields || '*')
        const built = buildRowExpr(this.table, 't', fields, fks)
        const predicates = [where, ...built.predicates].filter((part) => part && part !== 'TRUE')
        const whereSql = predicates.length > 0 ? predicates.join(' AND ') : 'TRUE'
        const table = `public.${quoteIdent(this.table)}`

        let count: number | null = null
        if (this.wantCount) {
          const counted = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM ${table} t WHERE ${whereSql}`,
            params,
          )
          count = counted.rows[0]?.n ?? 0
          if (this.head) return { data: null, error: null, count }
        }

        if (this.mode === 'select') {
          const orderSql = this.orders
            .map((item) => {
              const nulls = item.nullsFirst === undefined ? '' : item.nullsFirst ? ' NULLS FIRST' : ' NULLS LAST'
              return `t.${quoteIdent(item.column)} ${item.ascending ? 'ASC' : 'DESC'}${nulls}`
            })
            .join(', ')
          const limit: unknown[] = []
          let tail = orderSql ? ` ORDER BY ${orderSql}` : ''
          if (this.max !== null) {
            limit.push(this.max)
            tail += ` LIMIT $${params.length + limit.length}`
          }
          if (this.skip > 0) {
            limit.push(this.skip)
            tail += ` OFFSET $${params.length + limit.length}`
          }
          const selected = await client.query<{ row: Row }>(
            `SELECT ${built.expr} AS row FROM ${table} t WHERE ${whereSql}${tail}`,
            [...params, ...limit],
          )
          return shapeRows(selected.rows.map((item) => item.row), this.one, count)
        }

        const rows = Array.isArray(this.payload) ? this.payload : this.payload ? [this.payload] : []
        const jsonKinds =
          this.mode === 'insert' || this.mode === 'update' ? await loadJsonColumns(client) : null
        if (this.mode === 'insert') {
          if (rows.length === 0) return { data: [], error: null, count }
          const columns = Object.keys(rows[0])
          const values: unknown[] = []
          const tuples = rows.map((row) => {
            const marks = columns.map((column) => {
              const bound = jsonPlaceholder(this.table, column, row[column], jsonKinds!, values.length + 1)
              values.push(bound.value)
              return bound.sql
            })
            return `(${marks.join(', ')})`
          })
          const colSql = columns.map((column) => quoteIdent(column)).join(', ')
          let conflictSql = ''
          if (this.conflict) {
            const keys = this.conflict.split(',').map((item) => quoteIdent(item.trim()))
            const updates = columns
              .filter((column) => !this.conflict?.split(',').map((item) => item.trim()).includes(column))
              .map((column) => `${quoteIdent(column)} = EXCLUDED.${quoteIdent(column)}`)
            conflictSql = this.ignoreConflict || updates.length === 0
              ? ` ON CONFLICT (${keys.join(', ')}) DO NOTHING`
              : ` ON CONFLICT (${keys.join(', ')}) DO UPDATE SET ${updates.join(', ')}`
          }
          const inserted = await client.query<{ row: Row }>(
            `INSERT INTO ${table} AS t (${colSql}) VALUES ${tuples.join(', ')}${conflictSql} RETURNING ${built.expr} AS row`,
            values,
          )
          return shapeRows(inserted.rows.map((item) => item.row), this.one, count)
        }

        if (this.mode === 'update') {
          const patch = rows[0] ?? {}
          const columns = Object.keys(patch)
          const values: unknown[] = []
          const sets = columns.map((column) => {
            const bound = jsonPlaceholder(this.table, column, patch[column], jsonKinds!, values.length + 1)
            values.push(bound.value)
            return `${quoteIdent(column)} = ${bound.sql}`
          })
          const shiftedWhere = whereSql.replace(/\$(\d+)/g, (_, index: string) => `$${Number(index) + values.length}`)
          const updated = await client.query<{ row: Row }>(
            `UPDATE ${table} AS t SET ${sets.join(', ')} WHERE ${shiftedWhere} RETURNING ${built.expr} AS row`,
            [...values, ...params],
          )
          return shapeRows(updated.rows.map((item) => item.row), this.one, count)
        }

        const removed = await client.query<{ row: Row }>(
          `DELETE FROM ${table} AS t WHERE ${whereSql} RETURNING ${built.expr} AS row`,
          params,
        )
        return shapeRows(removed.rows.map((item) => item.row), this.one, count)
      })
    } catch (error) {
      const reported = reportedQueryError(error)
      return { data: null, error: reported, count: null }
    }
  }
}

function shapeRows(rows: Row[], one: 'many' | 'single' | 'maybe', count: number | null): Result {
  if (one === 'many') return { data: rows, error: null, count }
  if (rows.length > 1) return { data: null, error: { message: 'Mais de uma linha', code: 'PGRST116' }, count }
  if (rows.length === 0 && one === 'single') {
    return { data: null, error: { message: 'Nenhuma linha', code: 'PGRST116' }, count }
  }
  return { data: rows[0] ?? null, error: null, count }
}

const PG_DATE_OID = 1082

function calendarDate(value: Date): string {
  const y = value.getFullYear()
  const m = String(value.getMonth() + 1).padStart(2, '0')
  const d = String(value.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function rowsLikePostgrest(
  fields: { name: string; dataTypeID: number }[],
  rows: Row[],
): Row[] {
  const dates = fields.filter((field) => field.dataTypeID === PG_DATE_OID).map((field) => field.name)
  if (dates.length === 0) return rows
  return rows.map((row) => {
    const next = { ...row }
    for (const name of dates) {
      const value = next[name]
      if (value instanceof Date && !Number.isNaN(value.getTime())) next[name] = calendarDate(value)
    }
    return next
  })
}

async function lookupRpcReturnsSet(client: PoolClient, fn: string, argCount: number): Promise<boolean | null> {
  await client.query('SAVEPOINT rpc_meta')
  try {
    const meta = await client.query<{ proretset: boolean }>(
      `SELECT p.proretset
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = $1
          AND p.pronargs = $2`,
      [fn, argCount],
    )
    await client.query('RELEASE SAVEPOINT rpc_meta')
    if (meta.rows.length !== 1) return null
    return meta.rows[0]?.proretset === true
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT rpc_meta')
    return null
  }
}

async function runScoped(
  admin: boolean,
  userId: string | null,
  email: string | null,
  run: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  const client = await (admin ? getAdminPool() : getPool()).connect()
  try {
    await client.query('BEGIN')
    // (data + hora)::timestamptz usa o fuso da sessão. SET LOCAL acaba no COMMIT e não volta ao pool.
    await client.query(`SET LOCAL TIME ZONE 'America/Sao_Paulo'`)
    if (!admin) {
      await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId ?? ''])
      await client.query(`SELECT set_config('app.user_email', $1, true)`, [email ?? ''])
      await client.query(`SELECT set_config('app.role', $1, true)`, [userId ? 'authenticated' : 'anon'])
      await client.query(`SET LOCAL ROLE ${userId ? 'authenticated' : 'anon'}`)
    }
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export function createPgSupabase(options: { userId: string | null; email?: string | null; admin?: boolean; accessToken?: string | null }) {
  const state = {
    userId: options.userId,
    email: options.email ?? null,
    admin: options.admin === true,
    accessToken: options.accessToken ?? null,
  }

  return {
    auth: createPgAuth(state),
    storage: createPgStorage(),
    from(table: string) {
      return new PgQuery(table, state.admin, state.userId, state.email, state.accessToken)
    },
    async rpc(fn: string, args?: Record<string, unknown>) {
      try {
        if (!state.admin && !state.userId && state.accessToken) {
          const row = await readAppUserByToken(state.accessToken)
          state.userId = row?.id ?? null
          state.email = row?.email ?? null
        }
        quoteIdent(fn)
        const keys = Object.keys(args ?? {})
        keys.forEach(quoteIdent)
        const params = keys.map((key) => args?.[key])
        const call = keys.map((key, index) => `${quoteIdent(key)} := $${index + 1}`).join(', ')
        const sql = `SELECT * FROM public.${quoteIdent(fn)}(${call})`
        const scalarSql = `SELECT public.${quoteIdent(fn)}(${call}) AS result`
        const clientResult = await runScoped(state.admin, state.userId, state.email, async (client) => {
          // SELECT * FROM fn() também aceita função escalar e devolve { fn: valor }.
          // O painel espera o valor cru (supabase-js). proretset distingue os dois.
          const returnsSet = await lookupRpcReturnsSet(client, fn, keys.length)
          if (returnsSet === false) {
            const selected = await client.query(scalarSql, params)
            return { data: selected.rows[0]?.result ?? null, error: null, count: null }
          }
          await client.query('SAVEPOINT rpc_call')
          try {
            const selected = await client.query<Row>(sql, params)
            await client.query('RELEASE SAVEPOINT rpc_call')
            return {
              data: rowsLikePostgrest(selected.fields, selected.rows),
              error: null,
              count: null,
            }
          } catch (setError) {
            await client.query('ROLLBACK TO SAVEPOINT rpc_call')
            if (returnsSet === true) throw setError
            try {
              const selected = await client.query(scalarSql, params)
              return { data: selected.rows[0]?.result ?? null, error: null, count: null }
            } catch {
              throw setError
            }
          }
        })
        return clientResult
      } catch (error) {
        console.error('Postgres rpc:', error instanceof Error ? error.message : 'falha')
        return { data: null, error: { message: 'Não foi possível consultar o banco' } }
      }
    },
  }
}
