function jar() {
  const bag = globalThis.__klieenCookieJar
  if (!bag || typeof bag !== 'object') return {}
  return bag
}

export async function cookies() {
  const bag = jar()
  return {
    get(name) {
      const value = bag[name]
      if (typeof value !== 'string' || value.length === 0) return undefined
      return { name, value }
    },
    getAll() {
      return Object.entries(bag)
        .filter((entry) => typeof entry[1] === 'string')
        .map(([name, value]) => ({ name, value }))
    },
    set(name, value) {
      bag[name] = String(value)
    },
    delete(name) {
      delete bag[name]
    },
  }
}

export async function headers() {
  return new Headers()
}

export async function draftMode() {
  return { isEnabled: false, enable() {}, disable() {} }
}
