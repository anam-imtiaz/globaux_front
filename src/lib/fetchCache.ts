type Entry = { data: unknown; expiresAt: number }

const _cache = new Map<string, Entry>()
const _inflight = new Map<string, Promise<unknown>>()

export function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 5 * 60 * 1000,
): Promise<T> {
  const hit = _cache.get(key)
  if (hit && hit.expiresAt > performance.now()) return Promise.resolve(hit.data as T)

  const pending = _inflight.get(key)
  if (pending) return pending as Promise<T>

  const promise = fetcher()
    .then(data => {
      _cache.set(key, { data, expiresAt: performance.now() + ttlMs })
      _inflight.delete(key)
      return data
    })
    .catch(err => {
      _inflight.delete(key)
      throw err
    })

  _inflight.set(key, promise as Promise<unknown>)
  return promise
}

export function invalidateCache(keyPrefix?: string) {
  if (!keyPrefix) {
    _cache.clear()
    return
  }
  for (const key of _cache.keys()) {
    if (key.startsWith(keyPrefix)) _cache.delete(key)
  }
}
