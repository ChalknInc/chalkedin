//genAI prompt: Write tests for the studyGroupsApi.js functions. Use vitest and the fake fetch pattern from the other api test files. 
//Test that each function sends the right method, address, and body (if any), and that it returns the server’s data. 
//Also test that a refused request throws the server’s error.

//genAI response:
import { afterEach, expect, test, vi } from 'vitest'
import {
  addStudyGroupMember,
  createStudyGroup,
  deleteStudyGroup,
  getStudyGroup,
  getStudyGroups,
  joinStudyGroup,
  leaveStudyGroup,
  removeStudyGroupMember,
} from '../api/studyGroups.js'

// Replaces fetch with one that always answers with `body` and `status`,
// and returns the mock so tests can check what was sent.
function fakeFetch(body, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// "METHOD /address" for each request the fake fetch got.
function requestsSent(fetchMock) {
  return fetchMock.mock.calls.map(([url, options]) => `${options.method} ${url}`)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('getStudyGroups gets the class’s groups', async () => {
  const groups = [{ id: 1, name: 'Midterm prep' }]
  const fetchMock = fakeFetch({ groups })

  expect(await getStudyGroups(7)).toEqual(groups)
  expect(requestsSent(fetchMock)).toEqual(['GET /api/classes/7/study-groups'])
})

test('getStudyGroup gets one group with its members', async () => {
  const group = { id: 3, name: 'Midterm prep', members: [{ id: 2, username: 'alex_kim' }] }
  const fetchMock = fakeFetch({ group })

  expect(await getStudyGroup(7, 3)).toEqual(group)
  expect(requestsSent(fetchMock)).toEqual(['GET /api/classes/7/study-groups/3'])
})

test('createStudyGroup sends the fields as JSON with POST', async () => {
  const fetchMock = fakeFetch({ id: 3 }, 201)

  expect(await createStudyGroup(7, { name: 'Lab buddies', max_members: 4 })).toEqual({ id: 3 })
  expect(fetchMock).toHaveBeenCalledWith('/api/classes/7/study-groups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Lab buddies', max_members: 4 }),
  })
})

test('join, leave and delete use the right method and address', async () => {
  const fetchMock = fakeFetch({})

  await joinStudyGroup(7, 3)
  await leaveStudyGroup(7, 3)
  await deleteStudyGroup(7, 3)

  expect(requestsSent(fetchMock)).toEqual([
    'POST /api/classes/7/study-groups/3/join',
    'POST /api/classes/7/study-groups/3/leave',
    'DELETE /api/classes/7/study-groups/3',
  ])
})

test('adding a member sends the username, and removing one uses their id', async () => {
  const fetchMock = fakeFetch({})

  await addStudyGroupMember(7, 3, 'alex_kim')
  await removeStudyGroupMember(7, 3, 2)

  expect(requestsSent(fetchMock)).toEqual([
    'POST /api/classes/7/study-groups/3/members',
    'DELETE /api/classes/7/study-groups/3/members/2',
  ])
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ username: 'alex_kim' })
})

test('a refused request throws the server’s error', async () => {
  fakeFetch({ error: 'This study group is full' }, 409)

  await expect(joinStudyGroup(7, 3)).rejects.toThrow('This study group is full')
})

//genAI response ends
//reflection: Claude wrote tests for each function in studyGroupsApi.js, 
//checking that they send the correct HTTP method, URL, and body (if applicable), 
//and that they return the expected data. Also tested that if the server responds with an error, 
// the function throws that error; used a fake fetch pattern to simulate server responses.