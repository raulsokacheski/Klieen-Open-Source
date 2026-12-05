import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sanitizeClinicalHtml } from '@/lib/security/sanitize-clinical-html'

describe('sanitizeClinicalHtml', () => {
  it('remove script tags em documento completo', () => {
    const raw = `<!DOCTYPE html><html><head><style>.a{}</style></head><body><p>ok</p><script>alert(1)</script></body></html>`
    const out = sanitizeClinicalHtml(raw)
    assert.equal(out.toLowerCase().includes('<script'), false)
    assert.equal(out.includes('ok'), true)
    assert.equal(out.toLowerCase().includes('<style'), true)
  })

  it('remove event handlers', () => {
    const out = sanitizeClinicalHtml('<img src="x" onerror="alert(1)" alt="rx" />')
    assert.equal(out.toLowerCase().includes('onerror'), false)
  })

  it('remove javascript: urls', () => {
    const out = sanitizeClinicalHtml('<a href="javascript:alert(1)">x</a>')
    assert.equal(out.toLowerCase().includes('javascript:'), false)
  })

  it('mantém o CSS do Tailwind quando @property usa <length>', () => {
    const raw = `<!DOCTYPE html><html><head><style>
      @property --tw-border-spacing-x { syntax: "<length>"; inherits: false; }
      .absolute { position: absolute; }
      .opacity-\\[0\\.06\\] { opacity: 0.06; }
    </style></head><body><div class="absolute opacity-[0.06]">Ana</div><script>alert(1)</script></body></html>`
    const out = sanitizeClinicalHtml(raw)
    assert.equal(out.toLowerCase().includes('<script'), false)
    assert.equal(out.toLowerCase().includes('<style'), true)
    assert.equal(out.includes('position: absolute') || out.includes('position:absolute'), true)
    assert.equal(out.includes('opacity: 0.06') || out.includes('opacity:0.06'), true)
    assert.equal(out.includes('class="absolute opacity-[0.06]"'), true)
  })

  it('preserva markup clínico básico', () => {
    const out = sanitizeClinicalHtml(
      '<div class="rx" data-print-root="root"><table><tr><td>OD</td></tr></table></div>',
    )
    assert.equal(out.includes('data-print-root'), true)
    assert.equal(out.includes('<table>'), true)
    assert.equal(out.includes('OD'), true)
  })
})
