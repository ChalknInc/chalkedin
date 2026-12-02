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
