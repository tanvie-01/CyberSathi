import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InfoNote } from './InfoNote'
import i18n from '../i18n'

test('reveals and hides optional information', async () => {
  await i18n.changeLanguage('en')
  render(<InfoNote>Useful details</InfoNote>)
  const control = screen.getByLabelText('More information')
  expect(control.parentElement).not.toHaveAttribute('open')
  await userEvent.click(control)
  expect(control.parentElement).toHaveAttribute('open')
  expect(screen.getByText('Useful details')).toBeVisible()
  await userEvent.click(control)
  expect(control.parentElement).not.toHaveAttribute('open')
})
