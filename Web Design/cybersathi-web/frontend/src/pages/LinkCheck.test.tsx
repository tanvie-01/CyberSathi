import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import i18n from '../i18n'
import { LinkCheck } from './LinkCheck'

afterEach(() => vi.unstubAllGlobals())

test('shows hostname and structural signals separately from model result', async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: 'unavailable', host: '127.0.0.1', signals: ['ip_host'] }) }))
  render(<MemoryRouter><LinkCheck /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('Link to check'), 'http://127.0.0.1/')
  await userEvent.click(screen.getByRole('button', { name: 'Check link' }))
  expect(await screen.findByText('Checker unavailable')).toBeInTheDocument()
  expect(screen.getByText('127.0.0.1')).toBeInTheDocument()
  expect(screen.getByText('The hostname is an IP address.')).toBeInTheDocument()
})
