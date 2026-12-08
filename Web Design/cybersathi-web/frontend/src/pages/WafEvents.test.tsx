import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import i18n from '../i18n'
import { WafEvents } from './WafEvents'

afterEach(() => vi.unstubAllGlobals())

test('shows a detected event and the detection-only limit', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ mode: 'detection-only', events: [{ timestamp: '2026-01-01T00:00:00Z', rule_id: 'WAF-XSS', reason: 'Possible script markup', status: 'detected' }] }) }))
  render(<WafEvents />)
  expect(await screen.findByText('WAF-XSS')).toBeInTheDocument()
  expect(screen.getByText('Detected')).toBeInTheDocument()
  expect(screen.getByText(/Pattern matches are not blocked/i)).toBeInTheDocument()
})

test('allows toggling between detection-only and blocking modes', async () => {
  await i18n.changeLanguage('en')
  const fetchMock = vi.fn().mockImplementation(async (url: string) => {
    if (url.includes('/api/waf/mode')) {
      return { ok: true, json: async () => ({ mode: 'blocking' }) }
    }
    return {
      ok: true,
      json: async () => ({
        mode: 'detection-only',
        events: [{ timestamp: '2026-01-01T00:00:00Z', rule_id: 'WAF-SQLI', reason: 'Possible SQL injection', status: 'blocked' }],
      }),
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<WafEvents />)
  expect(await screen.findByText('Blocked')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Blocking' }))
  expect(fetchMock).toHaveBeenCalledWith('/api/waf/mode', expect.objectContaining({ method: 'POST' }))
  expect(await screen.findByText(/Blocking mode returns HTTP 403/i)).toBeInTheDocument()
})

test('shows unavailable when the backend cannot be reached', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  render(<WafEvents />)
  expect(await screen.findByText(/Events unavailable/)).toBeInTheDocument()
})
