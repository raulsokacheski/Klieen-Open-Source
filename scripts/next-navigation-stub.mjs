export function redirect(path) {
  const error = new Error(`NEXT_REDIRECT:${path}`)
  error.digest = `NEXT_REDIRECT;replace;${path};307;`
  throw error
}

export function permanentRedirect(path) {
  redirect(path)
}

export function notFound() {
  const error = new Error('NEXT_NOT_FOUND')
  error.digest = 'NEXT_NOT_FOUND'
  throw error
}

export function useRouter() {
  return { push() {}, replace() {}, refresh() {} }
}

export function usePathname() {
  return '/'
}

export function useSearchParams() {
  return new URLSearchParams()
}
