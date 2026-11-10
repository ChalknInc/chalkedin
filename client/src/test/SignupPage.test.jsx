// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import SignupPage from '../SignupPage.jsx'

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

// Renders the sign-up page inside a router, since it contains a <Link>.
function renderSignupPage() {
  render(
    <MemoryRouter>
      <SignupPage />
    </MemoryRouter>,
  )
}

// Fills in whichever fields have a value, picks the role if given, then clicks Submit.
async function submitForm(user, { username, password, confirmPassword, role }) {
  if (role) await user.click(screen.getByLabelText(role))
  if (username) await user.type(screen.getByLabelText('Username'), username)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  if (confirmPassword) await user.type(screen.getByLabelText('Confirm Password'), confirmPassword)
  await user.click(screen.getByRole('button', { name: 'Submit' }))
}

// A complete, valid form. Tests override the fields they care about.
const validForm = { username: 'new_teacher', password: 'password123', confirmPassword: 'password123' }

test('clicking Submit sends the username, password and role to POST /api/auth/register', async () => {
  const fetchMock = mockFetchResponse(201, { user: { id: 99, username: 'new_teacher', role: 'teacher' } })
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, { ...validForm, role: 'Teacher' })

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/auth/register')
  expect(options.method).toBe('POST')
  expect(new Headers(options.headers).get('Content-Type')).toBe('application/json')
  // Confirm Password is only checked on the page; the server doesn't take it.
  expect(JSON.parse(options.body)).toEqual({ username: 'new_teacher', password: 'password123', role: 'teacher' })
})

test.each([
  ['the username is empty', { ...validForm, username: '' }],
  ['the password is empty', { ...validForm, password: '' }],
  ['Confirm Password is empty', { ...validForm, confirmPassword: '' }],
  ['every field is empty', {}],
])('when %s, shows "Please fill out all fields" without contacting the server', async (_, form) => {
  const fetchMock = mockFetchResponse(201, {})
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, form)

  expect(await screen.findByText(/please fill out all fields/i)).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('when the passwords do not match, shows "Passwords do not match" without contacting the server', async () => {
  const fetchMock = mockFetchResponse(201, {})
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, { ...validForm, confirmPassword: 'different123' })

  expect(await screen.findByText(/passwords do not match/i)).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

// The server's 400 messages tell the user exactly what to fix, so the page shows them as-is.
test.each([
  'Username must be 3-30 characters',
  'Password must be at least 8 characters',
])('a 400 response shows the server\'s message: "%s"', async (message) => {
  mockFetchResponse(400, { error: message })
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, validForm)

  expect(await screen.findByText(message)).toBeTruthy()
})

test('a 409 response shows "Username is already taken"', async () => {
  mockFetchResponse(409, { error: 'Username is already taken' })
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, validForm)

  expect(await screen.findByText(/username is already taken/i)).toBeTruthy()
})

test('a 500 response shows "Something went wrong. Please try again."', async () => {
  mockFetchResponse(500, { error: 'Could not create account' })
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, validForm)

  expect(await screen.findByText(/something went wrong\. please try again/i)).toBeTruthy()
})

// Stand-in home page that shows the user it was handed, so the test can check it.
function FakeHomePage() {
  const { state } = useLocation()
  return <p>Home for {state?.user?.username} ({state?.user?.role})</p>
}

test('a successful sign-up goes to /home and passes along the new user', async () => {
  mockFetchResponse(201, { user: { id: 99, username: 'new_teacher', role: 'teacher' } })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/home" element={<FakeHomePage />} />
      </Routes>
    </MemoryRouter>,
  )

  await submitForm(user, { ...validForm, role: 'Teacher' })

  expect(await screen.findByText('Home for new_teacher (teacher)')).toBeTruthy()
})

// Replaces fetch with a fake that holds back its answer until the test calls respond(status, body).
function mockSlowFetch() {
  let resolveFetch
  const fetchMock = vi.fn(() => new Promise((resolve) => { resolveFetch = resolve }))
  vi.stubGlobal('fetch', fetchMock)
  async function respond(status, body) {
    await act(async () => {
      resolveFetch(new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }))
    })
  }
  return { fetchMock, respond }
}

test('Submit is disabled while waiting for the server and enabled again once it responds', async () => {
  const { fetchMock, respond } = mockSlowFetch()
  const user = userEvent.setup()
  renderSignupPage()
  const submitButton = screen.getByRole('button', { name: 'Submit' })

  await submitForm(user, validForm)
  expect(submitButton.disabled).toBe(true)

  // Clicking again while waiting must not send a second request.
  await user.click(submitButton)
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await respond(409, { error: 'Username is already taken' })
  expect(submitButton.disabled).toBe(false)
})

test('the "Login" link goes to the login page', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/login" element={<p>Login page (stand-in)</p>} />
      </Routes>
    </MemoryRouter>,
  )

  await user.click(screen.getByRole('link', { name: 'Login' }))

  expect(await screen.findByText('Login page (stand-in)')).toBeTruthy()
})

test('with no role picked, signs up as a student', async () => {
  const fetchMock = mockFetchResponse(201, { user: { id: 99, username: 'new_teacher', role: 'student' } })
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, validForm)

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).role).toBe('student')
})

test('when the server cannot be reached, shows "Something went wrong. Please try again."', async () => {
  // fetch rejects (instead of returning a response) when there's no connection.
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  const user = userEvent.setup()
  renderSignupPage()

  await submitForm(user, validForm)

  expect(await screen.findByText(/something went wrong\. please try again/i)).toBeTruthy()
})

test('both password boxes are hidden at first, and each has its own Show/Hide button', async () => {
  const user = userEvent.setup()
  renderSignupPage()
  const passwordBox = screen.getByLabelText('Password')
  const confirmBox = screen.getByLabelText('Confirm Password')

  await user.type(passwordBox, 'password123')
  await user.type(confirmBox, 'password123')
  expect(passwordBox.type).toBe('password')
  expect(confirmBox.type).toBe('password')

  // Showing one box leaves the other hidden.
  await user.click(screen.getByRole('button', { name: 'Show password' }))
  expect(passwordBox.type).toBe('text')
  expect(confirmBox.type).toBe('password')

  await user.click(screen.getByRole('button', { name: 'Show confirm password' }))
  expect(confirmBox.type).toBe('text')
  expect(confirmBox.value).toBe('password123')

  await user.click(screen.getByRole('button', { name: 'Hide password' }))
  await user.click(screen.getByRole('button', { name: 'Hide confirm password' }))
  expect(passwordBox.type).toBe('password')
  expect(confirmBox.type).toBe('password')
  expect(passwordBox.value).toBe('password123')
})

test('clicking the Show buttons does not submit the form', async () => {
  const fetchMock = mockFetchResponse(201, {})
  const user = userEvent.setup()
  renderSignupPage()

  // Fill every field so that a submit, if it happened, would reach fetch.
  await user.type(screen.getByLabelText('Username'), validForm.username)
  await user.type(screen.getByLabelText('Password'), validForm.password)
  await user.type(screen.getByLabelText('Confirm Password'), validForm.confirmPassword)
  await user.click(screen.getByRole('button', { name: 'Show password' }))
  await user.click(screen.getByRole('button', { name: 'Show confirm password' }))

  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('the passwords-match check still runs while the passwords are shown', async () => {
  const fetchMock = mockFetchResponse(201, {})
  const user = userEvent.setup()
  renderSignupPage()

  await user.click(screen.getByRole('button', { name: 'Show password' }))
  await user.click(screen.getByRole('button', { name: 'Show confirm password' }))
  await submitForm(user, { ...validForm, confirmPassword: 'different123' })

  expect(await screen.findByText(/passwords do not match/i)).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})
