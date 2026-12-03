// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
  mockApi({
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
    'GET /api/classes/7/assignments/3': () => json(200, { assignment }),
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
  mockApi({ 'GET /api/classes/7/assignments/3': () => json(200, { assignment }) })
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByRole('heading', { name: 'Lab 1', level: 1 })).toBeTruthy()
  expect(screen.getByText('10 points')).toBeTruthy()
  expect(screen.getByText(/^Due /)).toBeTruthy()
})

test('the back to class link goes to the class Assignments tab', async () => {
  mockApi({
    'GET /api/classes/7/assignments/3': () => json(200, { assignment }),
    'GET /api/classes/7': () => json(200, { class: course, my_role: 'teacher' }),
    'GET /api/classes/7/assignments': () => json(200, { assignments: [assignment] }),
  })
  const user = userEvent.setup()
  renderPages('/classes/7/assignments/3')

  const backLink = await screen.findByRole('link', { name: 'Back to class' })
  expect(backLink.getAttribute('href')).toBe('/classes/7?tab=assignments')
  await user.click(backLink)

  expect(await screen.findByRole('heading', { name: 'CS 35L' })).toBeTruthy()
})

test('the grading page shows the server error when the assignment cannot be loaded', async () => {
  mockApi({ 'GET /api/classes/7/assignments/3': () => json(404, { error: 'Assignment not found' }) })
  renderPages('/classes/7/assignments/3')

  expect(await screen.findByText('Assignment not found')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Back to class' }).getAttribute('href')).toBe('/classes/7?tab=assignments')
})
