import { afterEach, expect, test, vi } from 'vitest'
import { checkPwned } from './pwned'

const PASSWORD_HASH = '5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8'

function mockPasswordDigest() {
  const bytes = Uint8Array.from(PASSWORD_HASH.match(/../g)!.map((pair) => Number.parseInt(pair, 16)))
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(bytes.buffer) } })
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

test('uses the k-anonymity prefix and recognizes a breached password', async () => {
  mockPasswordDigest()
  const fetchMock = vi.fn().mockResolvedValue(new Response('1e4c9b93f3f0682250b6cf8331b7ee68fd8:9659365'))
  vi.stubGlobal('fetch', fetchMock)
  await expect(checkPwned('password', new AbortController().signal)).resolves.toEqual({ status: 'found', count: 9_659_365 })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.pwnedpasswords.com/range/5BAA6')
  expect(JSON.stringify([url, options.headers])).not.toContain(PASSWORD_HASH)
  expect(JSON.stringify(options.headers)).not.toContain('password')
  expect(options).not.toHaveProperty('body')
  expect(options).toMatchObject({ headers: { 'Add-Padding': 'true' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
})

test('ignores matching padding entries with a zero count', async () => {
  mockPasswordDigest()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:0')))
  await expect(checkPwned('password', new AbortController().signal)).resolves.toEqual({ status: 'not-found' })
})

test.each([
  ['network error', () => Promise.reject(new Error('offline'))],
  ['non-200 response', () => Promise.resolve(new Response('', { status: 503 }))],
])('returns unavailable for a %s', async (_name, response) => {
  mockPasswordDigest()
  vi.stubGlobal('fetch', vi.fn().mockImplementation(response))
  await expect(checkPwned('password', new AbortController().signal)).resolves.toEqual({ status: 'unavailable' })
})

test('times out after five seconds', async () => {
  vi.useFakeTimers()
  mockPasswordDigest()
  vi.stubGlobal('fetch', vi.fn((_url, options: RequestInit) => new Promise((_resolve, reject) => {
    options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
  })))
  const result = checkPwned('password', new AbortController().signal)
  await vi.advanceTimersByTimeAsync(5_000)
  await expect(result).resolves.toEqual({ status: 'unavailable' })
})
