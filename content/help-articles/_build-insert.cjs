const fs = require('fs')
const path = require('path')

const dir = path.join('content', 'help-articles')
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort()

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!m) throw new Error('No frontmatter')
  const meta = {}
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':')
    if (i === -1) continue
    const k = line.slice(0, i).trim()
    let v = line.slice(i + 1).trim()
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1)
    }
    meta[k] = v
  }
  return { meta, content: m[2].trim() }
}

function sqlString(s) {
  return "'" + String(s).replace(/'/g, "''") + "'"
}

const articles = files.map((f) => {
  const raw = fs.readFileSync(path.join(dir, f), 'utf8')
  const { meta, content } = parseFrontmatter(raw)
  if (!meta.slug || !meta.title || !meta.category) {
    throw new Error(`Missing fields in ${f}`)
  }
  return {
    slug: meta.slug,
    title: meta.title,
    excerpt: meta.excerpt || null,
    category: meta.category,
    content,
  }
})

const values = articles
  .map((a) => {
    const excerptSql = a.excerpt == null ? 'NULL' : sqlString(a.excerpt)
    return `(${sqlString(a.slug)}, ${sqlString(a.title)}, ${excerptSql}, ${sqlString(a.content)}, ${sqlString(a.category)}, false)`
  })
  .join(',\n')

const sql = `-- help articles drafts (sua-instancia)
INSERT INTO public.help_articles (slug, title, excerpt, content, category, is_published)
VALUES
${values}
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  category = EXCLUDED.category,
  updated_at = now()
  -- is_published intentionally NOT updated
RETURNING slug, title, is_published;
`

fs.writeFileSync(path.join(dir, '_insert.json'), JSON.stringify(articles, null, 2))
fs.writeFileSync(path.join(dir, '_insert.sql'), sql)
console.log(`Wrote ${articles.length} articles`)
console.log(articles.map((a) => a.slug).join('\n'))
console.log('SQL bytes:', Buffer.byteLength(sql, 'utf8'))
