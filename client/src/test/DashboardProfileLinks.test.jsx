// @vitest-environment jsdom
// [GenAI Use] Prompt: "Write a test that clicking My profile on the dashboard opens your own profile. Test case: Alex Kim clicks My profile and sees their profile page."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../App.jsx'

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

test('clicking "My profile" on the dashboard opens your profile', async () => {
  const user = userEvent.setup()
  logInAs(alex, { display_name: 'Alex Kim' })
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <App />
    </MemoryRouter>,
  )

  const nav = await screen.findByRole('navigation', { name: 'Main' })
  await user.click(await within(nav).findByRole('link', { name: 'My profile' }))

  expect(await screen.findByRole('heading', { name: 'Alex Kim' })).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
