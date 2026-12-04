// @vitest-environment jsdom
// [GenAI Use] Prompt: "Write tests for the app routes. Test cases like /profile showing your own profile, /profile/7 showing Ms. Rivera's profile, /classes/7/assignments/3 opening the grading page, and /profile?setup=1 showing profile setup."
// [GenAI Use] LLM Response Start
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '../App.jsx'

// Alex Kim (a student) is logged in. Ms. Rivera teaches one of Alex's classes.
const alexProfile = {
  id: 2, username: 'alex_kim', role: 'student', display_name: 'Alex Kim',
  bio: null, pronouns: null, grade: null, school: null, created_at: '2026-09-01T12:00:00.000Z',
}
const riveraProfile = {
  id: 7, username: 'ms_rivera', role: 'teacher', display_name: 'Ms. Rivera',
  bio: null, pronouns: null, grade: null, school: 'Westwood High', created_at: '2026-08-15T12:00:00.000Z',
}

const responses = {
  '/api/auth/me': { user: { id: 2, username: 'alex_kim', role: 'student' } },
  '/api/auth/profile': { profile: alexProfile },
  '/api/auth/profile/7': { profile: riveraProfile },
  '/api/classes/7/assignments/3': {
    assignment: { id: 3, class_id: 7, title: 'Lab 1', due_date: null, points_possible: 10 },
  },
  '/api/classes/7/students': { students: [] },
  '/api/classes/7/assignments/3/submissions': { submissions: [] },
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = responses[url]
    return new Response(JSON.stringify(body ?? { error: 'Not found' }), {
      status: body ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    })
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openAppAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

test('/profile shows your own profile instead of going to the login page', async () => {
  openAppAt('/profile')

  expect(await screen.findByRole('heading', { name: 'Alex Kim' })).toBeTruthy()
})

test('/profile/:userId shows that user\'s profile', async () => {
  openAppAt('/profile/7')

  expect(await screen.findByRole('heading', { name: 'Ms. Rivera' })).toBeTruthy()
})

test('/classes/:classId/assignments/:assignmentId shows the grading page for that assignment', async () => {
  openAppAt('/classes/7/assignments/3')

  expect(await screen.findByRole('heading', { name: 'Lab 1', level: 1 })).toBeTruthy()
})

test('/profile?setup=1, where signup sends new users, shows profile setup', async () => {
  openAppAt('/profile?setup=1')

  expect(await screen.findByText('Welcome! Tell us a bit about yourself.')).toBeTruthy()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.

test('logged-in pages show the nav bar', async () => {
  openAppAt('/profile')

  const nav = await screen.findByRole('navigation', { name: 'Main' })
  expect(await within(nav).findByText('alex_kim')).toBeTruthy()
})

test('the login page has no nav bar', () => {
  openAppAt('/login')

  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
})

test('the forgot password page opens at /forgot-password, with no nav bar', () => {
  openAppAt('/forgot-password')

  expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
})
