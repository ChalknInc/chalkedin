// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import StudentDashboard from '../pages/StudentDashboard.jsx'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Replaces fetch with a fake server where `user` is logged in with no classes,
// and logging out answers with `logoutStatus`.
function logInAs(user, logoutStatus) {
  const responses = {
    '/api/auth/me': { user },
    '/api/classes': { classes: [] },
    '/api/classes/enrolled': { classes: [] },
    '/api/auth/logout': {},
  }
  const fetch = vi.fn(async (url) => {
    const body = responses[url]
    const status = url === '/api/auth/logout' ? logoutStatus : body ? 200 : 404
    return new Response(JSON.stringify(body ?? { error: 'Not found' }), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function renderAt(Dashboard) {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const dashboards = [
  ['student', StudentDashboard, { id: 2, username: 'alex_kim', role: 'student' }],
  ['teacher', TeacherDashboard, { id: 7, username: 'ms_rivera', role: 'teacher', teacher_active: true }],
]

test.each(dashboards)('logging out of the %s dashboard calls the API and goes to /login', async (_, Dashboard, user) => {
  const fetch = logInAs(user, 200)
  renderAt(Dashboard)

  await userEvent.click(await screen.findByRole('button', { name: 'Logout' }))

  expect(await screen.findByText('Login page')).toBeTruthy()
  expect(fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
})

test.each(dashboards)('a failed logout stays on the %s dashboard with an error', async (_, Dashboard, user) => {
  logInAs(user, 500)
  renderAt(Dashboard)

  await userEvent.click(await screen.findByRole('button', { name: 'Logout' }))

  expect(await screen.findByText('Could not log out. Please try again.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Logout' })).toBeTruthy()
  expect(screen.queryByText('Login page')).toBeNull()
})
