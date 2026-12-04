//GenAI prompt: "Write tests for the resetPassword function in the auth.js API module, 
// covering the cases where the password reset is successful, where the security answer is incorrect,
// and where the server returns an error without a message."

// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { resetPassword } from '../api/auth.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

// Replaces fetch with a fake that answers with this status and JSON body.
function fakeFetch(status, body) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('resetPassword sends the username, answer and new password to POST /api/auth/reset-password', async () => {
  const fetchMock = fakeFetch(200, { reset: true })

  await resetPassword('alex_kim', 'Spider-Man', 'NewPass1!')

  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/auth/reset-password')
  expect(options.method).toBe('POST')
  expect(new Headers(options.headers).get('Content-Type')).toBe('application/json')
  expect(JSON.parse(options.body)).toEqual({
    username: 'alex_kim',
    security_answer: 'Spider-Man',
    new_password: 'NewPass1!',
  })
})

test("resetPassword throws the server's message when the answer is wrong", async () => {
  fakeFetch(401, { error: 'Username or security answer is incorrect' })

  await expect(resetPassword('alex_kim', 'batman', 'NewPass1!')).rejects.toThrow(
    'Username or security answer is incorrect',
  )
})

test('resetPassword throws a message with the status when the server sends no error', async () => {
  fakeFetch(500, {})

  await expect(resetPassword('alex_kim', 'Spider-Man', 'NewPass1!')).rejects.toThrow(
    'Could not reset your password (500)',
  )
})

//genAI response ends
// Reflection: The tests for the resetPassword function are comprehensive and cover the main scenarios.