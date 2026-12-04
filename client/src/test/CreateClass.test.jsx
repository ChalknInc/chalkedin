// @vitest-environment jsdom
// [GenAI Use] Prompt: "Write tests for creating a class from the teacher dashboard. Test cases like creating CS 35L and seeing it in the list, an empty name showing an error without calling the server, a duplicate name error keeping the pop-up open, and Cancel closing it without creating anything."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import TeacherDashboard from '../pages/TeacherDashboard.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const activeTeacher = { id: 1, username: 'ms_rivera', role: 'teacher', teacher_active: true }

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Replaces fetch with a fake server: an active teacher is logged in, has the given classes,
// and POST /api/classes answers with createResponse.
function fakeServer({ classes = [], createResponse }) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    if (url === '/api/auth/me') return jsonResponse({ user: activeTeacher })
    if (url === '/api/classes' && options.method === 'POST') return createResponse()
    if (url === '/api/classes') return jsonResponse({ classes })
    return jsonResponse({ error: 'Not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('an active teacher can create a class and see it in their list', async () => {
  const user = userEvent.setup()
  const fetchMock = fakeServer({
    createResponse: () => jsonResponse({ class: { id: 7, name: 'CS 35L', join_code: 'ABC123' } }, 201),
  })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)

  expect(await screen.findByText("You haven't created any classes yet.")).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'Create class' }))
  await user.type(screen.getByLabelText('Class name'), '  CS 35L  ')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  // The new class shows in the table and the pop-up closes.
  expect(await screen.findByText('CS 35L')).toBeTruthy()
  expect(screen.getByText('ABC123')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()

  // The name was trimmed before being sent to the server.
  const postCall = fetchMock.mock.calls.find(([url, options]) => url === '/api/classes' && options?.method === 'POST')
  expect(JSON.parse(postCall[1].body)).toEqual({ name: 'CS 35L' })
})

test('an empty class name shows an error and does not call the server', async () => {
  const user = userEvent.setup()
  const createResponse = vi.fn()
  fakeServer({ createResponse })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: 'Create class' }))
  await user.type(screen.getByLabelText('Class name'), '   ')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Class name is required')
  expect(createResponse).not.toHaveBeenCalled()
})

test('a server error (duplicate name) is shown and the pop-up stays open', async () => {
  const user = userEvent.setup()
  fakeServer({
    classes: [{ id: 3, name: 'Math 31A', join_code: 'XYZ789', created_at: '2026-11-01T00:00:00Z' }],
    createResponse: () => jsonResponse({ error: 'You already have a class with that name' }, 409),
  })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)

  expect(await screen.findByText('Math 31A')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'Create class' }))
  await user.type(screen.getByLabelText('Class name'), 'Math 31A')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  expect((await screen.findByRole('alert')).textContent).toBe('You already have a class with that name')
  expect(screen.getByRole('dialog')).toBeTruthy()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' }).disabled).toBe(false))
})

test('cancel closes the pop-up without creating a class', async () => {
  const user = userEvent.setup()
  const createResponse = vi.fn()
  fakeServer({ createResponse })
  render(<MemoryRouter><TeacherDashboard /></MemoryRouter>)

  await user.click(await screen.findByRole('button', { name: 'Create class' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(createResponse).not.toHaveBeenCalled()
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
