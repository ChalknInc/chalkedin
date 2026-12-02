// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../App.jsx'
import StudentDashboard from '../pages/StudentDashboard.jsx'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Replaces fetch with a fake server where `user` is logged in, has no classes,
// and has the given profile.
function logInAs(user, profile = {}) {
  const responses = {
    '/api/auth/me': { user },
    '/api/auth/profile': { profile: { ...user, created_at: '2026-09-01T12:00:00.000Z', ...profile } },
    '/api/classes': { classes: [] },
    '/api/classes/enrolled': { classes: [] },
  }
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = responses[url]
    return new Response(JSON.stringify(body ?? { error: 'Not found' }), {
      status: body ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    })
  }))
}

const alex = { id: 2, username: 'alex_kim', role: 'student' }
const rivera = { id: 7, username: 'ms_rivera', role: 'teacher', teacher_active: true }

test('the teacher dashboard header links to your profile', async () => {
  logInAs(rivera)
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)

  const link = await screen.findByRole('link', { name: 'My profile' })
  expect(link.getAttribute('href')).toBe('/profile')
})

test('the student dashboard header links to your profile', async () => {
  logInAs(alex)
  render(<MemoryRouter><StudentDashboard /></MemoryRouter>)

  const link = await screen.findByRole('link', { name: 'My profile' })
  expect(link.getAttribute('href')).toBe('/profile')
})

test('clicking "My profile" on the dashboard opens your profile', async () => {
  const user = userEvent.setup()
  logInAs(alex, { display_name: 'Alex Kim' })
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <App />
    </MemoryRouter>,
  )

  await user.click(await screen.findByRole('link', { name: 'My profile' }))

  expect(await screen.findByRole('heading', { name: 'Alex Kim' })).toBeTruthy()
})
