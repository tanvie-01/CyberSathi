import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import i18n from '../i18n'
import { RansomwareAlerts } from './RansomwareAlerts'

afterEach(() => vi.unstubAllGlobals())

test('starts the test-folder monitor and displays its limitation', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({ ok: true, json: async () => url.endsWith('/start') ? { status: 'monitoring', folder: 'test-folder', affected_files: 3, window_seconds: 20 } : url.endsWith('/events') ? { events: [] } : { status: 'stopped' } })))
  render(<RansomwareAlerts />)
  await screen.findByText('Stopped')
  await userEvent.click(screen.getByRole('button', { name: 'Start monitoring' }))
  expect(await screen.findByText('Monitoring test folder')).toBeInTheDocument()
  expect(screen.getByRole('meter', { name: 'Recent file activity' })).toHaveAttribute('aria-valuenow', '3')
  expect(screen.getByText('3 / 8 alert threshold')).toBeInTheDocument()
  expect(screen.getByText(/not your whole computer/i)).toBeInTheDocument()
})

test('shows extension-change breakdown and active warning reasons', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => url.endsWith('/events')
      ? { events: [] }
      : {
          status: 'possible_ransomware_behavior',
          folder: 'test-folder',
          affected_files: 8,
          window_seconds: 20,
          created_count: 4,
          modified_count: 0,
          deleted_count: 4,
          extension_changes: 4,
          reasons: ['rapid_file_changes', 'extension_changes'],
        },
  })))
  render(<RansomwareAlerts />)
  expect(await screen.findByText('Possible ransomware-like behaviour')).toBeInTheDocument()
  expect(screen.getByText(/Extension changes: 4/)).toBeInTheDocument()
  expect(screen.getByText('Rapid file change burst')).toBeInTheDocument()
  expect(screen.getByText('Multiple file extension changes')).toBeInTheDocument()
})
