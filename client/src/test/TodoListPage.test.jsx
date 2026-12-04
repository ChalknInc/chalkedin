// @vitest-environment jsdom
// [GenAI Use] Prompt: "Write tests for the to-do list page. It should only show assignments that are to do or missing, sorted by due date, with each title linking to the assignment. Test cases like an essay due Dec 5 showing before a lab due Dec 10, a missing lab getting a Missing tag, only submitted and graded work showing the all caught up message, and a teacher being told the page is for students."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import TodoListPage from '../pages/TodoListPage.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Builds a JSON Response like the server sends.
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const student = { id: 2, username: 'alex_kim', role: 'student' }

// Assignments from two classes, deliberately out of order so the page has to sort them.
// All still to do, like GET /api/classes/todo sends before anything is turned in.
const labReport = {
  id: 11,
  class_id: 1,
  class_name: 'Intro to Biology',
  title: 'Lab report',
  due_date: '2026-12-10T07:59:00.000Z',
  points_possible: 100,
  status: 'to_do',
}
const essay = {
  id: 20,
  class_id: 2,
  class_name: 'World History',
  title: 'Essay draft',
  due_date: '2026-12-05T07:59:00.000Z',
  points_possible: 100,
  status: 'to_do',
}
const finalProject = {
  id: 13,
  class_id: 1,
  class_name: 'Intro to Biology',
  title: 'Final project',
  due_date: null,
  points_possible: 100,
  status: 'to_do',
}
// Ones the student already turned in.
const quiz1 = { ...essay, id: 30, title: 'Quiz 1', status: 'submitted' }
const quiz2 = { ...essay, id: 31, title: 'Quiz 2', status: 'graded' }

// Fakes the API. `todo` is called each time the page asks for the to-do list,
// so a test can change what it answers between requests.
function mockApi({ me = student, todo = () => json(200, { assignments: [labReport, essay, finalProject] }) } = {}) {
  const fetchMock = vi.fn(async (url) => {
    if (url === '/api/auth/me') return me ? json(200, { user: me }) : json(401, { error: 'Not logged in' })
    if (url === '/api/classes/todo') return todo()
    return json(404, { error: 'Not found' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderTodoPage(props = {}) {
  render(
    <MemoryRouter>
      <TodoListPage {...props} />
    </MemoryRouter>,
  )
}

// The table rows below the header, in the order they are shown.
function bodyRows() {
  return screen.getAllByRole('row').slice(1)
}

test('the page is titled To-Do List', async () => {
  mockApi()
  renderTodoPage()
  expect(await screen.findByRole('heading', { name: 'To-Do List' })).toBeTruthy()
})

test('shows every assignment from every class, earliest due date first', async () => {
  mockApi()
  renderTodoPage()
  await screen.findByText('Lab report')

  const titles = bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)
  // No due date goes last.
  expect(titles).toEqual(['Essay draft', 'Lab report', 'Final project'])
})

test('each assignment shows its title, class name and due date', async () => {
  mockApi()
  renderTodoPage()
  await screen.findByText('Lab report')

  for (const header of ['Assignment', 'Class', 'Due']) {
    expect(screen.getByRole('columnheader', { name: header })).toBeTruthy()
  }
  const essayRow = screen.getByRole('row', { name: /Essay draft/ })
  expect(within(essayRow).getByText('World History')).toBeTruthy()
  const expectedDue = new Date(essay.due_date).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  expect(within(essayRow).getByText(expectedDue)).toBeTruthy()
  expect(within(screen.getByRole('row', { name: /Final project/ })).getByText('No due date')).toBeTruthy()
})

test("each assignment's title links to that assignment on its class page", async () => {
  mockApi()
  renderTodoPage()

  const link = await screen.findByRole('link', { name: 'Essay draft' })
  expect(link.getAttribute('href')).toBe('/classes/2?tab=assignments#assignment-20')
  expect(screen.getByRole('link', { name: 'Lab report' }).getAttribute('href')).toBe(
    '/classes/1?tab=assignments#assignment-11',
  )
})

test('says so when there is nothing to do', async () => {
  mockApi({ todo: () => json(200, { assignments: [] }) })
  renderTodoPage()
  expect(await screen.findByText("You're all caught up. Nothing to do!")).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

test('only lists assignments still to do or missing', async () => {
  const overdue = { ...labReport, status: 'missing' }
  mockApi({ todo: () => json(200, { assignments: [overdue, essay, quiz1, quiz2] }) })
  renderTodoPage()
  await screen.findByText('Essay draft')

  const titles = bodyRows().map((row) => within(row).getAllByRole('link')[0].textContent)
  expect(titles).toEqual(['Essay draft', 'Lab report'])
  expect(screen.queryByText('Quiz 1')).toBeNull()
  expect(screen.queryByText('Quiz 2')).toBeNull()
})

test('marks a missing assignment as Missing', async () => {
  const overdue = { ...labReport, status: 'missing' }
  mockApi({ todo: () => json(200, { assignments: [overdue, essay] }) })
  renderTodoPage()
  await screen.findByText('Essay draft')

  expect(within(screen.getByRole('row', { name: /Lab report/ })).getByText('Missing')).toBeTruthy()
  expect(within(screen.getByRole('row', { name: /Essay draft/ })).queryByText('Missing')).toBeNull()
})

test('says there is nothing to do when everything is turned in', async () => {
  mockApi({ todo: () => json(200, { assignments: [quiz1, quiz2] }) })
  renderTodoPage()
  expect(await screen.findByText("You're all caught up. Nothing to do!")).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

test('an assignment a teacher creates shows up without reloading the page', async () => {
  let assignments = [essay]
  mockApi({ todo: () => json(200, { assignments }) })
  renderTodoPage({ refreshMs: 50 })
  await screen.findByText('Essay draft')
  expect(screen.queryByText('Lab report')).toBeNull()

  // The teacher saves a new assignment in one of the student's classes.
  assignments = [essay, labReport]

  expect(await screen.findByText('Lab report')).toBeTruthy()
})

test('shows the server error if the list cannot be loaded', async () => {
  mockApi({ todo: () => json(500, { error: 'Could not get to-do list' }) })
  renderTodoPage()
  expect(await screen.findByText('Could not get to-do list')).toBeTruthy()
})

test('asks a logged-out visitor to log in', async () => {
  mockApi({ me: null })
  renderTodoPage()
  expect(await screen.findByText('You need to log in to see your to-do list.')).toBeTruthy()
})

test('a teacher is told the page is for students', async () => {
  const fetchMock = mockApi({ me: { id: 1, username: 'ms_rivera', role: 'teacher' } })
  renderTodoPage()
  expect(await screen.findByText('The to-do list is for student accounts.')).toBeTruthy()
  expect(fetchMock.mock.calls.some(([url]) => url === '/api/classes/todo')).toBe(false)
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
