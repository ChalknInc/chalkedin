// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'
import TeacherClassPage from '../pages/TeacherClassPage.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const activeTeacher = { id: 1, username: 'ms_rivera', role: 'teacher', teacher_active: true }
const cs35l = { id: 7, name: 'CS 35L', join_code: 'ABC123', created_at: '2026-11-01T00:00:00Z' }

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Replaces fetch with a fake server. classResponse answers GET /api/classes/:classId.
function fakeServer(classResponse) {
  const fetchMock = vi.fn(async (url) => {
    if (url === '/api/auth/me') return jsonResponse({ user: activeTeacher })
    if (url === '/api/classes') return jsonResponse({ classes: [cs35l] })
    if (url.startsWith('/api/classes/')) return classResponse(url)
    return jsonResponse({ error: 'Not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Renders the app's teacher routes, starting at the given address.
function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        <Route path="/teacher/classes/:classId" element={<TeacherClassPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('clicking a class on the dashboard opens that class page', async () => {
  const user = userEvent.setup()
  const fetchMock = fakeServer(() => jsonResponse({ class: cs35l, my_role: 'teacher' }))
  renderAt('/teacher-dashboard')

  await user.click(await screen.findByRole('link', { name: 'CS 35L' }))

  expect(await screen.findByRole('heading', { level: 1, name: 'CS 35L' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/classes/7')
})

test('the back link returns to the dashboard', async () => {
  const user = userEvent.setup()
  fakeServer(() => jsonResponse({ class: cs35l, my_role: 'teacher' }))
  renderAt('/teacher/classes/7')

  await screen.findByRole('heading', { level: 1, name: 'CS 35L' })
  await user.click(screen.getByRole('link', { name: /Back to dashboard/ }))

  expect(await screen.findByText('Teacher Dashboard')).toBeTruthy()
})

test('a class the teacher does not teach shows the server error', async () => {
  fakeServer(() => jsonResponse({ error: 'You are not the instructor of this class' }, 403))
  renderAt('/teacher/classes/99')

  expect(await screen.findByText('You are not the instructor of this class')).toBeTruthy()
})

test('a class that does not exist shows "Class not found"', async () => {
  fakeServer(() => jsonResponse({ error: 'Class not found' }, 404))
  renderAt('/teacher/classes/12345')

  expect(await screen.findByText('Class not found')).toBeTruthy()
})

test('a student enrolled in the class is not shown the teacher page', async () => {
  fakeServer(() => jsonResponse({ class: cs35l, my_role: 'student' }))
  renderAt('/teacher/classes/7')

  expect(await screen.findByText('Only the teacher of this class can see this page.')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'CS 35L' })).toBeNull()
})
