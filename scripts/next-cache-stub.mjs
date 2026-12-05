export function revalidatePath() {}
export function revalidateTag() {}
export function updateTag() {}
export function refresh() {}
export function unstable_noStore() {}
export function cacheTag() {}
export function cacheLife() {}

export function unstable_cache(fn) {
  return async () => fn()
}
