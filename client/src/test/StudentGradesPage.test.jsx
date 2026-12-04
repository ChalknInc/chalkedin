// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import StudentGradesPage from '../pages/StudentGradesPage.jsx'

// What the fake server sends back for each address. Alex Kim is in two classes;
// the page for class 1 should only ever show class 1's assignments.
const responses = {
  '/api/auth/profile': {
    profile: { id: 2, username: 'alex_kim', role: 'student', display_name: 'Alex Kim' },
  },
  '/api/classes/1': {
    class: { id: 1, name: 'Intro to Biology', teacher_username: 'ms_rivera' },
    my_role: 'student',
  },
  '/api/classes/1/assignments': {
    assignments: [
      { id: 10, class_id: 1, title: 'Cell diagram', due_date: '2026-11-01T07:00:00.000Z', points_possible: 50 },
      { id: 11, class_id: 1, title: 'Lab report', due_date: '2026-11-08T07:00:00.000Z', points_possible: 100 },
      { id: 12, class_id: 1, title: 'Reading quiz', due_date: '2026-11-15T07:00:00.000Z', points_possible: 20 },
      { id: 13, class_id: 1, title: 'Final project', due_date: null, points_possible: 100 },
    ],
  },
  '/api/classes/1/my-submissions': {
    submissions: [
      { id: 100, assignment_id: 10, student_id: 2, score: 45, feedback: null },
      { id: 101, assignment_id: 11, student_id: 2, score: 80, feedback: 'Good work' },
      { id: 102, assignment_id: 12, student_id: 2, score: null, feedback: null },
    ],
  },
  '/api/classes/2': {
    class: { id: 2, name: 'World History', teacher_username: 'mr_chen' },
    my_role: 'student',
  },
  '/api/classes/2/assignments': {
    assignments: [
      { id: 20, class_id: 2, title: 'Essay draft', due_date: null, points_possible: 100 },
    ],
  },
  '/api/classes/2/my-submissions': {
    submissions: [{ id: 200, assignment_id: 20, student_id: 2, score: 95, feedback: null }],
  },
}

// Replaces fetch with a fake server that answers from `responses`, with
// `changes` swapped in for the addresses it lists.
function startFakeServer(changes = {}) {
  const answers = { ...responses, ...changes }
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = answers[url]
    return new Response(JSON.stringify(body ?? { error: 'Not found' }), {
      status: body ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    })
  }))
}

beforeEach(() => {
  startFakeServer()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Opens the grades page for a class. The class page is a stand-in so the
// test can tell when the back button has gone there.
function openGradesPage(classId) {
  render(
    <MemoryRouter initialEntries={[`/classes/${classId}/grades`]}>
      <Routes>
        <Route path="/classes/:classId/grades" element={<StudentGradesPage />} />
        <Route path="/classes/:classId" element={<h1>Class page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

// Finds the table row for an assignment.
function rowFor(title) {
  return screen.getByRole('row', { name: new RegExp(title) })
}

test('the page is titled My Grades', async () => {
  openGradesPage(1)
  expect(await screen.findByRole('heading', { name: 'My Grades' })).toBeTruthy()
})

test('shows every assignment in the class with its grade, and none from other classes', async () => {
  openGradesPage(1)
  await screen.findByText('Cell diagram')

  expect(within(rowFor('Cell diagram')).getByText('45 / 50 (90%)')).toBeTruthy()
  expect(within(rowFor('Lab report')).getByText('80 / 100 (80%)')).toBeTruthy()
  expect(within(rowFor('Reading quiz')).getByText('Not graded yet')).toBeTruthy()
  expect(within(rowFor('Final project')).getByText('Not submitted')).toBeTruthy()

  expect(screen.queryByText('Essay draft')).toBeNull()
})

// [GenAI Use] Prompt: "Write a test that the grades page shows the teacher's feedback. Test cases like Lab report showing Good work, a graded assignment with no feedback showing No feedback, and ungraded work showing nothing."
// [GenAI Use] LLM Response Start
test("shows the teacher's feedback next to the grade when there is some", async () => {
  openGradesPage(1)
  await screen.findByText('Cell diagram')

  expect(screen.getByRole('columnheader', { name: 'Feedback' })).toBeTruthy()
  expect(within(rowFor('Lab report')).getByText('Good work')).toBeTruthy()
  expect(within(rowFor('Cell diagram')).getByText('No feedback')).toBeTruthy()
  // Ungraded or missing work has no feedback to show yet.
  expect(within(rowFor('Reading quiz')).queryByText('No feedback')).toBeNull()
  expect(within(rowFor('Final project')).queryByText('No feedback')).toBeNull()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

test('shows the average of the graded assignments at the end', async () => {
  openGradesPage(1)
  // 90% and 80% are graded; ungraded and missing work is left out.
  expect(await screen.findByText('Average grade: 85%')).toBeTruthy()
})

test('shows which class and which student the grades are for', async () => {
  openGradesPage(1)
  expect(await screen.findByText('Class: Intro to Biology')).toBeTruthy()
  expect(screen.getByText('Student: Alex Kim')).toBeTruthy()
})

test('a teacher is told the page is for students and sees no grades', async () => {
  startFakeServer({
    '/api/auth/profile': {
      profile: { id: 1, username: 'ms_rivera', role: 'teacher', display_name: 'Ms. Rivera' },
    },
  })
  openGradesPage(1)

  expect(await screen.findByText('This page is for student accounts.')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(/Average grade/)).toBeNull()
})

// Expected to fail until class pages exist and the button goes to one.
test('the back to class button goes to the class page', async () => {
  const user = userEvent.setup()
  openGradesPage(1)
  await screen.findByText('Class: Intro to Biology')

  await user.click(screen.getByRole('button', { name: 'Back to class' }))

  expect(await screen.findByText('Class page')).toBeTruthy()
})
