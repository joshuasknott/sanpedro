// The regular build requests relative files. The downloadable edition embeds
// the same bytes, including the car stereo and the printable postcard set.
const resources = new Map<string, string>()

export function assetURL(path: string) {
  if (import.meta.env?.MODE !== 'offline') return './' + path
  // Query strings only invalidate stale HTTP caches on the hosted site.
  path = path.split('?', 1)[0]
  const existing = resources.get(path)
  if (existing) return existing
  const tag = document.getElementById('asset:' + path)
  if (!tag?.dataset.mime || !tag.textContent) throw Error('Missing embedded file ' + path)
  const raw = atob(tag.textContent)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: tag.dataset.mime }))
  resources.set(path, url)
  tag.remove()
  return url
}
