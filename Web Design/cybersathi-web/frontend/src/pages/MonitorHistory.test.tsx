import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import i18n from '../i18n'
import { Monitor } from './Monitor'
import { History } from './History'
import { Settings } from './Settings'
import userEvent from '@testing-library/user-event'

afterEach(() => vi.unstubAllGlobals())

test('monitor shows current statuses and explains offline IDS scope', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes('/wifi/') ? { status: 'changed', ssid: 'Test network' } : { status: 'stopped' } })))
  render(<MemoryRouter><Monitor /></MemoryRouter>)
  expect(await screen.findByText('Change needs review')).toBeInTheDocument()
  expect(await screen.findByText('Stopped')).toBeInTheDocument()
  expect(screen.getByText('Analyze a small CICFlowMeter CSV. Live network detection is not available.')).toBeInTheDocument()
})

test('monitor uploads selected flow CSV and displays the model result', async () => {
  await i18n.changeLanguage('en')
  const fetchMock = vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes('/ids/') ? { total: 10, suspicious: 5 } : { status: 'stopped' } }))
  vi.stubGlobal('fetch', fetchMock)
  render(<MemoryRouter><Monitor /></MemoryRouter>)
  const file = new File(['a,b\n1,2'], 'flows.csv', { type: 'text/csv' })
  Object.defineProperty(file, 'text', { value: async () => 'a,b\n1,2' })
  await userEvent.upload(screen.getByLabelText('Choose a flow CSV'), file)
  await userEvent.click(screen.getByRole('button', { name: 'Analyze flows' }))
  expect(await screen.findByText('5 of 10 flows flagged for review.')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/ids/analyze', expect.objectContaining({ method: 'POST' }))
})

test('history displays WAF records and states other sources are absent', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => ({ events: url.includes('ransomware') ? [{ id: 1, timestamp: '2026-01-01T00:00:00Z', affected_files: 8, window_seconds: 20 }] : [{ timestamp: '2026-01-01T00:00:00Z', rule_id: 'WAF-XSS', reason: 'Possible script markup' }] }) })))
  render(<MemoryRouter><History /></MemoryRouter>)
  expect(await screen.findByText('WAF-XSS')).toBeInTheDocument()
  expect(await screen.findByText('8 files changed within 20 seconds')).toBeInTheDocument()
  expect(screen.getByText(/Wi-Fi changes and link checks are not yet saved here/)).toBeInTheDocument()
})

test('settings can update appearance and language', async () => {
  await i18n.changeLanguage('en')
  const setTheme = vi.fn()
  render(<Settings theme="system" setTheme={setTheme} />)
  await userEvent.click(screen.getByRole('button', { name: 'Dark' }))
  expect(setTheme).toHaveBeenCalledWith('dark')
  await userEvent.click(screen.getByRole('button', { name: 'বাংলা' }))
  expect(await screen.findByRole('heading', { name: 'সেটিংস' })).toBeInTheDocument()
})
