// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import SignupPage from '../pages/SignupPage.jsx'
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

// Renders the sign-up page inside a router, since it contains a <Link>.
function renderSignupPage() {
  render(
    <MemoryRouter>
      <SignupPage />
    </MemoryRouter>,
  )
}

// Fills in whichever fields have a value, picks the role if given, then clicks Sign Up.
async function submitForm(user, { username, password, confirmPassword, securityAnswer, role }) {
  if (role) await user.click(screen.getByLabelText(role))
  if (username) await user.type(screen.getByLabelText('Username'), username)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  if (confirmPassword) await user.type(screen.getByLabelText('Confirm Password'), confirmPassword)
  if (securityAnswer) await user.type(screen.getByLabelText(SECURITY_QUESTION), securityAnswer)
  await user.click(screen.getByRole('button', { name: 'Sign Up' }))
}

// A complete, valid form. Tests override the fields they care about.
const validForm = {
  username: 'new_teacher',
  password: 'password123',
  confirmPassword: 'password123',
  securityAnswer: 'Spider-Man',
}

test('clicking Sign Up sends the username, password, role and security answer to POST /api/auth/register', async () => {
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
  expect(JSON.parse(options.body)).toEqual({
    username: 'new_teacher',
    password: 'password123',
    role: 'teacher',
    security_answer: 'Spider-Man',
  })
})

test.each([
  ['the username is empty', { ...validForm, username: '' }],
  ['the password is empty', { ...validForm, password: '' }],
  ['Confirm Password is empty', { ...validForm, confirmPassword: '' }],
  ['the security answer is empty', { ...validForm, securityAnswer: '' }],
  ['the security answer is only spaces', { ...validForm, securityAnswer: '   ' }],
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

// [GenAI Use] Prompt: "Write tests that signing up takes new users to profile setup. Test cases like a new teacher and a new student both landing on /profile?setup=1."
// [GenAI Use] LLM Response Start
// Stand-in home page that shows the user it was handed, so the test can check it.
// Stand-in for the profile page that shows the address it was opened at.
function FakeProfilePage() {
  const { pathname, search } = useLocation()
  return <p>Profile page at {pathname}{search}</p>
}

async function signUpAs(role, username) {
  mockFetchResponse(201, { user: { id: 99, username, role: role.toLowerCase() } })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/profile" element={<FakeProfilePage />} />
        <Route path="/dashboard" element={<p>Dashboard</p>} />
        <Route path="/teacher-dashboard" element={<p>Teacher dashboard</p>} />
      </Routes>
    </MemoryRouter>
  )
  await submitForm(user, { ...validForm, username, role })
}

test('a successful teacher sign-up goes to profile setup at /profile?setup=1', async () => {
  await signUpAs('Teacher', 'new_teacher')
  expect(await screen.findByText('Profile page at /profile?setup=1')).toBeTruthy()
})

test('a successful student sign-up goes to profile setup at /profile?setup=1', async () => {
  await signUpAs('Student', 'new_student')
  expect(await screen.findByText('Profile page at /profile?setup=1')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

test('Sign Up is disabled while waiting for the server and enabled again once it responds', async () => {
  const { fetchMock, respond } = mockSlowFetch()
  const user = userEvent.setup()
  renderSignupPage()
  const submitButton = screen.getByRole('button', { name: 'Sign Up' })

  await submitForm(user, validForm)
  expect(submitButton.disabled).toBe(true)

  // Clicking again while waiting must not send a second request.
  await user.click(submitButton)
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await respond(409, { error: 'Username is already taken' })
  expect(submitButton.disabled).toBe(false)
})


//genAI prompt: "Write tests for the SignupPage component that cover the case where the security 
// question is on the page with a hint about what it is for, and the case where the 'Login' 
// link goes to the login page."
// genAI response:
test('the security question is on the page with a hint about what it is for', () => {
  renderSignupPage()

  const answerBox = screen.getByLabelText(SECURITY_QUESTION)
  expect(answerBox.getAttribute('aria-describedby')).toBe('security-answer-hint')
  expect(screen.getByText(/reset your password if you forget it/i)).toBeTruthy()
})

//genAI response ends
// Reflection: The tests for the security question and hint are clear and ensure that the user is informed about its purpose.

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
