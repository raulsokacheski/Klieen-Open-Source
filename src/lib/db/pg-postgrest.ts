export type ForeignKey = {
  fromTable: string
  fromCol: string
  toTable: string
  toCol: string
  fromUnique: boolean
}

export type SelectField = {
  key: string
  table: string
  hint: string | null
  inner: boolean
  children: SelectField[] | null
  /** `tabela:coluna_fk(...)` — o lado esquerdo é a tabela e o direito a coluna. */
  swapTable?: string | null
  swapHint?: string | null
}

type Cmp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'is' | 'in' | 'cs'

export type SqlFilter =
  | { op: Cmp; column: string; value: unknown }
  | { op: 'not'; inner: SqlFilter }
  | { op: 'or'; raw: string }

const OPS = ['neq', 'gte', 'lte', 'ilike', 'like', 'is', 'in', 'cs', 'cd', 'gt', 'lt', 'eq', 'not'] as const

export function quoteIdent(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error('Identificador inválido')
  }
  return `"${name}"`
}

function sqlStringKey(key: string): string {
  quoteIdent(key)
  return `'${key}'`
}

export function parseSelectList(input: string): SelectField[] {
  const trimmed = input.trim()
  if (!trimmed || trimmed === '*') {
    return [{ key: '*', table: '*', hint: null, inner: false, children: null }]
  }
  return splitTop(trimmed, ',').map(parseField)
}

function parseField(raw: string): SelectField {
  const text = raw.trim()
  const paren = text.indexOf('(')
  const head = (paren === -1 ? text : text.slice(0, paren)).trim()
  const children = paren === -1 ? null : parseSelectList(text.slice(paren + 1, text.lastIndexOf(')')))
  const aliasSep = head.indexOf(':')
  const alias = aliasSep === -1 ? null : head.slice(0, aliasSep).trim()
  const named = aliasSep === -1 ? head : head.slice(aliasSep + 1).trim()
  const pieces = named.split('!')
  const table = pieces[0]
  const hints = pieces.slice(1)
  return {
    key: alias || table,
    table,
    hint: hints.find((item) => item !== 'inner') ?? null,
    inner: hints.includes('inner'),
    children,
    swapTable: alias,
    swapHint: alias ? table : null,
  }
}

function splitTop(input: string, sep: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    else if (char === sep && depth === 0) {
      parts.push(input.slice(start, i))
      start = i + 1
    }
  }
  parts.push(input.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

export function parseOrAtom(atom: string): SqlFilter {
  const dot = atom.indexOf('.')
  if (dot < 1) throw new Error('Filtro inválido')
  const column = atom.slice(0, dot)
  const rest = atom.slice(dot + 1)
  const op = OPS.find((candidate) => rest === candidate || rest.startsWith(`${candidate}.`))
  if (!op) throw new Error('Filtro inválido')
  const value = rest.slice(op.length + 1)
  if (op === 'is') {
    if (value === 'null') return { op: 'is', column, value: null }
    if (value === 'true') return { op: 'is', column, value: true }
    if (value === 'false') return { op: 'is', column, value: false }
  }
  if (op === 'in' && value.startsWith('(') && value.endsWith(')')) {
    return { op: 'in', column, value: splitTop(value.slice(1, -1), ',') }
  }
  if (op === 'not') throw new Error('Filtro inválido')
  if (op === 'cd') return { op: 'cs', column, value }
  return { op, column, value }
}

export function compileFilters(filters: SqlFilter[], params: unknown[], alias: string): string {
  const parts = filters.map((filter) => compileOne(filter, params, alias)).filter(Boolean)
  if (parts.length === 0) return 'TRUE'
  return parts.join(' AND ')
}

function compileOne(filter: SqlFilter, params: unknown[], alias: string): string {
  if (filter.op === 'or') {
    const atoms = splitTop(filter.raw, ',').map(parseOrAtom)
    const sql = atoms.map((atom) => compileOne(atom, params, alias)).join(' OR ')
    return `(${sql})`
  }
  if (filter.op === 'not') {
    return `NOT (${compileOne(filter.inner, params, alias)})`
  }
  const column = `${alias}.${quoteIdent(filter.column)}`
  if (filter.op === 'is') {
    if (filter.value === null) return `${column} IS NULL`
    return `${column} IS ${filter.value ? 'TRUE' : 'FALSE'}`
  }
  if (filter.op === 'in') {
    const list = Array.isArray(filter.value) ? filter.value : []
    if (list.length === 0) return 'FALSE'
    params.push(list)
    return `${column} = ANY($${params.length})`
  }
  if (filter.op === 'cs') {
    params.push(filter.value)
    return `${column} @> $${params.length}`
  }
  params.push(filter.value)
  const sqlOp = {
    eq: '=',
    neq: '<>',
    gt: '>',
    gte: '>=',
    lt: '<',
    lte: '<=',
    like: 'LIKE',
    ilike: 'ILIKE',
  }[filter.op]
  return `${column} ${sqlOp} $${params.length}`
}

type BuiltSelect = { expr: string; predicates: string[] }

export function buildRowExpr(
  parentTable: string,
  parentAlias: string,
  fields: SelectField[],
  fks: ForeignKey[],
  depth = 0,
): BuiltSelect {
  const predicates: string[] = []
  const star = fields.some((field) => field.table === '*')
  const scalars = fields.filter((field) => field.children === null && field.table !== '*')
  const embeds = fields.filter((field) => field.children !== null)
  const pieces: string[] = []
  if (star) pieces.push(`to_jsonb(${parentAlias})`)
  if (scalars.length > 0) {
    const args = scalars
      .map((field) => `${sqlStringKey(field.key)}, ${parentAlias}.${quoteIdent(field.table)}`)
      .join(', ')
    pieces.push(`jsonb_build_object(${args})`)
  }
  for (const embed of embeds) {
    const built = embedExpr(parentTable, parentAlias, embed, fks, depth + 1)
    predicates.push(...built.predicates)
    pieces.push(`jsonb_build_object(${sqlStringKey(embed.key)}, ${built.expr})`)
  }
  if (pieces.length === 0) pieces.push(`to_jsonb(${parentAlias})`)
  return { expr: pieces.join(' || '), predicates }
}

function embedExpr(
  parentTable: string,
  parentAlias: string,
  field: SelectField,
  fks: ForeignKey[],
  depth: number,
): BuiltSelect {
  const link = resolveLink(parentTable, field, fks)
  const childAlias = `e${depth}`
  const child = buildRowExpr(link.table, childAlias, field.children ?? [], fks, depth)
  const where =
    link.direction === 'many-to-one'
      ? `${childAlias}.${quoteIdent(link.toCol)} = ${parentAlias}.${quoteIdent(link.fromCol)}`
      : `${childAlias}.${quoteIdent(link.fromCol)} = ${parentAlias}.${quoteIdent(link.toCol)}`
  const objectSql = `(SELECT ${child.expr} FROM public.${quoteIdent(link.table)} ${childAlias} WHERE ${where} LIMIT 1)`
  const expr =
    link.direction === 'one-to-many' && !link.fromUnique
      ? `COALESCE((SELECT jsonb_agg(${child.expr}) FROM public.${quoteIdent(link.table)} ${childAlias} WHERE ${where}), '[]'::jsonb)`
      : objectSql
  const predicates = [...child.predicates]
  if (field.inner) {
    predicates.push(`EXISTS (SELECT 1 FROM public.${quoteIdent(link.table)} ${childAlias} WHERE ${where})`)
  }
  return { expr, predicates }
}

function findLink(parentTable: string, table: string, hint: string | null, fks: ForeignKey[]) {
  const toChild = fks.filter((fk) => fk.fromTable === parentTable && fk.toTable === table)
  const toParent = fks.filter((fk) => fk.fromTable === table && fk.toTable === parentTable)
  if (hint) {
    const forward = toChild.find((fk) => fk.fromCol === hint)
    if (forward) return { direction: 'many-to-one' as const, ...forward }
    const back = toParent.find((fk) => fk.fromCol === hint)
    if (back) return { direction: 'one-to-many' as const, ...back }
    return null
  }
  if (toChild.length === 1) return { direction: 'many-to-one' as const, ...toChild[0] }
  if (toParent.length === 1) return { direction: 'one-to-many' as const, ...toParent[0] }
  return null
}

function resolveLink(parentTable: string, field: SelectField, fks: ForeignKey[]) {
  const direct = findLink(parentTable, field.table, field.hint, fks)
  if (direct) return { ...direct, table: field.table }
  if (field.swapTable && field.swapHint) {
    const swapped = findLink(parentTable, field.swapTable, field.swapHint, fks)
    if (swapped) return { ...swapped, table: field.swapTable }
  }
  throw new Error(`Não achei o vínculo de ${parentTable} com ${field.table}`)
}
