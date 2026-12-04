// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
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
// [GenAI Use] Prompt: "Fake the to-do API for the calendar tests below so they can change the assignments after a join or make it fail."
// [GenAI Use] LLM Response Start
// `todo` is the assignments GET /api/classes/todo returns before a join, and `todoAfterJoin` after one.
// With failTodo, GET /api/classes/todo answers 500.
function mockApi({ me = student, join, failReload = false, todo = [], todoAfterJoin = todo, failTodo = false }) {
  // [GenAI Use] LLM Response End
  // [GenAI Use] Reflection: Tests are comprehensive.
  let enrolled = []
  let joined = false
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (url === '/api/auth/me') return json(200, { user: me })
    if (url === '/api/classes/enrolled') {
      if (failReload && joined) return json(500, { error: 'Server error' })
      return json(200, { classes: enrolled })
    }
    // [GenAI Use] Prompt: "Fake the to-do API for the calendar tests below so they can change the assignments after a join or make it fail."
    // [GenAI Use] LLM Response Start
    if (url === '/api/classes/todo') {
      if (failTodo) return json(500, { error: 'Could not get to-do list' })
      return json(200, { assignments: joined ? todoAfterJoin : todo })
    }
    // [GenAI Use] LLM Response End
    // [GenAI Use] Reflection: Tests are comprehensive.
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

// [GenAI Use] Prompt: "Write tests for the To-Do List button on the student dashboard. Test cases like a student seeing the button linking to /todo and a teacher not seeing it."
// [GenAI Use] LLM Response Start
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
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

// [GenAI Use] Prompt: "Write tests for the calendar on the student dashboard. Test cases like Homework 1 due this month showing on the calendar, teachers not seeing it, a calendar error still showing the classes, and joining a class adding Lab 1 to the calendar."
// [GenAI Use] LLM Response Start
// A to-do assignment due on the 15th of the current month at 11:59 PM local time,
// so it lands in the month the calendar opens on.
function dueThisMonth(fields) {
  const now = new Date()
  return {
    id: 1,
    class_id: 7,
    class_name: 'CS 35L',
    title: 'Homework 1',
    due_date: new Date(now.getFullYear(), now.getMonth(), 15, 23, 59, 59).toISOString(),
    points_possible: 100,
    status: 'to_do',
    ...fields,
  }
}

test('students see a calendar of assignments from all their classes', async () => {
  mockApi({
    join: () => json(201, {}),
    todo: [
      dueThisMonth({ id: 1, title: 'Lab 3', class_id: 7, class_name: 'CS 35L' }),
      dueThisMonth({ id: 2, title: 'Problem set 5', class_id: 9, class_name: 'Math 33A' }),
    ],
  })
  renderDashboard()

  const calendar = await screen.findByRole('region', { name: 'Assignment calendar' })
  expect(await within(calendar).findByText('Lab 3')).toBeTruthy()
  expect(within(calendar).getByText('Problem set 5')).toBeTruthy()
  expect(within(calendar).getByText('Math 33A')).toBeTruthy()
})

test('teachers do not see the calendar', async () => {
  const fetchMock = mockApi({ me: { id: 1, username: 'ms_rivera', role: 'teacher' }, join: () => json(201, {}) })
  renderDashboard()

  await screen.findByText('My classes')
  expect(screen.queryByRole('region', { name: 'Assignment calendar' })).toBeNull()
  expect(fetchMock.mock.calls.some(([url]) => url === '/api/classes/todo')).toBe(false)
})

test('if the calendar cannot load, the classes still show with an error', async () => {
  mockApi({ join: () => json(201, {}), failTodo: true })
  renderDashboard()

  expect(await screen.findByText('Could not load your calendar: Could not get to-do list')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'My classes' })).toBeTruthy()
  expect(screen.getByLabelText('Join code')).toBeTruthy()
})

test('joining a class adds its assignments to the calendar', async () => {
  mockApi({
    join: () => json(201, { class: { id: 7, name: 'CS 35L' } }),
    todo: [],
    todoAfterJoin: [dueThisMonth({ title: 'Lab 1' })],
  })
  const user = userEvent.setup()
  renderDashboard()

  const calendar = await screen.findByRole('region', { name: 'Assignment calendar' })
  expect(within(calendar).queryByText('Lab 1')).toBeNull()

  await user.type(screen.getByLabelText('Join code'), 'a1b2c3d4')
  await user.click(screen.getByRole('button', { name: 'Join' }))

  expect(await within(calendar).findByText('Lab 1')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
