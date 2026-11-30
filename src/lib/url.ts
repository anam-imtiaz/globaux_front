/** Only allow http/https absolute URLs before fetching a server-provided download link. */
export function isSafeDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** Only allow http/https absolute URLs or root-relative paths for a server-provided <img src>. */
export function isSafeImageSrc(url: string): boolean {
  if (url.startsWith('/') && !url.startsWith('//')) return true
  return isSafeDownloadUrl(url)
}
