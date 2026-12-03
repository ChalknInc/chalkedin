// @vitest-environment jsdom


//GenAI prompt: change client/src/test/DashboardLogout.test.jsx to go from the dashboard logout button to the navigation bar.
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../App.jsx'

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

// Opens the whole app at `path`, so the page shows with the nav bar above it.
function openAppAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

// The nav bar's Log out button, once the nav bar has loaded the user.
async function navBarLogoutButton() {
  const nav = await screen.findByRole('navigation', { name: 'Main' })
  return within(nav).findByRole('button', { name: 'Log out' })
}

const dashboards = [
  ['student', '/dashboard', { id: 2, username: 'alex_kim', role: 'student' }],
  ['teacher', '/teacher-dashboard', { id: 7, username: 'ms_rivera', role: 'teacher', teacher_active: true }],
]

test.each(dashboards)('logging out from the nav bar on the %s dashboard calls the API and goes to /login', async (_, path, user) => {
  const fetch = logInAs(user, 200)
  openAppAt(path)

  await userEvent.click(await navBarLogoutButton())

  expect(await screen.findByRole('heading', { name: 'Login Page' })).toBeTruthy()
  expect(fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
})

test.each(dashboards)('a failed logout from the nav bar stays on the %s dashboard with an error', async (_, path, user) => {
  logInAs(user, 500)
  openAppAt(path)

  await userEvent.click(await navBarLogoutButton())

  const nav = screen.getByRole('navigation', { name: 'Main' })
  expect((await within(nav).findByRole('alert')).textContent).toBe('Could not log out. Please try again.')
  expect(within(nav).getByRole('button', { name: 'Log out' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Login Page' })).toBeNull()
})

test('the dashboards no longer have their own Logout button', async () => {
  logInAs(dashboards[0][2], 200)
  openAppAt('/dashboard')

  await navBarLogoutButton()
  expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull()
  expect(screen.getAllByRole('button', { name: 'Log out' })).toHaveLength(1)
})


//GenAI response ends.
//Reflection: it works. The test now checks the nav bar's logout button instead of a dashboard-specific logout button.
