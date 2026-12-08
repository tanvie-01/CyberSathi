import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import i18n from '../i18n'
import { TrustedWifi } from './TrustedWifi'

afterEach(() => vi.unstubAllGlobals())

test('compares a current SSID and explains the limited result', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes('/current') ? { status: 'matched', ssid: 'Demo WiFi' } : url.includes('/monitor') ? { status: 'no_baseline', reasons: [] } : { profiles: [] } })))
  render(<TrustedWifi />)
  await screen.findByText('No automatic trusted baseline')
  await userEvent.click(screen.getByRole('button', { name: 'Compare name only' }))
  expect(await screen.findByText('Demo WiFi')).toBeInTheDocument()
  expect(screen.getByText(/Changes are signals, not proof of an attack/i)).toBeInTheDocument()
})

test('asks before deleting a selected profile', async () => {
  await i18n.changeLanguage('en')
  const request = vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes('/monitor') ? { status: 'no_baseline', reasons: [] } : { profiles: [{ id: 'abc', ssid: 'Demo', security: 'WPA2' }] } }))
  vi.stubGlobal('fetch', request)
  render(<TrustedWifi />)
  await userEvent.click(await screen.findByRole('button', { name: 'Delete Demo profile' }))
  expect(screen.getByRole('dialog', { name: 'Remove this network?' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Keep profile' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(request).not.toHaveBeenCalledWith('/api/wifi/profiles/delete', expect.anything())
})

test('confirms deletion using the selected profile id', async () => {
  await i18n.changeLanguage('en')
  const request = vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes('/monitor') ? { status: 'no_baseline', reasons: [] } : url.includes('/delete') ? { deleted: true } : { profiles: [{ id: 'abc', ssid: 'Demo', security: 'WPA2' }] } }))
  vi.stubGlobal('fetch', request)
  render(<TrustedWifi />)
  await userEvent.click(await screen.findByRole('button', { name: 'Delete Demo profile' }))
  await userEvent.click(screen.getByRole('button', { name: 'Delete profile' }))
  expect(request).toHaveBeenCalledWith('/api/wifi/profiles/delete', expect.objectContaining({ method: 'POST', body: JSON.stringify({ id: 'abc' }) }))
  expect(await screen.findByText('Saved profile deleted.')).toBeInTheDocument()
})
