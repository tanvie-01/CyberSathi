import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { PasswordCheck } from './PasswordCheck'

beforeEach(async () => { localStorage.clear(); await i18n.changeLanguage('en') })
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('typing updates level, toggles visibility, and stays local', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
  const openSpy = vi.spyOn(XMLHttpRequest.prototype, 'open')
  const storageSpy = vi.spyOn(Storage.prototype, 'setItem')
  render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  const input = screen.getByLabelText('Password to check')
  await userEvent.type(input, 'password')
  expect(await screen.findByText('Very weak', {}, { timeout: 7000 })).toBeInTheDocument()
  const toggle = screen.getByRole('button', { name: 'Show password' })
  expect(input).toHaveAttribute('type', 'password')
  await userEvent.click(toggle)
  expect(input).toHaveAttribute('type', 'text')
  expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => { expect(fetchSpy).not.toHaveBeenCalled(); expect(openSpy).not.toHaveBeenCalled(); expect(storageSpy).not.toHaveBeenCalled() })
}, 15000)

test('shows the offline leaked-password disclosure', () => {
  render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  expect(screen.getByText('Also checked against an offline list of 100,000 commonly leaked passwords.')).toBeInTheDocument()
})

test('online check is opt-in, debounced, and a found result overrides the local level', async () => {
  const hash = '5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8'
  const bytes = Uint8Array.from(hash.match(/../g)!.map((pair) => Number.parseInt(pair, 16)))
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(bytes.buffer) } })
  const fetchMock = vi.fn().mockResolvedValue(new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:9659365'))
  vi.stubGlobal('fetch', fetchMock)
  render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  const onlineSwitch = screen.getByRole('switch', { name: /Also check online/ })
  expect(onlineSwitch).toHaveAttribute('aria-checked', 'false')
  await userEvent.click(onlineSwitch)
  await userEvent.type(screen.getByLabelText('Password to check'), 'password')
  expect(await screen.findByText('Found 9,659,365 times in known data breaches. Do not use this password.', {}, { timeout: 3000 })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][0]).toMatch(/\/range\/[A-F0-9]{5}$/)
  expect(screen.getByText('Very weak')).toBeInTheDocument()
})

test('turning online checking off aborts its request and clears its state', async () => {
  vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(new Uint8Array(20).buffer) } })
  let requestSignal: AbortSignal | undefined
  vi.stubGlobal('fetch', vi.fn((_url, options: RequestInit) => {
    requestSignal = options.signal ?? undefined
    return new Promise<Response>(() => undefined)
  }))
  render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  const onlineSwitch = screen.getByRole('switch', { name: /Also check online/ })
  await userEvent.click(onlineSwitch)
  await userEvent.type(screen.getByLabelText('Password to check'), 'a-secure-looking-password')
  expect(await screen.findByText('Checking Have I Been Pwned…')).toBeInTheDocument()
  await waitFor(() => expect(requestSignal).toBeDefined(), { timeout: 2000 })
  await userEvent.click(onlineSwitch)
  expect(requestSignal?.aborted).toBe(true)
  expect(screen.queryByText('Checking Have I Been Pwned…')).not.toBeInTheDocument()
})

test('formats the character count in English and Bangla', async () => {
  const { unmount } = render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('Password to check'), 'x'.repeat(37))
  expect(await screen.findByText('37 characters', {}, { timeout: 3000 })).toBeInTheDocument()
  unmount()

  await i18n.changeLanguage('bn')
  render(<MemoryRouter><PasswordCheck /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('পরীক্ষার পাসওয়ার্ড'), 'x'.repeat(37))
  expect(await screen.findByText('৩৭টি অক্ষর', {}, { timeout: 3000 })).toBeInTheDocument()
})
