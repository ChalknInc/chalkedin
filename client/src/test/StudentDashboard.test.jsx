// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import StudentDashboard from '../pages/StudentDashboard.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Builds a JSON Response like the server sends.
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const student = { id: 2, username: 'alex_kim', role: 'student' }
const joinedClass = {
  id: 7,
  name: 'CS 35L',
  teacher_username: 'ms_rivera',
  teacher_display_name: 'Ms. Rivera',
  enrolled_at: '2026-11-20T10:00:00.000Z',
}

// Fakes the API. `join` answers POST /api/classes/join. Joining adds the class to the enrolled list.
// With failReload, getting the class list after a join answers 500.
function mockApi({ me = student, join, failReload = false }) {
  let enrolled = []
  let joined = false
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (url === '/api/auth/me') return json(200, { user: me })
    if (url === '/api/classes/enrolled') {
      if (failReload && joined) return json(500, { error: 'Server error' })
      return json(200, { classes: enrolled })
    }
    if (url === '/api/classes/join' && options.method === 'POST') {
      const res = join(JSON.parse(options.body))
      if (res.status === 201) {
        enrolled = [joinedClass]
        joined = true
      }
      return res
    }
    return json(404, { error: 'Not found' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// ClassesTable links each class to its page, so the dashboard needs a router.
function renderDashboard() {
  render(
    <MemoryRouter>
      <StudentDashboard />
    </MemoryRouter>,
  )
}

test('joining with a valid code adds the class to the table', async () => {
  const fetchMock = mockApi({ join: () => json(201, { class: { id: 7, name: 'CS 35L' } }) })
  const user = userEvent.setup()
  renderDashboard()

  expect(await screen.findByText('You are not enrolled in any classes yet.')).toBeTruthy()
  await user.type(screen.getByLabelText('Join code'), 'a1b2c3d4')
  await user.click(screen.getByRole('button', { name: 'Join' }))

  expect(await screen.findByText('You joined CS 35L.')).toBeTruthy()
  const link = await screen.findByRole('link', { name: 'CS 35L' })
  expect(link.getAttribute('href')).toBe('/classes/7')
  const joinCall = fetchMock.mock.calls.find(([url]) => url === '/api/classes/join')
  expect(JSON.parse(joinCall[1].body)).toEqual({ join_code: 'a1b2c3d4' })
})

test('a wrong code shows the server error', async () => {
  mockApi({ join: () => json(404, { error: 'No class has that code' }) })
  const user = userEvent.setup()
  renderDashboard()

  await user.type(await screen.findByLabelText('Join code'), 'ZZZZZZZZ')
  await user.click(screen.getByRole('button', { name: 'Join' }))
  expect((await screen.findByRole('alert')).textContent).toBe('No class has that code')
})

test('an empty code does not call the server', async () => {
  const fetchMock = mockApi({ join: () => json(201, {}) })
  const user = userEvent.setup()
  renderDashboard()

  await user.click(await screen.findByRole('button', { name: 'Join' }))
  expect(screen.getByRole('alert').textContent).toBe('Enter a join code.')
  expect(fetchMock.mock.calls.some(([url]) => url === '/api/classes/join')).toBe(false)
})

test('teachers do not see the join box', async () => {
  mockApi({ me: { id: 1, username: 'ms_rivera', role: 'teacher' }, join: () => json(201, {}) })
  renderDashboard()

  await screen.findByText('My classes')
  expect(screen.queryByLabelText('Join code')).toBeNull()
})

test('if the class list cannot reload after joining, the error shows under the join box', async () => {
  mockApi({ join: () => json(201, { class: { id: 7, name: 'CS 35L' } }), failReload: true })
  const user = userEvent.setup()
  renderDashboard()

  await user.type(await screen.findByLabelText('Join code'), 'a1b2c3d4')
  await user.click(screen.getByRole('button', { name: 'Join' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Could not reload your classes: Server error')
  expect(screen.getByText('You joined CS 35L.')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'My classes' })).toBeTruthy()
})

test('students see a To-Do List button that goes to the to-do list page', async () => {
  mockApi({ join: () => json(201, {}) })
  renderDashboard()

  const link = await screen.findByRole('link', { name: 'To-Do List' })
  expect(link.getAttribute('href')).toBe('/todo')
})

test('teachers do not see the To-Do List button', async () => {
  mockApi({ me: { id: 1, username: 'ms_rivera', role: 'teacher' }, join: () => json(201, {}) })
  renderDashboard()

  await screen.findByText('My classes')
  expect(screen.queryByRole('link', { name: 'To-Do List' })).toBeNull()
})

test('a pasted code with spaces around it is sent whole', async () => {
  const fetchMock = mockApi({ join: () => json(201, { class: { id: 7, name: 'CS 35L' } }) })
  const user = userEvent.setup()
  renderDashboard()
  await user.click(await screen.findByLabelText('Join code'))
  await user.paste(' A1B2C3D4 ')
  expect(screen.getByLabelText('Join code').value).toBe('A1B2C3D4')
  await user.click(screen.getByRole('button', { name: 'Join' }))
  await screen.findByText('You joined CS 35L.')
  const joinCall = fetchMock.mock.calls.find(([url]) => url === '/api/classes/join')
  expect(JSON.parse(joinCall[1].body)).toEqual({ join_code: 'A1B2C3D4' })
})
