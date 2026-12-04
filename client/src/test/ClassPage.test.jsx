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

test('a teacher sees all five tabs and starts on Students', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
    'GET /api/classes/7/study-groups': () => json(200, { groups: [] }),
  })
  renderClassPage()

  expect(await screen.findByRole('heading', { name: 'CS 35L' })).toBeTruthy()
  expect(screen.getByText('Taught by Ms. Rivera')).toBeTruthy()
  expect(tabNames()).toEqual(['Students', 'Assignments', 'Announcements', 'Feedback', 'Study groups'])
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
  expect(tabNames()).toEqual(['Assignments', 'Grades', 'Announcements', 'Feedback', 'Study groups'])
  expect(await screen.findByText('No assignments yet.')).toBeTruthy()
})

test('clicking a tab switches the panel', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
    'GET /api/classes/7/announcements': () => json(200, { announcements: [] }),
  })
  const user = userEvent.setup()
  renderClassPage()

  await user.click(await screen.findByRole('tab', { name: 'Announcements' }))
  expect(await screen.findByText('This class has no announcements yet.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'New announcement' })).toBeNull()
})

test('a teacher posts an announcement and it shows in the list', async () => {
  let announcements = []
  const fetchMock = mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/announcements': () => json(200, { announcements }),
    'POST /api/classes/7/announcements': () => {
      announcements = [
        { id: 1, title: 'Quiz Friday', body: 'Bring a pencil.', created_at: '2026-12-01T10:00:00.000Z', author_username: 'ms_rivera' },
      ]
      return json(201, { id: 1 })
    },
  })
  const user = userEvent.setup()
  renderClassPage('?tab=announcements')

  await user.click(await screen.findByRole('button', { name: 'New announcement' }))
  await user.type(screen.getByLabelText('Title (optional)'), 'Quiz Friday')
  await user.type(screen.getByLabelText('Message'), 'Bring a pencil.')
  await user.click(screen.getByRole('button', { name: 'Post' }))

  expect(await screen.findByRole('heading', { name: 'Quiz Friday' })).toBeTruthy()
  expect(screen.getByText('Bring a pencil.')).toBeTruthy()
  const postCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
  expect(JSON.parse(postCall[1].body)).toEqual({ title: 'Quiz Friday', body: 'Bring a pencil.' })
})

test('if the list fails to reload after posting, the teacher is told the announcement was still posted', async () => {
  let posted = false
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/announcements': () =>
      posted ? json(500, { error: 'Could not get announcements' }) : json(200, { announcements: [] }),
    'POST /api/classes/7/announcements': () => {
      posted = true
      return json(201, { id: 1 })
    },
  })
  const user = userEvent.setup()
  renderClassPage('?tab=announcements')

  await user.click(await screen.findByRole('button', { name: 'New announcement' }))
  await user.type(screen.getByLabelText('Message'), 'Bring a pencil.')
  await user.click(screen.getByRole('button', { name: 'Post' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Your announcement was posted, but the list could not be reloaded. Refresh the page to see it.',
  )
  // The form is closed, so the teacher isn't invited to post the same announcement again.
  expect(screen.queryByLabelText('Message')).toBeNull()
})

test('a teacher reads feedback but cannot post it', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/feedback': () =>
      json(200, { posts: [{ id: 1, body: 'Great class!', created_at: '2026-12-01T10:00:00.000Z', author_username: null }] }),
  })
  renderClassPage('?tab=feedback')

  expect(await screen.findByText('Great class!')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'New feedback' })).toBeNull()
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

// [GenAI Use] Prompt: "Write tests for the Taught by link on the class page. Test cases like clicking Ms. Rivera opening her profile and the link showing ms_rivera when she has no display name."
// [GenAI Use] LLM Response Start
test("clicking the teacher's name in \"Taught by\" opens their profile", async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
  })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/classes/7']}>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
        <Route path="/profile/:userId" element={<p>Profile page</p>} />
      </Routes>
    </MemoryRouter>,
  )

  const teacherLink = await screen.findByRole('link', { name: 'Ms. Rivera' })
  expect(teacherLink.getAttribute('href')).toBe('/profile/1')
  await user.click(teacherLink)
  expect(await screen.findByText('Profile page')).toBeTruthy()
})

test('the "Taught by" link shows the username when the teacher has no display name', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: { ...course, teacher_display_name: null }, my_role: 'teacher' }),
    'GET /api/classes/7/students': () => json(200, { students: [] }),
  })
  renderClassPage()

  const teacherLink = await screen.findByRole('link', { name: 'ms_rivera' })
  expect(teacherLink.getAttribute('href')).toBe('/profile/1')
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

test('adding a username that is not a student shows an error (server answers 404)', async () => {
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

// [GenAI Use] Prompt: "Write a test that clicking a student's username in the roster opens their profile. Test case: clicking alex_kim opens /profile/2."
// [GenAI Use] LLM Response Start
test("clicking a student's username in the roster opens their profile", async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/students': () =>
      json(200, { students: [{ id: 2, username: 'alex_kim', display_name: 'Alex Kim', enrolled_at: '2026-11-20T10:00:00.000Z' }] }),
  })
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/classes/7']}>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
        <Route path="/profile/:userId" element={<p>Profile page</p>} />
      </Routes>
    </MemoryRouter>,
  )

  const studentLink = await screen.findByRole('link', { name: 'alex_kim' })
  expect(studentLink.getAttribute('href')).toBe('/profile/2')
  await user.click(studentLink)
  expect(await screen.findByText('Profile page')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

// [GenAI Use] Prompt: "Write a test that a link to an assignment scrolls to its card and highlights it. Test case: opening #assignment-4 highlights Lab 2 but not Lab 1."
// [GenAI Use] LLM Response Start
test('a link to one assignment scrolls to its card and highlights it', async () => {
  // jsdom has no scrollIntoView, so fake it for this test and take it away after.
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  try {
    const otherAssignment = { ...assignment, id: 4, title: 'Lab 2' }
    mockApi({
      'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
      'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment, otherAssignment] }),
      'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
    })
    renderClassPage('?tab=assignments#assignment-4')

    const card = (await screen.findByRole('heading', { name: 'Lab 2' })).closest('article')
    expect(card.id).toBe('assignment-4')
    expect(card.classList.contains('assignment-card-highlight')).toBe(true)
    expect(scrollIntoView.mock.contexts).toEqual([card])

    const otherCard = screen.getByRole('heading', { name: 'Lab 1' }).closest('article')
    expect(otherCard.classList.contains('assignment-card-highlight')).toBe(false)
  } finally {
    delete Element.prototype.scrollIntoView
  }
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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

// [GenAI Use] Prompt: "Write tests for showing teacher feedback on graded assignments. Test cases like a graded submission showing its feedback and one with no feedback not showing a feedback section."
// [GenAI Use] LLM Response Start
test("a graded submission shows the teacher's feedback", async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/my-submissions': () =>
      json(200, {
        submissions: [
          {
            id: 9,
            assignment_id: 3,
            text: 'echo hi',
            score: '8.00',
            feedback: 'Nice work, but quote your variables.',
            graded_at: '2026-11-20T10:00:00.000Z',
          },
        ],
      }),
  })
  renderClassPage()

  await screen.findByText('Graded: 8 / 10')
  expect(screen.getByText('Teacher feedback')).toBeTruthy()
  expect(screen.getByText('Nice work, but quote your variables.')).toBeTruthy()
})

test('a graded submission without feedback shows no feedback section', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/my-submissions': () =>
      json(200, {
        submissions: [
          { id: 9, assignment_id: 3, text: 'echo hi', score: '8.00', feedback: null, graded_at: '2026-11-20T10:00:00.000Z' },
        ],
      }),
  })
  renderClassPage()

  await screen.findByText('Graded: 8 / 10')
  expect(screen.queryByText('Teacher feedback')).toBeNull()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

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
  expect(tabNames()).toEqual(['Students', 'Assignments', 'Announcements', 'Feedback', 'Study groups'])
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

//Gen AI prompt: Prompt: Write one Vitest + React Testing Library test for a React 19 component. Return only the test.
//Stack: vitest (jsdom), @testing-library/react, @testing-library/user-event v14, react-router v7
//(imports come from 'react-router'). Assume these are already imported:
//- `render`, `screen` from '@testing-library/react'
//- `userEvent` from '@testing-library/user-event'
//- `Link`, `MemoryRouter`, `Route`, `Routes` from 'react-router'
//- `ClassPage`, the component under test
//Helpers already in the test file (use them, don't redefine them):

//```js
// Builds a JSON Response like the server sends.
//function json(status, body) {
//  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
//}
//const course = { id: 7, name: 'CS 35L', teacher_id: 1, teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' }
// Stubs global fetch. `routes` maps "METHOD /url" to a function that returns a Response
// (or a Promise of one). Unknown routes answer 404. Returns the vi.fn mock.
//function mockApi(routes) { ... }
//```
//How ClassPage works:
//- It's mounted at `/classes/:classId` and reads `classId` with `useParams`. The tab comes from
//  `?tab=` (e.g. `?tab=assignments`).
//- On mount, and whenever `classId` changes, it fetches `GET /api/classes/:classId`, which answers
//  `{ class, my_role }` (my_role is 'teacher' or 'student').
//- While that request is pending it shows the text "Loading class...". Once it loads, it shows the
//  class name as a heading (e.g. "CS 35L") and the tabs.
//- The Assignments tab is a child component. In its own effect, right after it mounts, it fetches
//  `GET /api/classes/:classId/assignments`. With an empty list it shows "No assignments yet.".

//The bug to catch: when the user navigates from /classes/7 to /classes/8 inside the same router, the
//same ClassPage instance stays mounted. React runs child effects before parent effects, so on the
//first render with classId=8 the Assignments tab still sees the old "loaded" state and fetches
//  `/api/classes/8/assignments` BEFORE ClassPage's effect has reset anything or learned the user's role
//  in class 8. One fix people try is calling setStatus('loading') / setCourse(null) at the top of
//  ClassPage's effect. Your test must FAIL against that fix.

//Test requirements:
//1. Start at `/classes/7?tab=assignments`. Class 7 loads as a teacher with no assignments.
//2. Render a `<Link to="/classes/8?tab=assignments">Other class</Link>` inside the MemoryRouter but
//   outside <Routes>, so clicking it changes classId without remounting ClassPage.
//3. Make `GET /api/classes/8` never resolve (`new Promise(() => {})`), so the page stays in its
//   loading state for class 8.
//4. Wait for "No assignments yet.", then click "Other class".
//5. Assert that "Loading class..." appears, that the "CS 35L" heading is gone, and that NO fetch
//   was made to any URL starting with `/api/classes/8/` (check `fetchMock.mock.calls`).
//6. Use the Assignments tab, not a tab that delays its fetch with a timer: the bug only shows
//   when the child fetches immediately in its effect.


//Claude Opus 5.5 response starts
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

// GenAI response ends
// Reflection: The real API answers { assignments: [...] }, not []. With [], the Assignments tab crashed on assignments.length, so the test failed for the wrong reason. With the right shape, it fails on the reviewer's version only because /api/classes/8/assignments was requested too early. 
// Changed 'GET /api/classes/7/assignments': () => json(200, []) to  'GET /api/classes/7/assignments': () => json(200, { assignments: [] }), and likewise for class 8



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