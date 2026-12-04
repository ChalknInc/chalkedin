//GenAI prompt: "Write tests for the ForgotPasswordPage component that cover 
// the cases where the form is submitted with empty fields, where the new passwords 
// do not match, and where the 'Back to login' link is clicked."

// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx'
import { SECURITY_QUESTION } from '../securityQuestion.js'

afterEach(() => {
  // Remove the rendered page and the fake fetch so tests don't affect each other.
  cleanup()
  vi.unstubAllGlobals()
})

// Replaces fetch with a fake that answers every request with this status and JSON body.
function mockFetchResponse(status, body) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Renders the forgot password page inside a router, with a stand-in login page.
function renderForgotPasswordPage() {
  render(
    <MemoryRouter initialEntries={['/forgot-password']}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/login" element={<p>Login page (stand-in)</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

// Fills in whichever fields have a value, then clicks Reset Password.
async function submitForm(user, { username, securityAnswer, newPassword, confirmPassword }) {
  if (username) await user.type(screen.getByLabelText('Username'), username)
  if (securityAnswer) await user.type(screen.getByLabelText(SECURITY_QUESTION), securityAnswer)
  if (newPassword) await user.type(screen.getByLabelText('New Password'), newPassword)
  if (confirmPassword) await user.type(screen.getByLabelText('Confirm New Password'), confirmPassword)
  await user.click(screen.getByRole('button', { name: 'Reset Password' }))
}

// A complete, valid form. Tests override the fields they care about.
const validForm = {
  username: 'alex_kim',
  securityAnswer: 'Spider-Man',
  newPassword: 'NewPass1!',
  confirmPassword: 'NewPass1!',
}

test('the page asks the security question and for a new password', () => {
  renderForgotPasswordPage()

  expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy()
  expect(screen.getByLabelText('Username')).toBeTruthy()
  expect(screen.getByLabelText(SECURITY_QUESTION)).toBeTruthy()
  expect(screen.getByLabelText('New Password').getAttribute('type')).toBe('password')
  expect(screen.getByLabelText('Confirm New Password').getAttribute('type')).toBe('password')
})

test.each([
  ['the username is empty', { ...validForm, username: '' }],
  ['the security answer is empty', { ...validForm, securityAnswer: '' }],
  ['the security answer is only spaces', { ...validForm, securityAnswer: '   ' }],
  ['the new password is empty', { ...validForm, newPassword: '' }],
  ['Confirm New Password is empty', { ...validForm, confirmPassword: '' }],
])('when %s, shows "Please fill out all fields" without contacting the server', async (_, form) => {
  const fetchMock = mockFetchResponse(200, { reset: true })
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, form)

  expect(await screen.findByText('Please fill out all fields')).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('when the new passwords do not match, shows "Passwords do not match" without contacting the server', async () => {
  const fetchMock = mockFetchResponse(200, { reset: true })
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, { ...validForm, confirmPassword: 'Different1!' })

  expect(await screen.findByText('Passwords do not match')).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('the "Back to login" link goes to the login page', async () => {
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await user.click(screen.getByRole('link', { name: 'Back to login' }))

  expect(await screen.findByText('Login page (stand-in)')).toBeTruthy()
})

//genAI response ends
// Reflection: The tests for the ForgotPasswordPage component are comprehensive and
// cover the main scenarios, including form validation and navigation.