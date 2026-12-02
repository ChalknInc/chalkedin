// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import TeacherClassPage from '../pages/TeacherClassPage.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const cs35l = { id: 7, name: 'CS 35L', created_at: '2026-11-01T00:00:00Z' }

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Replaces fetch with a fake server that answers GET /api/classes/7 for the class's teacher.
function fakeServer() {
  const fetchMock = vi.fn(async (url) => {
    if (url === '/api/classes/7') return jsonResponse({ class: cs35l, my_role: 'teacher' })
    return jsonResponse({ error: 'Not found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Renders the class page for class 7 and waits for it to load.
async function openClassPage() {
  render(
    <MemoryRouter initialEntries={['/teacher/classes/7']}>
      <Routes>
        <Route path="/teacher/classes/:classId" element={<TeacherClassPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1, name: 'CS 35L' })
}

test('the class page has a Create assignment button that opens the pop-up', async () => {
  const user = userEvent.setup()
  fakeServer()
  await openClassPage()

  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Create assignment' }))

  expect(screen.getByRole('dialog', { name: 'Create an assignment' })).toBeTruthy()
  expect(screen.getByLabelText('Assignment name')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
})

test('submitting a name closes the pop-up without calling the server', async () => {
  const user = userEvent.setup()
  const fetchMock = fakeServer()
  await openClassPage()
  const callsBefore = fetchMock.mock.calls.length

  await user.click(screen.getByRole('button', { name: 'Create assignment' }))
  await user.type(screen.getByLabelText('Assignment name'), 'Homework 1')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetchMock.mock.calls.length).toBe(callsBefore)
})

test('an empty assignment name shows an error and keeps the pop-up open', async () => {
  const user = userEvent.setup()
  fakeServer()
  await openClassPage()

  await user.click(screen.getByRole('button', { name: 'Create assignment' }))
  await user.type(screen.getByLabelText('Assignment name'), '   ')
  await user.click(screen.getByRole('button', { name: 'Submit' }))

  expect(screen.getByRole('alert').textContent).toBe('Assignment name is required')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('Cancel and Escape both close the pop-up', async () => {
  const user = userEvent.setup()
  fakeServer()
  await openClassPage()

  await user.click(screen.getByRole('button', { name: 'Create assignment' }))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Create assignment' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
})
