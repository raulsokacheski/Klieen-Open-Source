/**
 * Deixa o smoke importar módulos com `server-only` fora do bundle do Next.
 */
import { registerHooks } from 'node:module'

const empty = new URL('./server-only-empty.cjs', import.meta.url).href

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return { shortCircuit: true, url: empty }
    }
    return nextResolve(specifier, context)
  },
})
