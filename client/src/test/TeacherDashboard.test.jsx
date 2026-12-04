// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Replaces fetch with a fake server where the given user is logged in.
function logInAs(user) {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = url === '/api/auth/me' ? { user } : { classes: [] }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
}

// [GenAI Use] Prompt: "Write tests based on my previous testing guidelines for this component, including the boundary between a teacher and a student account and edge cases like no logged-in user. Here is the component name: TeacherDashboard."
// [GenAI Use] LLM Response Start
test('a logged-in teacher sees the teacher dashboard', async () => {
  logInAs({ id: 1, username: 'ms_rivera', role: 'teacher' })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)
  expect(await screen.findByText('Teacher Dashboard')).toBeTruthy()
})

test('a student is told the page is for teachers', async () => {
  logInAs({ id: 2, username: 'alex_kim', role: 'student' })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)
  expect(await screen.findByText('This page is for teacher accounts.')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: The first draft was too rigid: it matched exact markup and class names, so a small styling change would break it (brittle, overspecified tests). I asked it to check what the user sees instead, by role and text.

// [GenAI Use] Prompt: "Class names on the teacher dashboard are links now, so update these tests to render inside a MemoryRouter."
// [GenAI Use] LLM Response: The MemoryRouter import and the MemoryRouter wrappers in the two tests above.
// [GenAI Use] Reflection: Tests are comprehensive.
