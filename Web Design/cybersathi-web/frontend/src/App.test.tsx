import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import i18n from './i18n'

beforeEach(async () => { localStorage.clear(); await i18n.changeLanguage('en') })
function renderApp() { return render(<MemoryRouter><App /></MemoryRouter>) }

test('navbar renders every core route', () => {
  renderApp()
  for (const name of ['Home', 'Link Check', 'Password', 'Wi-Fi', 'Monitor', 'History', 'WAF Events', 'Ransomware Alerts', 'Settings']) {
    expect(screen.getByRole('link', { name })).toBeInTheDocument()
  }
})

test('language toggle switches navigation and home copy', async () => {
  renderApp()
  await userEvent.click(screen.getByRole('button', { name: 'বাংলা' }))
  expect(screen.getByRole('button', { name: 'বাংলা' })).toHaveAttribute('aria-pressed', 'true')
  expect(await screen.findByRole('link', { name: 'হোম' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /সচেতন থাকুন/ })).toBeInTheDocument()
  expect(document.documentElement.lang).toBe('bn')
})

test('segmented theme control sets data-theme', async () => {
  renderApp()
  await userEvent.click(screen.getByRole('button', { name: 'Dark' }))
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
})

test('home link form opens the checker with the entered URL', async () => {
  renderApp()
  await userEvent.type(screen.getByLabelText('Link to check'), 'https://example.com/path')
  await userEvent.click(screen.getByRole('button', { name: /Check link/ }))
  expect(await screen.findByRole('heading', { name: 'Check a link' })).toBeInTheDocument()
  expect(screen.getByLabelText('Link to check')).toHaveValue('https://example.com/path')
})

test('home keeps the link form without a duplicate tool card', () => {
  renderApp()
  expect(screen.getByLabelText('Link to check')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Link Check' })).toHaveAttribute('href', '/link-check')
  expect(screen.queryByRole('heading', { name: 'Link Check' })).not.toBeInTheDocument()
})

test('home safety tools toggle expands and collapses the complete tool grid', async () => {
  renderApp()
  const toggle = screen.getByRole('button', { name: /View all/ })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('link', { name: /Open settings/ })).not.toBeInTheDocument()

  await userEvent.click(toggle)
  expect(screen.getByRole('button', { name: /Show less/ })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('link', { name: /Open settings/ })).toHaveAttribute('href', '/settings')
  expect(screen.queryByText('Not implemented yet')).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: /Show less/ }))
  expect(screen.getByRole('button', { name: /View all/ })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('link', { name: /Open settings/ })).not.toBeInTheDocument()
})

test('all navigation items are available without a menu', () => {
  renderApp()
  expect(screen.queryByRole('button', { name: /More/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Open menu/ })).not.toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toContainElement(screen.getByRole('link', { name: 'Settings' }))
})
