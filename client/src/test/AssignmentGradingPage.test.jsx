// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import ClassPage from '../pages/ClassPage.jsx'
import AssignmentGradingPage from '../pages/AssignmentGradingPage.jsx'

afterEach(() => {
  // Remove the rendered page and the fake fetch so tests don't affect each other.
  cleanup()
  vi.unstubAllGlobals()
})

// Builds a JSON Response like the server sends.
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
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

const course = { id: 7, name: 'CS 35L', teacher_id: 1, teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' }

const assignment = {
  id: 3,
  class_id: 7,
  title: 'Lab 1',
  description: 'Write a shell script.',
  due_date: '2099-12-15T23:59:59.000Z',
  points_possible: 10,
}

// The class roster, sorted by username like the server sends it.
const roster = [
  { id: 2, username: 'alex_kim', display_name: 'Alex Kim', enrolled_at: '2026-11-20T10:00:00.000Z' },
  { id: 4, username: 'bea_lopez', display_name: null, enrolled_at: '2026-11-20T10:00:00.000Z' },
  { id: 5, username: 'cy_park', display_name: 'Cy Park', enrolled_at: '2026-11-20T10:00:00.000Z' },
]

// Alex's work is graded, Bea's is waiting for a grade, and Cy turned nothing in.
const submissions = [
  {
    id: 11, assignment_id: 3, student_id: 2, username: 'alex_kim', display_name: 'Alex Kim',
    text: 'My answer', submitted_at: '2026-12-01T18:30:00.000Z', score: 9, feedback: null, graded_at: '2026-12-02T09:00:00.000Z',
  },
  {
    id: 12, assignment_id: 3, student_id: 4, username: 'bea_lopez', display_name: null,
    text: 'Bea answer', submitted_at: '2026-12-02T08:00:00.000Z', score: null, feedback: null, graded_at: null,
  },
]

// The fake API for the grading page of assignment 3. Pass fields to change the assignment,
// or `routes` to add or replace responses.
function gradingApi({ assignmentFields = {}, students = roster, studentSubmissions = submissions, routes = {} } = {}) {
  return mockApi({
    'GET /api/classes/7/assignments/3': () => json(200, { assignment: { ...assignment, ...assignmentFields } }),
    'GET /api/classes/7/students': () => json(200, { students }),
    'GET /api/classes/7/assignments/3/submissions': () => json(200, { submissions: studentSubmissions }),
    ...routes,
  })
}

// Returns the table row for a student on the grading page.
async function findStudentRow(username) {
  return screen.findByRole('row', { name: new RegExp(username) })
}

// Renders the class page and the grading page, starting at `path`.
function renderPages(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
        <Route path="/classes/:classId/assignments/:assignmentId" element={<AssignmentGradingPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

test("a teacher clicks an assignment's title to open its grading page", async () => {
  gradingApi({
    routes: {
      'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
      'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    },
  })
  const user = userEvent.setup()
  renderPages('/classes/7?tab=assignments')

  const titleLink = await screen.findByRole('link', { name: 'Lab 1' })
  expect(titleLink.getAttribute('href')).toBe('/classes/7/assignments/3')
  await user.click(titleLink)

  expect(await screen.findByRole('heading', { name: 'Lab 1', level: 1 })).toBeTruthy()
})

test('a student sees assignment titles as plain text, not grading links', async () => {
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'student' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/my-submissions': () => json(200, { submissions: [] }),
  })
  renderPages('/classes/7?tab=assignments')

  expect(await screen.findByRole('heading', { name: 'Lab 1' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Lab 1' })).toBeNull()
})

test('the grading page shows the assignment title, points and due date', async () => {
  gradingApi()
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByRole('heading', { name: 'Lab 1', level: 1 })).toBeTruthy()
  expect(screen.getByText('10 points')).toBeTruthy()
  expect(screen.getByText(/^Due /)).toBeTruthy()
})

test('the back to class link goes to the class Assignments tab', async () => {
  gradingApi({
    routes: {
      'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
      'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    },
  })
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  const backLink = await screen.findByRole('link', { name: 'Back to class' })
  expect(backLink.getAttribute('href')).toBe('/classes/7?tab=assignments')
  await user.click(backLink)

  expect(await screen.findByRole('heading', { name: 'CS 35L' })).toBeTruthy()
})

test('the grading page shows the server error when the assignment cannot be loaded', async () => {
  gradingApi({ routes: { 'GET /api/classes/7/assignments/3': () => json(404, { error: 'Assignment not found' }) } })
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByText('Assignment not found')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Back to class' }).getAttribute('href')).toBe('/classes/7?tab=assignments')
})

test('lists every student in the class with the status of their work', async () => {
  gradingApi()
  renderPages('/classes/7/assignments/3')

  expect(within(await findStudentRow('alex_kim')).getByText('Graded (9 / 10)')).toBeTruthy()
  expect(within(await findStudentRow('bea_lopez')).getByText('Submitted')).toBeTruthy()
  expect(within(await findStudentRow('cy_park')).getByText('Not submitted')).toBeTruthy()
})

test('a student who turned nothing in is Missing once the due date has passed', async () => {
  gradingApi({ assignmentFields: { due_date: '2000-01-01T00:00:00.000Z' } })
  renderPages('/classes/7/assignments/3')

  expect(within(await findStudentRow('cy_park')).getByText('Missing')).toBeTruthy()
  // Work that was turned in keeps its status after the due date.
  expect(within(await findStudentRow('bea_lopez')).getByText('Submitted')).toBeTruthy()
})

test('a student who turned nothing in is Not submitted when the assignment has no due date', async () => {
  gradingApi({ assignmentFields: { due_date: null } })
  renderPages('/classes/7/assignments/3')

  expect(within(await findStudentRow('cy_park')).getByText('Not submitted')).toBeTruthy()
})

test('shows when each student submitted, and "-" for students who did not', async () => {
  gradingApi()
  renderPages('/classes/7/assignments/3')

  const submittedAt = new Date('2026-12-02T08:00:00.000Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  expect(within(await findStudentRow('bea_lopez')).getByText(submittedAt)).toBeTruthy()
  expect(within(await findStudentRow('cy_park')).getByText('-')).toBeTruthy()
})

test("each student's username links to their profile", async () => {
  gradingApi()
  renderPages('/classes/7/assignments/3')

  const studentLink = within(await findStudentRow('bea_lopez')).getByRole('link', { name: 'bea_lopez' })
  expect(studentLink.getAttribute('href')).toBe('/profile/4')
})

test('says so when no students are in the class', async () => {
  gradingApi({ students: [] })
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByText('No students in this class yet.')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

test('only students who turned something in have a View button', async () => {
  gradingApi()
  renderPages('/classes/7/assignments/3')

  expect(within(await findStudentRow('bea_lopez')).getByRole('button', { name: 'View' })).toBeTruthy()
  expect(within(await findStudentRow('cy_park')).queryByRole('button', { name: 'View' })).toBeNull()
})

test("clicking View shows the student's submission", async () => {
  gradingApi()
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  await user.click(within(await findStudentRow('bea_lopez')).getByRole('button', { name: 'View' }))

  const panel = screen.getByRole('region', { name: 'Submission from bea_lopez' })
  expect(within(panel).getByText('Bea answer')).toBeTruthy()
  const submittedAt = new Date('2026-12-02T08:00:00.000Z').toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  expect(within(panel).getByText(`Submitted ${submittedAt}`)).toBeTruthy()
  expect(within(panel).getByText('Not graded yet')).toBeTruthy()
})

test('a graded submission shows its score and feedback', async () => {
  gradingApi({ studentSubmissions: [{ ...submissions[0], feedback: 'Nice work' }, submissions[1]] })
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  await user.click(within(await findStudentRow('alex_kim')).getByRole('button', { name: 'View' }))

  const panel = screen.getByRole('region', { name: 'Submission from alex_kim' })
  expect(within(panel).getByText('My answer')).toBeTruthy()
  expect(within(panel).getByText('Score: 9 / 10')).toBeTruthy()
  expect(within(panel).getByText('Feedback: Nice work')).toBeTruthy()
})

test('clicking View on another student switches to their submission', async () => {
  gradingApi()
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  await user.click(within(await findStudentRow('alex_kim')).getByRole('button', { name: 'View' }))
  await user.click(within(await findStudentRow('bea_lopez')).getByRole('button', { name: 'View' }))

  expect(screen.getByRole('region', { name: 'Submission from bea_lopez' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Submission from alex_kim' })).toBeNull()
  expect(screen.queryByText('My answer')).toBeNull()
})

test('Close hides the submission', async () => {
  gradingApi()
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  await user.click(within(await findStudentRow('bea_lopez')).getByRole('button', { name: 'View' }))
  await user.click(screen.getByRole('button', { name: 'Close' }))

  expect(screen.queryByRole('region', { name: 'Submission from bea_lopez' })).toBeNull()
  expect(screen.queryByText('Bea answer')).toBeNull()
})

test('shows the server error when the submissions cannot be loaded', async () => {
  gradingApi({
    routes: { 'GET /api/classes/7/assignments/3/submissions': () => json(500, { error: 'Could not get submissions' }) },
  })
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByText('Could not get submissions')).toBeTruthy()
})
