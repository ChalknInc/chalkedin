// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import AnnouncementsPage from '../pages/AnnouncementsPage.jsx'

// What the fake server sends back for each address. The server sends announcements
// newest first, and the page for class 1 should only ever show class 1's announcements.
const responses = {
  '/api/classes/1': {
    class: { id: 1, name: 'Intro to Biology', teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' },
    my_role: 'student',
  },
  '/api/classes/1/announcements': {
    announcements: [
      {
        id: 31, class_id: 1, author_id: 1, title: 'Field trip forms', body: 'Bring your signed form by Friday.',
        created_at: '2026-11-12T12:00:00.000Z', updated_at: null,
        author_username: 'ms_rivera', author_display_name: 'Ms. Rivera',
      },
      {
        id: 30, class_id: 1, author_id: 1, title: null, body: 'No class on Monday.',
        created_at: '2026-11-05T12:00:00.000Z', updated_at: null,
        author_username: 'ms_rivera', author_display_name: 'Ms. Rivera',
      },
    ],
  },
  // Mr. Chen never set a display name.
  '/api/classes/2': {
    class: { id: 2, name: 'World History', teacher_username: 'mr_chen', teacher_display_name: null },
    my_role: 'student',
  },
  '/api/classes/2/announcements': {
    announcements: [
      {
        id: 40, class_id: 2, author_id: 3, title: 'Essay topics', body: 'Pick one topic from the list.',
        created_at: '2026-11-10T12:00:00.000Z', updated_at: null,
        author_username: 'mr_chen', author_display_name: null,
      },
    ],
  },
  '/api/classes/3': {
    class: { id: 3, name: 'Art', teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' },
    my_role: 'student',
  },
  '/api/classes/3/announcements': { announcements: [] },
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Replaces fetch with a fake server that answers from `responses`, with
// `changes` swapped in for the addresses it lists.
function startFakeServer(changes = {}) {
  const answers = { ...responses, ...changes }
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = answers[url]
    return body ? jsonResponse(200, body) : jsonResponse(404, { error: 'Not found' })
  }))
}

// Replaces fetch with a fake server that refuses every request with this status and
// message, the way the real server refuses anyone who isn't in the class.
function startRefusingServer(status, error) {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(status, { error })))
}

beforeEach(() => {
  startFakeServer()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openAnnouncementsPage(classId) {
  render(
    <MemoryRouter initialEntries={[`/classes/${classId}/announcements`]}>
      <Routes>
        <Route path="/classes/:classId/announcements" element={<AnnouncementsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('the page is titled Announcements and names the class', async () => {
  openAnnouncementsPage(1)
  expect(await screen.findByRole('heading', { name: 'Announcements' })).toBeTruthy()
  expect(await screen.findByText('Class: Intro to Biology')).toBeTruthy()
})

test('shows each announcement in the class, newest first, and none from other classes', async () => {
  openAnnouncementsPage(1)
  await screen.findByText('Field trip forms')

  const announcements = screen.getAllByRole('article')
  expect(announcements).toHaveLength(2)

  const [newest, older] = announcements
  expect(within(newest).getByRole('heading', { name: 'Field trip forms' })).toBeTruthy()
  expect(within(newest).getByText('Posted by Ms. Rivera on Nov 12, 2026')).toBeTruthy()
  expect(within(newest).getByText('Bring your signed form by Friday.')).toBeTruthy()
  expect(within(older).getByText('No class on Monday.')).toBeTruthy()
})

test('an announcement without a title shows who posted it, when, and its message', async () => {
  openAnnouncementsPage(1)
  await screen.findByText('No class on Monday.')

  const untitled = screen.getAllByRole('article')[1]
  expect(within(untitled).queryByRole('heading')).toBeNull()
  expect(within(untitled).getByText('Posted by Ms. Rivera on Nov 5, 2026')).toBeTruthy()
})

test("shows the author's username when they have no display name", async () => {
  openAnnouncementsPage(2)
  expect(await screen.findByText('Posted by mr_chen on Nov 10, 2026')).toBeTruthy()
})

test('a class with no announcements says so', async () => {
  openAnnouncementsPage(3)
  expect(await screen.findByText('This class has no announcements yet.')).toBeTruthy()
})

test("the class's teacher sees its announcements too", async () => {
  startFakeServer({
    '/api/classes/1': { ...responses['/api/classes/1'], my_role: 'teacher' },
  })
  openAnnouncementsPage(1)

  expect(await screen.findByText('Field trip forms')).toBeTruthy()
  expect(screen.getAllByRole('article')).toHaveLength(2)
})

// The server decides who is in the class. The page shows its reason for refusing.
test.each([
  ['a student who is not enrolled in the class', 403, 'You are not enrolled in this class'],
  ['a teacher who does not teach the class', 403, 'You are not the instructor of this class'],
  ['someone who is not logged in', 401, 'Not logged in'],
  ['anyone opening a class that does not exist', 404, 'Class not found'],
])('%s sees the reason and no announcements', async (_, status, reason) => {
  startRefusingServer(status, reason)
  openAnnouncementsPage(1)

  expect(await screen.findByText(reason)).toBeTruthy()
  expect(screen.queryByRole('article')).toBeNull()
  expect(screen.queryByText(/Class:/)).toBeNull()
})

test('says so when the server cannot be reached', async () => {
  // fetch throws a TypeError when the server isn't running.
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  openAnnouncementsPage(1)

  expect(await screen.findByText('Could not reach the server')).toBeTruthy()
})

// The button does nothing until class pages exist.
test('has a Back to class button', async () => {
  openAnnouncementsPage(1)
  await screen.findByText('Class: Intro to Biology')

  expect(screen.getByRole('button', { name: 'Back to class' })).toBeTruthy()
})
