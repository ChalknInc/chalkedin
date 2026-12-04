//GenAI prompt: "Write tests for the ForgotPasswordPage component that cover 
// the cases where the form is submitted with empty fields, where the new passwords 
// do not match, and where the 'Back to login' link is clicked."
//GenAI prompt: change the test file to include a fake login page that shows the message it was handed, so tests can check it.
// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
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

// Stand-in for the login page that shows the message it was handed, so tests can check it.
function FakeLoginPage() {
  const { state } = useLocation()
  return <p>Login page (stand-in){state?.message ? `: ${state.message}` : ''}</p>
}

// Renders the forgot password page inside a router, with a stand-in login page.
function renderForgotPasswordPage() {
  render(
    <MemoryRouter initialEntries={['/forgot-password']}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/login" element={<FakeLoginPage />} />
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


//GenAI prompt: "Write tests for the ForgotPasswordPage component that cover the case where 
// the form is submitted successfully, where the server returns an error message, and where the 
// server cannot be reached."
// genAI response:
test('clicking Reset Password sends the username, answer and new password to POST /api/auth/reset-password', async () => {
  const fetchMock = mockFetchResponse(200, { reset: true })
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, validForm)

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/auth/reset-password')
  expect(options.method).toBe('POST')
  // Confirm New Password is only checked on the page; the server doesn't take it.
  expect(JSON.parse(options.body)).toEqual({
    username: 'alex_kim',
    security_answer: 'Spider-Man',
    new_password: 'NewPass1!',
  })
})

test('a successful reset goes to the login page with a message saying it worked', async () => {
  mockFetchResponse(200, { reset: true })
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, validForm)

  expect(
    await screen.findByText('Login page (stand-in): Your password was reset. Log in with your new password.'),
  ).toBeTruthy()
})

// The server's messages say what went wrong, so the page shows them as-is.
test.each([
  [401, 'Username or security answer is incorrect'],
  [400, 'Password must be at least 8 characters with a capital letter, a number and a special character, and no spaces'],
])("a %i response shows the server's message: %s", async (status, message) => {
  mockFetchResponse(status, { error: message })
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, validForm)

  expect(await screen.findByText(message)).toBeTruthy()
  expect(screen.queryByText(/^Login page/)).toBeNull()
})

test('when the server cannot be reached, shows "Something went wrong. Please try again."', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  const user = userEvent.setup()
  renderForgotPasswordPage()

  await submitForm(user, validForm)

  expect(await screen.findByText('Something went wrong. Please try again.')).toBeTruthy()
})

test('Reset Password is disabled while waiting for the server and enabled again if it fails', async () => {
  let resolveFetch
  const fetchMock = vi.fn(() => new Promise((resolve) => { resolveFetch = resolve }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderForgotPasswordPage()
  const submitButton = screen.getByRole('button', { name: 'Reset Password' })

  await submitForm(user, validForm)
  expect(submitButton.disabled).toBe(true)

  // Clicking again while waiting must not send a second request.
  await user.click(submitButton)
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await act(async () => {
    resolveFetch(new Response(JSON.stringify({ error: 'Username or security answer is incorrect' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }))
  })
  expect(submitButton.disabled).toBe(false)
})

//genAI response ends
// Reflection: The tests for the ForgotPasswordPage component are comprehensive and cover the 
// main scenarios, including successful submission, server errors, and network issues.
