// @vitest-environment jsdom

//GenAI prompt: "Write a test file for the StudyGroupsTab component. The test should cover the following scenarios: 
// 1) The component correctly lists the study groups with their size, owner, and description. 
// 2) It marks full groups, the teacher's groups, and the ones the user is in. 
// 3) It displays a message when there are no study groups. 
// 4) It shows an error message when the server fails to load the groups."

// GenAI response
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

// GET /api/classes/7/study-groups/3 answering with the group and `members` (a list, or a function that returns it).
function groupDetails(members) {
  return () => json(200, { group: { ...group({}), members: typeof members === 'function' ? members() : members } })
}

const sam = { id: 5, username: 'sam_lee', display_name: 'Sam Lee', joined_at: '2026-12-01T10:00:00.000Z' }
const alexMember = { id: 2, username: 'alex_kim', display_name: null, joined_at: '2026-12-02T10:00:00.000Z' }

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

//GenAI prompt: "Write tests for the StudyGroupsTab component that cover creating a new study group,
//checking the form validation, handling server errors, and displaying teacher-specific messages."

// GenAI response:
test('a student makes a study group and it shows in the list', async () => {
  let groups = []
  const fetchMock = mockStudyGroups({
    groups: () => groups,
    routes: {
      'POST /api/classes/7/study-groups': () => {
        groups = [group({ id: 9, name: 'Lab buddies', owner_username: 'alex_kim', owner_display_name: null, is_member: true, max_members: 4 })]
        return json(201, { id: 9 })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(await screen.findByRole('button', { name: 'New study group' }))
  await user.type(screen.getByLabelText('Name'), '  Lab buddies ')
  await user.type(screen.getByLabelText('Max members (optional)'), '4')
  await user.click(screen.getByRole('button', { name: 'Create' }))

  expect(within(await screen.findByRole('article', { name: 'Lab buddies' })).getByText('You’re in this group')).toBeTruthy()
  expect(screen.queryByLabelText('Name')).toBeNull()
  const postCall = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
  expect(JSON.parse(postCall[1].body)).toEqual({ name: 'Lab buddies', description: '', max_members: 4 })
})

test('the form checks the name and size limit before sending', async () => {
  const fetchMock = mockStudyGroups({})
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(await screen.findByRole('button', { name: 'New study group' }))
  await user.click(screen.getByRole('button', { name: 'Create' }))
  expect(screen.getByRole('alert').textContent).toBe('Name is required.')

  await user.type(screen.getByLabelText('Name'), 'Lab buddies')
  await user.type(screen.getByLabelText('Max members (optional)'), '1')
  await user.click(screen.getByRole('button', { name: 'Create' }))
  expect(screen.getByRole('alert').textContent).toBe('Max members must be a whole number from 2 to 50, or blank for no limit.')
  expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
})

test('a refused group shows the server error and keeps the form open', async () => {
  mockStudyGroups({
    routes: {
      'POST /api/classes/7/study-groups': () => json(409, { error: 'This class already has a study group with that name' }),
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(await screen.findByRole('button', { name: 'New study group' }))
  await user.type(screen.getByLabelText('Name'), 'Midterm prep')
  await user.click(screen.getByRole('button', { name: 'Create' }))

  expect((await screen.findByRole('alert')).textContent).toBe('This class already has a study group with that name')
  expect(screen.getByLabelText('Name').value).toBe('Midterm prep')
})

test('a teacher is told students can’t join or leave the groups they make', async () => {
  mockStudyGroups({ me: rivera })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(await screen.findByRole('button', { name: 'New study group' }))
  expect(screen.getByText('Students can’t join or leave a group you make. You add them yourself.')).toBeTruthy()
})
//genAI response ends
// Reflection: The additional tests for the StudyGroupsTab component effectively cover the 
// creation of new study groups, form validation, handling server errors, and displaying 
// teacher-specific messages. The tests simulate user interactions and verify that the component
// behaves as expected in various scenarios. Overall, these tests provide comprehensive coverage 
// of the component's functionality and ensure that it handles both successful and error cases 
// appropriately.


//GenAI prompt: "Write tests for the StudyGroupsTab component that cover joining and leaving a study group,
//including the case where leaving the last member deletes the group, and handling server errors for these actions."

// GenAI response:
test('a student joins a group and the list shows they’re in it', async () => {
  let joined = false
  mockStudyGroups({
    groups: () => [group({ is_member: joined, member_count: joined ? 2 : 1 })],
    routes: {
      'POST /api/classes/7/study-groups/3/join': () => {
        joined = true
        return json(200, { joined: true })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Join' }))

  expect((await screen.findByRole('status')).textContent).toBe('You joined Midterm prep.')
  expect(await within(card('Midterm prep')).findByText('You’re in this group')).toBeTruthy()
  expect(within(card('Midterm prep')).getByRole('button', { name: 'Leave' })).toBeTruthy()
})

test('leaving the last spot in a group says the group was deleted', async () => {
  let left = false
  mockStudyGroups({
    groups: () => (left ? [] : [group({ is_member: true, owner_username: 'alex_kim' })]),
    routes: {
      'POST /api/classes/7/study-groups/3/leave': () => {
        left = true
        return json(200, { left: true, group_deleted: true })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Leave' }))

  expect((await screen.findByRole('status')).textContent).toBe(
    'You left Midterm prep. It was deleted because no one was left in it.',
  )
  expect(await screen.findByText('No study groups yet.')).toBeTruthy()
})

test('a full group can’t be joined, and the teacher’s groups have no Join or Leave', async () => {
  mockStudyGroups({
    groups: [
      group({ id: 4, name: 'Lab buddies', member_count: 2, max_members: 2, is_full: true }),
      group({ id: 3, name: 'Project team A', teacher_made: true, is_member: true }),
    ],
  })
  openStudyGroups()

  const full = await screen.findByRole('article', { name: 'Lab buddies' })
  expect(within(full).getByRole('button', { name: 'Full' }).disabled).toBe(true)
  const teachers = card('Project team A')
  expect(within(teachers).getByText('Your teacher adds students to this group.')).toBeTruthy()
  expect(within(teachers).queryByRole('button', { name: 'Leave' })).toBeNull()
})

test('a refused join shows the server error', async () => {
  mockStudyGroups({
    groups: [group({})],
    routes: { 'POST /api/classes/7/study-groups/3/join': () => json(409, { error: 'This study group is full' }) },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Join' }))

  expect((await screen.findByRole('alert')).textContent).toBe('This study group is full')
})

test('teachers don’t get Join or Leave buttons', async () => {
  mockStudyGroups({ me: rivera, groups: [group({})] })
  openStudyGroups()

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  expect(within(midterm).queryByRole('button', { name: 'Join' })).toBeNull()
  expect(within(midterm).queryByRole('button', { name: 'Leave' })).toBeNull()
})

//genAI response ends
// Reflection: The tests for joining and leaving study groups are well-structured and cover 
// various scenarios; they provide comprehensive coverage of the join and leave
// functionality in the StudyGroupsTab component.

//GenAI prompt: "Write tests for the StudyGroupsTab component that cover showing 
// and hiding a study group’s members."
// genAI response:
test('Show members lists a group’s members, and Hide members closes the list', async () => {
  mockStudyGroups({
    groups: [group({ member_count: 2 })],
    routes: {
      'GET /api/classes/7/study-groups/3': () =>
        json(200, {
          group: {
            ...group({ member_count: 2 }),
            members: [
              { id: 5, username: 'sam_lee', display_name: 'Sam Lee', joined_at: '2026-12-01T10:00:00.000Z' },
              { id: 2, username: 'alex_kim', display_name: null, joined_at: '2026-12-02T10:00:00.000Z' },
            ],
          },
        }),
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))

  const members = await screen.findByRole('region', { name: 'Members' })
  expect(within(members).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Sam Lee (sam_lee)', 'alex_kim'])

  await user.click(screen.getByRole('button', { name: 'Hide members' }))
  expect(screen.queryByRole('region', { name: 'Members' })).toBeNull()
})

test('shows the server error when the members cannot load', async () => {
  mockStudyGroups({
    groups: [group({})],
    routes: { 'GET /api/classes/7/study-groups/3': () => json(500, { error: 'Could not get study group' }) },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))

  expect(await screen.findByText('Could not get study group')).toBeTruthy()
})

//genAI response ends
// Reflection: The tests for showing and hiding a study group's members are well-implemented.


//genAI prompt: "Write tests for the StudyGroupsTab component that cover adding a member to a study group by username,
// including the case where the username is not in the class, and ensuring that students cannot add members to a group."
// genAI response:
test('a teacher adds a student to a group by username and the members reload', async () => {
  let members = [sam]
  const fetchMock = mockStudyGroups({
    me: rivera,
    groups: () => [group({ member_count: members.length })],
    routes: {
      'GET /api/classes/7/study-groups/3': groupDetails(() => members),
      'POST /api/classes/7/study-groups/3/members': () => {
        members = [sam, alexMember]
        return json(201, { added: true })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await user.type(await screen.findByLabelText('Add a student by username'), ' alex_kim ')
  await user.click(screen.getByRole('button', { name: 'Add to group' }))

  const list = screen.getByRole('region', { name: 'Members' })
  expect(await within(list).findByText('alex_kim')).toBeTruthy()
  expect(screen.getByLabelText('Add a student by username').value).toBe('')
  const addCall = fetchMock.mock.calls.find(([url, options]) => options?.method === 'POST' && url.endsWith('/members'))
  expect(JSON.parse(addCall[1].body)).toEqual({ username: 'alex_kim' })
})

test('adding a username that isn’t in the class shows the server error', async () => {
  mockStudyGroups({
    me: rivera,
    groups: [group({})],
    routes: {
      'GET /api/classes/7/study-groups/3': groupDetails([sam]),
      'POST /api/classes/7/study-groups/3/members': () =>
        json(404, { error: 'No student with that username is in this class' }),
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await user.type(await screen.findByLabelText('Add a student by username'), 'nobody')
  await user.click(screen.getByRole('button', { name: 'Add to group' }))

  expect((await screen.findByRole('alert')).textContent).toBe('No student with that username is in this class')
})

test('students can’t add members to a group', async () => {
  mockStudyGroups({ groups: [group({})], routes: { 'GET /api/classes/7/study-groups/3': groupDetails([sam]) } })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))

  await screen.findByText('Sam Lee (sam_lee)')
  expect(screen.queryByLabelText('Add a student by username')).toBeNull()
})

//genAI response ends
// Reflection: The tests for adding a member to a study group by username are well-structured and cover 
// various scenarios. The tests provide comprehensive coverage of the member addition functionality 
// in the StudyGroupsTab component.


//genAI prompt: "Write tests for the StudyGroupsTab component that cover removing a member from 
// a study group, including the case where removing the last member deletes the group, and ensuring 
// that students cannot remove members from a group."
// genAI response:
test('a teacher removes a student from a group and the members reload', async () => {
  let members = [sam, alexMember]
  const fetchMock = mockStudyGroups({
    me: rivera,
    groups: () => [group({ member_count: members.length })],
    routes: {
      'GET /api/classes/7/study-groups/3': groupDetails(() => members),
      'DELETE /api/classes/7/study-groups/3/members/2': () => {
        members = [sam]
        return json(200, { removed: true, group_deleted: false })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await user.click(await screen.findByRole('button', { name: 'Remove alex_kim' }))

  const list = screen.getByRole('region', { name: 'Members' })
  await waitFor(() => expect(within(list).queryByText('alex_kim')).toBeNull())
  expect(within(list).getByText('Sam Lee (sam_lee)')).toBeTruthy()
  expect(fetchMock.mock.calls.some(([url, options]) => options?.method === 'DELETE' && url.endsWith('/members/2'))).toBe(true)
})

test('a failed remove shows the server error', async () => {
  mockStudyGroups({
    me: rivera,
    groups: [group({})],
    routes: {
      'GET /api/classes/7/study-groups/3': groupDetails([sam]),
      'DELETE /api/classes/7/study-groups/3/members/5': () =>
        json(500, { error: 'Could not remove student from study group' }),
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await user.click(await screen.findByRole('button', { name: 'Remove sam_lee' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Could not remove student from study group')
})

test('students don’t get Remove buttons', async () => {
  mockStudyGroups({ groups: [group({})], routes: { 'GET /api/classes/7/study-groups/3': groupDetails([sam]) } })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))

  await screen.findByText('Sam Lee (sam_lee)')
  expect(screen.queryByRole('button', { name: 'Remove sam_lee' })).toBeNull()
})

//genAI response ends
// Reflection: The tests for removing a member from a study group are well-structured and cover 
// various scenarios.


//genAI prompt: "Write tests for the StudyGroupsTab component that cover deleting a study group,
// including confirming the deletion, canceling it, and handling server errors."
// genAI response:
test('a group’s owner deletes it after confirming', async () => {
  let deleted = false
  const fetchMock = mockStudyGroups({
    groups: () => (deleted ? [] : [group({ owner_username: 'alex_kim', is_member: true })]),
    routes: {
      'DELETE /api/classes/7/study-groups/3': () => {
        deleted = true
        return json(200, { deleted: true })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  await user.click(await within(midterm).findByRole('button', { name: 'Delete group' }))
  expect(within(midterm).getByText('Delete this group?')).toBeTruthy()
  expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)

  await user.click(within(midterm).getByRole('button', { name: 'Yes, delete' }))

  expect((await screen.findByRole('status')).textContent).toBe('Deleted Midterm prep.')
  expect(await screen.findByText('No study groups yet.')).toBeTruthy()
})

test('No cancels deleting a group', async () => {
  mockStudyGroups({ groups: [group({ owner_username: 'alex_kim' })] })
  const user = userEvent.setup()
  openStudyGroups()

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  await user.click(await within(midterm).findByRole('button', { name: 'Delete group' }))
  await user.click(within(midterm).getByRole('button', { name: 'No' }))

  expect(within(midterm).queryByText('Delete this group?')).toBeNull()
  expect(within(midterm).getByRole('button', { name: 'Delete group' })).toBeTruthy()
})

test('only the owner and the teacher can delete a group', async () => {
  mockStudyGroups({ groups: [group({ owner_username: 'sam_lee' })] })
  openStudyGroups()

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  expect(within(midterm).queryByRole('button', { name: 'Delete group' })).toBeNull()
  cleanup()

  mockStudyGroups({ me: rivera, groups: [group({ owner_username: 'sam_lee' })] })
  openStudyGroups()

  expect(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Delete group' })).toBeTruthy()
})

test('a failed delete shows the server error', async () => {
  mockStudyGroups({
    me: rivera,
    groups: [group({})],
    routes: { 'DELETE /api/classes/7/study-groups/3': () => json(500, { error: 'Could not delete study group' }) },
  })
  const user = userEvent.setup()
  openStudyGroups()

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  await user.click(within(midterm).getByRole('button', { name: 'Delete group' }))
  await user.click(within(midterm).getByRole('button', { name: 'Yes, delete' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Could not delete study group')
})

//genAI response ends
// Reflection: The tests for deleting a study group are well-structured and cover various scenarios.


//genAI prompt: "Write tests for the StudyGroupsTab component that cover the case where a study group is 
// deleted by someone else, and the user tries to join it, as well as the case where a group that was 
// closed comes back after a reload."
// genAI response:
test('if a group was deleted by someone else, a failed join reloads the list', async () => {
  let gone = false
  mockStudyGroups({
    groups: () => (gone ? [] : [group({})]),
    routes: {
      'POST /api/classes/7/study-groups/3/join': () => {
        gone = true
        return json(404, { error: 'Study group not found' })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Join' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Study group not found')
  expect(await screen.findByText('No study groups yet.')).toBeTruthy()
})

test('removing the last student from a student-made group closes it, since the group is deleted', async () => {
  let removed = false
  mockStudyGroups({
    me: rivera,
    groups: () => (removed ? [] : [group({})]),
    routes: {
      'GET /api/classes/7/study-groups/3': () =>
        removed ? json(404, { error: 'Study group not found' }) : groupDetails([sam])(),
      'DELETE /api/classes/7/study-groups/3/members/5': () => {
        removed = true
        return json(200, { removed: true, group_deleted: true })
      },
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await user.click(await screen.findByRole('button', { name: 'Remove sam_lee' }))

  expect(await screen.findByText('No study groups yet.')).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Members' })).toBeNull()
  expect(screen.queryByText('Study group not found')).toBeNull()
})

test('a group that comes back after being closed by a reload starts closed', async () => {
  let loads = 0
  mockStudyGroups({
    me: rivera,
    groups: () => {
      loads += 1
      return loads === 2 ? [] : [group({})]
    },
    routes: {
      'GET /api/classes/7/study-groups/3': groupDetails([sam]),
      'POST /api/classes/7/study-groups': () => json(201, { id: 9 }),
    },
  })
  const user = userEvent.setup()
  openStudyGroups()

  await user.click(within(await screen.findByRole('article', { name: 'Midterm prep' })).getByRole('button', { name: 'Show members' }))
  await screen.findByRole('region', { name: 'Members' })

  await user.click(screen.getByRole('button', { name: 'New study group' }))
  await user.type(screen.getByLabelText('Name'), 'Lab buddies')
  await user.click(screen.getByRole('button', { name: 'Create' }))
  await screen.findByText('No study groups yet.')

  await user.click(screen.getByRole('button', { name: 'New study group' }))
  await user.type(screen.getByLabelText('Name'), 'Night owls')
  await user.click(screen.getByRole('button', { name: 'Create' }))

  const midterm = await screen.findByRole('article', { name: 'Midterm prep' })
  expect(within(midterm).getByRole('button', { name: 'Show members' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Members' })).toBeNull()
})

//genAI response ends
// Reflection: The tests are well-structured and cover various scenarios.