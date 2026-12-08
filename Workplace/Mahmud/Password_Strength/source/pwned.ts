export type PwnedResult =
  | { status: 'found'; count: number }
  | { status: 'not-found' }
  | { status: 'unavailable' }
export type OnlineCheckState = PwnedResult | { status: 'checking' } | null

const RANGE_URL = 'https://api.pwnedpasswords.com/range/'

export async function checkPwned(password: string, signal: AbortSignal): Promise<PwnedResult> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  const timeout = window.setTimeout(abort, 5_000)

  try {
    if (signal.aborted) return { status: 'unavailable' }
    const bytes = new TextEncoder().encode(password)
    const digest = await crypto.subtle.digest('SHA-1', bytes)
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()
    const prefix = hash.slice(0, 5)
    const suffix = hash.slice(5)
    const response = await fetch(`${RANGE_URL}${prefix}`, {
      headers: { 'Add-Padding': 'true' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) return { status: 'unavailable' }
    const lines = (await response.text()).split(/\r?\n/)
    for (const line of lines) {
      const [candidate, rawCount] = line.split(':')
      const count = Number(rawCount)
      if (candidate?.toUpperCase() === suffix && Number.isFinite(count) && count > 0) return { status: 'found', count }
    }
    return { status: 'not-found' }
  } catch {
    return { status: 'unavailable' }
  } finally {
    window.clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
}
