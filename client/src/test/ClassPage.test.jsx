// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import ClassPage from '../pages/ClassPage.jsx'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'

afterEach(() => {
  // Remove the rendered page and the fake fetch so tests don't affect each other.
  cleanup()
  vi.unstubAllGlobals()
})

// Builds a JSON Response like the server sends.
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const course = { id: 7, name: 'CS 35L', teacher_id: 1, teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' }

const assignment = {
  id: 3,
  class_id: 7,
  title: 'Lab 1',
  description: 'Write a shell script.',
  due_date: '2099-12-15T23:59:59.000Z',
  points_possible: 10,
}

// Fakes fetch by method and URL. `routes` maps "GET /api/..." to a function that returns a Response.
function mockApi(routes) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const handler = routes[`${options.method ?? 'GET'} ${url}`]
    return handler ? handler(options) : json(404, { error: 'Not found' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Renders the class page at /classes/7, optionally with ?tab=...
function renderClassPage(search = '') {
  render(
    <MemoryRouter initialEntries={[`/classes/7${search}`]}>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

// Renders the teacher dashboard and the class page, starting at `path`.
function renderTeacherRoutes(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        <Route path="/classes/:classId" element={<ClassPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

// Returns the names of the tabs on the page.
function tabNames() {
  return screen.getAllByRole('tab').map((tab) => tab.textContent)
}

test('a teacher sees all four tabs and starts on Students', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
  })
  renderClassPage()

  expect(await screen.findByRole('heading', { name: 'CS 35L' })).toBeTruthy()
  expect(screen.getByText('Taught by Ms. Rivera')).toBeTruthy()
  expect(tabNames()).toEqual(['Students', 'Assignments', 'Announcements', 'Feedback'])
  expect(screen.getByRole('tab', { name: 'Students' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByText('No students in this class yet.')).toBeTruthy()
})

test('a student has no Students tab, even when the address asks for it', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
  })
  renderClassPage('?tab=students')

  await screen.findByRole('heading', { name: 'CS 35L' })
  expect(tabNames()).toEqual(['Assignments', 'Announcements', 'Feedback'])
  expect(await screen.findByText('No assignments yet.')).toBeTruthy()
})

test('clicking a tab switches the panel', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
  })
  const user = userEvent.setup()
  renderClassPage()

  await user.click(await screen.findByRole('tab', { name: 'Announcements' }))
  expect(screen.getByText('Announcements are coming soon.')).toBeTruthy()
})

test('shows the server error when the user is not in the class', async () => {
  mockApi({ 'GET /api/classes/7': () => json(403, { error: 'You are not enrolled in this class' }) })
  renderClassPage()
  expect(await screen.findByText('You are not enrolled in this class')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('/dashboard')
  expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull()
})

test('asks the user to log in when they are logged out', async () => {
  mockApi({ 'GET /api/classes/7': () => json(401, { error: 'Not logged in' }) })
  renderClassPage()
  expect(await screen.findByText('Not logged in')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
})

test('a teacher adds a student by username and the roster reloads', async () => {
  let roster = []
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: roster }),
    'POST /api/classes/7/students': () => {
      roster = [{ id: 2, username: 'alex_kim', display_name: 'Alex Kim', enrolled_at: '2026-11-20T10:00:00.000Z' }]
      return json(201, { added: 1 })
    },
  })
  const user = userEvent.setup()
  renderClassPage()

  await user.type(await screen.findByLabelText('Add a student by username'), ' alex_kim ')
  await user.click(screen.getByRole('button', { name: 'Add student' }))

  expect(await screen.findByText('Added alex_kim.')).toBeTruthy()
  expect(await screen.findByText('Alex Kim')).toBeTruthy()
  const addCall = fetchMock.mock.calls.find(([url, options]) => url === '/api/classes/7/students' && options?.method === 'POST')
  expect(JSON.parse(addCall[1].body)).toEqual({ username: 'alex_kim' })
})

test('adding a username that is not a student shows an error', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
    'POST /api/classes/7/students': () => json(404, { error: 'No student has that username' }),
  })
  const user = userEvent.setup()
  renderClassPage()

  await user.type(await screen.findByLabelText('Add a student by username'), 'nobody')
  await user.click(screen.getByRole('button', { name: 'Add student' }))
  expect((await screen.findByRole('alert')).textContent).toBe('No student has that username')
})

test('typing in the search box searches the roster', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
    'GET /api/classes/7/students/search?q=ale': () =>
      json(200, { students: [{ id: 2, username: 'alex_kim', display_name: null, enrolled_at: '2026-11-20T10:00:00.000Z' }] }),
  })
  const user = userEvent.setup()
  renderClassPage()

  await user.type(await screen.findByLabelText('Search the roster'), 'ale')
  expect(await screen.findByText('alex_kim')).toBeTruthy()
  // The search waits for typing to stop, so only one search request is sent.
  const searches = fetchMock.mock.calls.filter(([url]) => url.includes('/students/search'))
  expect(searches).toHaveLength(1)
})

test('a teacher creates an assignment', async () => {
  let assignments = []
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments }),
    'POST /api/classes/7/assignments': () => {
      assignments = [assignment]
      return json(201, { id: 3 })
    },
  })
  const user = userEvent.setup()
  renderClassPage('?tab=assignments')

  await user.click(await screen.findByRole('button', { name: 'New assignment' }))
  await user.type(screen.getByLabelText('Title'), 'Lab 1')
  await user.type(screen.getByLabelText('Description'), 'Write a shell script.')
  await user.clear(screen.getByLabelText('Points'))
  await user.type(screen.getByLabelText('Points'), '10')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('heading', { name: 'Lab 1' })).toBeTruthy()
  const createCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
  expect(JSON.parse(createCall[1].body)).toEqual({
    title: 'Lab 1',
    description: 'Write a shell script.',
    points_possible: 10,
    due_date: '',
  })
})

test('editing an assignment does not resend an unchanged due date', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'PUT /api/classes/7/assignments/3': () => json(200, { updated: true }),
  })
  const user = userEvent.setup()
  renderClassPage('?tab=assignments')

  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  const title = screen.getByLabelText('Title')
  await user.clear(title)
  await user.type(title, 'Lab 1 (updated)')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(true))
  const updateCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')
  expect(JSON.parse(updateCall[1].body)).toEqual({
    title: 'Lab 1 (updated)',
    description: 'Write a shell script.',
    points_possible: 10,
  })
})

test('deleting asks first, then shows the server error if it fails', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'DELETE /api/classes/7/assignments/3': () =>
      json(409, { error: 'Students have already submitted this assignment, so it cannot be deleted' }),
  })
  const user = userEvent.setup()
  renderClassPage('?tab=assignments')

  await user.click(await screen.findByRole('button', { name: 'Delete' }))
  expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
  expect((await screen.findByRole('alert')).textContent).toMatch('cannot be deleted')
})

test('a student submits text for an assignment', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
    'PUT /api/classes/7/assignments/3/submission': () => json(200, { submitted: true }),
  })
  const user = userEvent.setup()
  renderClassPage()

  const card = (await screen.findByRole('heading', { name: 'Lab 1' })).closest('article')
  expect(within(card).getByText('Not submitted')).toBeTruthy()
  expect(within(card).queryByRole('button', { name: 'Edit' })).toBeNull()

  await user.type(within(card).getByLabelText('Your answer'), 'echo hello')
  await user.click(within(card).getByRole('button', { name: 'Submit' }))

  expect(await within(card).findByText(/^Submitted /)).toBeTruthy()
  expect(within(card).getByRole('button', { name: 'Resubmit' })).toBeTruthy()
  const submitCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'PUT')
  expect(JSON.parse(submitCall[1].body)).toEqual({ text: 'echo hello' })
})

test('a graded submission shows the score and cannot be resubmitted', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/my-submissions': () =>
      json(200, {
        submissions: [{ id: 9, assignment_id: 3, text: 'echo hi', score: '8.00', graded_at: '2026-11-20T10:00:00.000Z' }],
      }),
  })
  renderClassPage()

  expect(await screen.findByText('Graded: 8 / 10')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /submit/i })).toBeNull()
})

test('a student cannot submit after the due date', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () =>
      json(200, { assignments: [{ ...assignment, due_date: '2020-01-01T00:00:00.000Z' }] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
  })
  renderClassPage()

  expect(await screen.findByText('The due date has passed, so you can no longer submit.')).toBeTruthy()
  expect(screen.queryByLabelText('Your answer')).toBeNull()
})

test('clicking a class on the teacher dashboard opens its class page', async () => {
  mockApi({
    'GET /api/auth/me': () => json(200, { user: { id: 1, username: 'ms_rivera', role: 'teacher', teacher_active: true } }),
    'GET /api/classes': () =>
      json(200, { classes: [{ id: 7, name: 'CS 35L', join_code: 'ABC12345', created_at: '2026-11-01T00:00:00.000Z' }] }),
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
  })
  const user = userEvent.setup()
  renderTeacherRoutes('/teacher-dashboard')

  await user.click(await screen.findByRole('link', { name: 'CS 35L' }))

  expect(await screen.findByRole('heading', { level: 1, name: 'CS 35L' })).toBeTruthy()
  expect(tabNames()).toEqual(['Students', 'Assignments', 'Announcements', 'Feedback'])
})

test('the back link on a teacher class page goes to the teacher dashboard', async () => {
  mockApi({
    'GET /api/auth/me': () => json(200, { user: { id: 1, username: 'ms_rivera', role: 'teacher', teacher_active: true } }),
    'GET /api/classes': () => json(200, { classes: [] }),
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
  })
  const user = userEvent.setup()
  renderTeacherRoutes('/classes/7')

  await screen.findByRole('heading', { level: 1, name: 'CS 35L' })
  await user.click(screen.getByRole('link', { name: /Dashboard/ }))

  expect(await screen.findByRole('heading', { name: 'Teacher Dashboard' })).toBeTruthy()
})

test('a due date is sent as 11:59 PM that day in local time', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'POST /api/classes/7/assignments': () => json(201, { id: 3 }),
  })
  const user = userEvent.setup()
  renderClassPage('?tab=assignments')

  await user.click(await screen.findByRole('button', { name: 'New assignment' }))
  await user.type(screen.getByLabelText('Title'), 'Lab 1')
  fireEvent.change(screen.getByLabelText('Due date (optional)'), { target: { value: '2099-12-15' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(true))
  const createCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
  expect(JSON.parse(createCall[1].body).due_date).toBe(new Date('2099-12-15T23:59:59').toISOString())
})

test('switching classes does not fetch the new class’s assignments before the class itself has loaded', async () => {
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'GET /api/classes/8': () => new Promise(() => {}),
    'GET /api/classes/8/assignments': () => json(200, { assignments: [] }),
  })
  const user = userEvent.setup()

  render(
    <MemoryRouter initialEntries={['/classes/7?tab=assignments']}>
      <Link to="/classes/8?tab=assignments">Other class</Link>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
      </Routes>
    </MemoryRouter>
  )

  expect(await screen.findByRole('heading', { name: 'CS 35L' })).toBeTruthy()
  expect(await screen.findByText('No assignments yet.')).toBeTruthy()

  await user.click(screen.getByRole('link', { name: 'Other class' }))

  expect(await screen.findByText('Loading class...')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'CS 35L' })).toBeNull()

  const pathOf = (input) => {
    const raw =
      typeof input === 'string' ? input : input instanceof Request ? input.url : String(input)
    return new URL(raw, 'http://localhost').pathname
  }
  const class8SubFetches = fetchMock.mock.calls
    .map(([input]) => pathOf(input))
    .filter((path) => path.startsWith('/api/classes/8/'))
  expect(class8SubFetches).toEqual([])
})

test('a failed delete error goes away after creating an assignment', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'DELETE /api/classes/7/assignments/3': () =>
      json(409, { error: 'Students have already submitted this assignment, so it cannot be deleted' }),
    'POST /api/classes/7/assignments': () => json(201, { id: 4 }),
  })
  const user = userEvent.setup()
  renderClassPage('?tab=assignments')

  await user.click(await screen.findByRole('button', { name: 'Delete' }))
  await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
  expect(await screen.findByText(/cannot be deleted/)).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'New assignment' }))
  await user.type(screen.getByLabelText('Title'), 'Lab 2')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('button', { name: 'New assignment' })).toBeTruthy()
  expect(screen.queryByText(/cannot be deleted/)).toBeNull()
})
