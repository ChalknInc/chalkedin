// @vitest-environment jsdom

//GenAI prompt: "Write a test file for the StudyGroupsTab component. The test should cover the following scenarios: 
// 1) The component correctly lists the study groups with their size, owner, and description. 
// 2) It marks full groups, the teacher's groups, and the ones the user is in. 
// 3) It displays a message when there are no study groups. 
// 4) It shows an error message when the server fails to load the groups."

// GenAI response
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import ClassPage from '../pages/ClassPage.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Builds a JSON Response like the server sends.
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const course = { id: 7, name: 'CS 35L', teacher_id: 1, teacher_username: 'ms_rivera', teacher_display_name: 'Ms. Rivera' }
const alex = { id: 2, username: 'alex_kim', role: 'student' }
const rivera = { id: 1, username: 'ms_rivera', role: 'teacher', teacher_active: true }

// A study group like GET /api/classes/7/study-groups returns. A student made it, and alex_kim isn't in it.
function group(fields) {
  return {
    id: 3,
    name: 'Midterm prep',
    description: null,
    max_members: null,
    created_at: '2026-12-01T10:00:00.000Z',
    teacher_made: false,
    owner_username: 'sam_lee',
    owner_display_name: 'Sam Lee',
    member_count: 1,
    is_member: false,
    is_full: false,
    ...fields,
  }
}

// Fakes fetch by method and URL. `routes` maps "GET /api/..." to a function that returns a Response.
function mockApi(routes) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const handler = routes[`${options.method ?? 'GET'} ${url}`]
    return handler ? handler(options) : json(404, { error: 'Not found' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Fakes the class, the logged-in user (`me`) and the study group list, plus any `routes`.
// `groups` is the list, or a function that returns it, so a test can change it between loads.
function mockStudyGroups({ me = alex, groups = [], routes = {} }) {
  return mockApi({
    'GET /api/auth/me': () => json(200, { user: me }),
    'GET /api/classes/7': () => json(200, { class: course, my_role: me.role }),
    'GET /api/classes/7/study-groups': () => json(200, { groups: typeof groups === 'function' ? groups() : groups }),
    ...routes,
  })
}

// Opens the Study groups tab of class 7.
function openStudyGroups() {
  render(
    <MemoryRouter initialEntries={['/classes/7?tab=study-groups']}>
      <Routes>
        <Route path="/classes/:classId" element={<ClassPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

// The card for one group, found by its name.
function card(name) {
  return screen.getByRole('article', { name })
}

test('lists the class’s study groups with their size, owner and description', async () => {
  mockStudyGroups({
    groups: [
      group({ id: 4, name: 'Lab buddies', description: 'We meet Tuesdays.', member_count: 3, max_members: 5 }),
      group({ id: 3, name: 'Midterm prep', member_count: 1 }),
    ],
  })
  openStudyGroups()

  const lab = await screen.findByRole('article', { name: 'Lab buddies' })
  expect(within(lab).getByText('We meet Tuesdays.')).toBeTruthy()
  expect(within(lab).getByText(/3 of 5 members/)).toBeTruthy()
  expect(within(card('Midterm prep')).getByText(/1 member · Made by Sam Lee/)).toBeTruthy()
})

test('marks full groups, the teacher’s groups and the ones you are in', async () => {
  mockStudyGroups({
    groups: [
      group({ id: 4, name: 'Lab buddies', member_count: 2, max_members: 2, is_full: true }),
      group({ id: 3, name: 'Project team A', teacher_made: true, owner_username: 'ms_rivera', owner_display_name: 'Ms. Rivera' }),
      group({ id: 5, name: 'Night owls', is_member: true }),
    ],
  })
  openStudyGroups()

  expect(within(await screen.findByRole('article', { name: 'Lab buddies' })).getByText(/\(full\)/)).toBeTruthy()
  expect(within(card('Project team A')).getByText('Teacher’s group')).toBeTruthy()
  expect(within(card('Night owls')).getByText('You’re in this group')).toBeTruthy()
  expect(within(card('Lab buddies')).queryByText('You’re in this group')).toBeNull()
})

test('says when the class has no study groups', async () => {
  mockStudyGroups({ groups: [] })
  openStudyGroups()

  expect(await screen.findByText('No study groups yet.')).toBeTruthy()
})

test('shows the server error when the groups cannot load', async () => {
  mockStudyGroups({ routes: { 'GET /api/classes/7/study-groups': () => json(500, { error: 'Could not get study groups' }) } })
  openStudyGroups()

  expect(await screen.findByText('Could not get study groups')).toBeTruthy()
})

//GenAI response ends
//Reflection: The generated test file for the StudyGroupsTab component is comprehensive 
//and covers the specified scenarios effectively. It includes tests for listing study groups,
//marking full groups, teacher's groups, and user's groups, handling empty states, 
//and displaying server errors. The use of mock API responses and the testing-library utilities 
//ensures that the component's behavior is accurately tested in isolation. Overall, the tests 
//are well-structured and provide good coverage for the component's functionality.