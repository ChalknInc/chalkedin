// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import LoginPage from '../LoginPage.jsx'

afterEach(() => {
  // Remove the rendered page and the fake fetch so tests don't affect each other.
  cleanup()
  vi.unstubAllGlobals()
})

test('clicking Submit sends the username and password to POST /api/auth/login', async () => {
  // Replace fetch with a fake that records its calls and answers like a login.
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ user: { id: 1, username: 'alex_kim', role: 'student' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)

  // User Input Section
  const user = userEvent.setup()
  // LoginPage contains a <Link>, which only works inside a router.
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await user.type(screen.getByLabelText('Username'), 'alex_kim')
  await user.type(screen.getByLabelText('Password'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  // Catch fetch call and check body contents
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/auth/login')
  expect(options.method).toBe('POST')
  expect(new Headers(options.headers).get('Content-Type')).toBe('application/json')
  expect(JSON.parse(options.body)).toEqual({ username: 'alex_kim', password: 'password123' })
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

// Renders the login page inside a router, since it contains a <Link>.
function renderLoginPage() {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

// Types into whichever fields have a value, then clicks Submit.
async function submitForm(user, username, password) {
  if (username) await user.type(screen.getByLabelText('Username'), username)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Submit' }))
}

test('a 401 response shows "Invalid username or password" and clears the form', async () => {
  mockFetchResponse(401, { error: 'Invalid username or password' })
  const user = userEvent.setup()
  renderLoginPage()

  await submitForm(user, 'alex_kim', 'wrongpassword')

  expect(await screen.findByText(/invalid username or password/i)).toBeTruthy()
  expect(screen.getByLabelText('Username').value).toBe('')
  expect(screen.getByLabelText('Password').value).toBe('')
})

test.each([
  ['the username is empty', '', 'password123'],
  ['the password is empty', 'alex_kim', ''],
  ['both fields are empty', '', ''],
])('when %s, shows "Please enter your username and password" without contacting the server', async (_, username, password) => {
  const fetchMock = mockFetchResponse(200, {})
  const user = userEvent.setup()
  renderLoginPage()

  await submitForm(user, username, password)

  expect(await screen.findByText(/please enter your username and password/i)).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('a 400 response shows "Please enter your username and password"', async () => {
  mockFetchResponse(400, { error: 'Username and password are required' })
  const user = userEvent.setup()
  renderLoginPage()

  await submitForm(user, 'alex_kim', 'password123')

  expect(await screen.findByText(/please enter your username and password/i)).toBeTruthy()
})

// Stand-in home page that shows the user it was handed, so the test can check it.
function FakeHomePage() {
  const { state } = useLocation()
  return <p>Home for {state?.user?.username} ({state?.user?.role})</p>
}

test('a successful login goes to /home and passes along the user', async () => {
  mockFetchResponse(200, { user: { id: 1, username: 'alex_kim', role: 'student' } })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/home" element={<FakeHomePage />} />
      </Routes>
    </MemoryRouter>,
  )

  await submitForm(user, 'alex_kim', 'password123')

  expect(await screen.findByText('Home for alex_kim (student)')).toBeTruthy()
})

test('a 500 response shows "Something went wrong. Please try again."', async () => {
  mockFetchResponse(500, { error: 'Could not log in' })
  const user = userEvent.setup()
  renderLoginPage()

  await submitForm(user, 'alex_kim', 'password123')

  expect(await screen.findByText(/something went wrong\. please try again/i)).toBeTruthy()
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
  renderLoginPage()
  const submitButton = screen.getByRole('button', { name: 'Submit' })

  await submitForm(user, 'alex_kim', 'wrongpassword')
  expect(submitButton.disabled).toBe(true)

  // Clicking again while waiting must not send a second request.
  await user.click(submitButton)
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await respond(401, { error: 'Invalid username or password' })
  expect(submitButton.disabled).toBe(false)
})

test('the "Sign Up" link goes to the sign-up page', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<p>Sign-up page (stand-in)</p>} />
      </Routes>
    </MemoryRouter>,
  )

  await user.click(screen.getByRole('link', { name: 'Sign Up' }))

  expect(await screen.findByText('Sign-up page (stand-in)')).toBeTruthy()
})

test('when the server cannot be reached, shows "Something went wrong. Please try again."', async () => {
  // fetch rejects (instead of returning a response) when there's no connection.
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  const user = userEvent.setup()
  renderLoginPage()

  await submitForm(user, 'alex_kim', 'password123')

  expect(await screen.findByText(/something went wrong\. please try again/i)).toBeTruthy()
})

test('the password is hidden at first, and Show/Hide reveals it and hides it again', async () => {
  const user = userEvent.setup()
  renderLoginPage()
  const passwordBox = screen.getByLabelText('Password')

  await user.type(passwordBox, 'password123')
  expect(passwordBox.type).toBe('password')

  await user.click(screen.getByRole('button', { name: 'Show password' }))
  expect(passwordBox.type).toBe('text')
  expect(passwordBox.value).toBe('password123')

  await user.click(screen.getByRole('button', { name: 'Hide password' }))
  expect(passwordBox.type).toBe('password')
  expect(passwordBox.value).toBe('password123')
})

test('clicking Show password does not submit the form', async () => {
  const fetchMock = mockFetchResponse(200, {})
  const user = userEvent.setup()
  renderLoginPage()

  // Fill both fields so that a submit, if it happened, would reach fetch.
  await user.type(screen.getByLabelText('Username'), 'alex_kim')
  await user.type(screen.getByLabelText('Password'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Show password' }))

  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a shown password is still sent when the form is submitted', async () => {
  const fetchMock = mockFetchResponse(200, { user: { id: 1, username: 'alex_kim', role: 'student' } })
  const user = userEvent.setup()
  renderLoginPage()

  await user.click(screen.getByRole('button', { name: 'Show password' }))
  await submitForm(user, 'alex_kim', 'password123')

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ username: 'alex_kim', password: 'password123' })
})
