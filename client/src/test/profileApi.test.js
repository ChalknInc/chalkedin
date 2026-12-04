// [GenAI Use] Prompt: "Write tests for getUserProfile and updateMyProfile. Check they call the right URLs and throw the server error when a request fails. Test cases like getUserProfile(7) calling /api/auth/profile/7, updateMyProfile sending the changed fields with PUT, and a bio that's too long throwing an error."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { getUserProfile, updateMyProfile } from '../api/auth.js'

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

afterEach(() => {
  vi.unstubAllGlobals()
})

test('getUserProfile gets the profile for the given user id', async () => {
  const profile = { id: 7, username: 'ms_rivera', role: 'teacher', display_name: 'Ms. Rivera' }
  const fetchMock = fakeFetch({ profile })

  expect(await getUserProfile(7)).toEqual(profile)
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/profile/7')
})

test('getUserProfile throws the server error when the profile is not found', async () => {
  fakeFetch({ error: 'Profile not found' }, 404)

  await expect(getUserProfile(99)).rejects.toThrow('Profile not found')
})

test('updateMyProfile sends the changed fields as JSON with PUT', async () => {
  const fetchMock = fakeFetch({ updated: true })

  await updateMyProfile({ display_name: 'Alex Kim', bio: 'I like biology' })

  expect(fetchMock).toHaveBeenCalledWith('/api/auth/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ display_name: 'Alex Kim', bio: 'I like biology' }),
  })
})

test('updateMyProfile throws the server error when the update is rejected', async () => {
  fakeFetch({ error: 'bio must be at most 1000 characters' }, 400)

  await expect(updateMyProfile({ bio: 'x'.repeat(1001) })).rejects.toThrow('bio must be at most 1000 characters')
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
