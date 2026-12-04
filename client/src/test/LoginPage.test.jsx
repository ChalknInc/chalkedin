// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import LoginPage from '../pages/LoginPage.jsx'

afterEach(() => {
  // Remove the rendered page and the fake fetch so tests don't affect each other.
  cleanup()
  vi.unstubAllGlobals()
})

test('clicking Login sends the username and password to POST /api/auth/login', async () => {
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
  await user.click(screen.getByRole('button', { name: 'Login' }))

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

// Types into whichever fields have a value, then clicks Login.
async function submitForm(user, username, password) {
  if (username) await user.type(screen.getByLabelText('Username'), username)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Login' }))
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

// [GenAI Use] Prompt: "Write tests that logging in takes you to the right dashboard for your role. Test cases like a student going to /dashboard and a teacher going to /teacher-dashboard."
// [GenAI Use] LLM Response Start
// Stand-in page that shows its name and the user it was handed, so the test can check both.
function FakePage({ name }) {
  const { state } = useLocation()
  return <p>{name} for {state?.user?.username} ({state?.user?.role})</p>
}

// Logs in as a user with the given role and returns once the form is submitted.
async function logInAs(role) {
  mockFetchResponse(200, { user: { id: 1, username: 'alex_kim', role } })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/home" element={<FakePage name="Home" />} />
        <Route path="/dashboard" element={<FakePage name="Dashboard" />} />
        <Route path="/teacher-dashboard" element={<FakePage name="Teacher dashboard" />} />
      </Routes>
    </MemoryRouter>,
  )
  await submitForm(user, 'alex_kim', 'password123')
}

test('a successful student login goes to /dashboard and passes along the user', async () => {
  await logInAs('student')

  expect(await screen.findByText('Dashboard for alex_kim (student)')).toBeTruthy()
})

test('a successful teacher login goes to /teacher-dashboard and passes along the user', async () => {
  await logInAs('teacher')
  expect(await screen.findByText('Teacher dashboard for alex_kim (teacher)')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

test('Login is disabled while waiting for the server and enabled again once it responds', async () => {
  const { fetchMock, respond } = mockSlowFetch()
  const user = userEvent.setup()
  renderLoginPage()
  const submitButton = screen.getByRole('button', { name: 'Login' })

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

//genAI prompt: "Write tests for the LoginPage component that cover the case where a 
// successful password reset shows a message on the login page, and the case where the 
// login page is opened normally with no message."
test('shows the message it was sent with, e.g. after a password reset, until Login is clicked', async () => {
  mockFetchResponse(401, { error: 'Invalid username or password' })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { message: 'Your password was reset.' } }]}>
      <LoginPage />
    </MemoryRouter>,
  )

  expect(screen.getByRole('status').textContent).toBe('Your password was reset.')

  await user.type(screen.getByLabelText('Username'), 'alex_kim')
  await user.type(screen.getByLabelText('Password'), 'wrong')
  await user.click(screen.getByRole('button', { name: 'Login' }))

  expect(await screen.findByText('Invalid username or password')).toBeTruthy()
  expect(screen.queryByRole('status')).toBeNull()
})

test('shows no message when opened normally', () => {
  renderLoginPage()

  expect(screen.queryByRole('status')).toBeNull()
})
// genAI response ends
// Reflection: The tests for the LoginPage component are comprehensive.

// genAI prompt: "Write tests for the LoginPage component that cover the case
// where the 'Forgot password?' link goes to the forgot password page."
test('the "Forgot password?" link goes to the forgot password page', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<p>Forgot password page (stand-in)</p>} />
      </Routes>
    </MemoryRouter>,
  )

  await user.click(screen.getByRole('link', { name: 'Forgot password?' }))

  expect(await screen.findByText('Forgot password page (stand-in)')).toBeTruthy()
})
// genAI response ends
// Reflection: The test for the "Forgot password?" link is clear and ensures that 
// the user is directed to the correct page.