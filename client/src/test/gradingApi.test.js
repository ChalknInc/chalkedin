// [GenAI Use] Prompt: "Write tests for the grading API functions getAssignment, getSubmissions and gradeSubmission. Check they call the right URLs and throw the server error when a request fails. Test cases like getAssignment(7, 3) calling /api/classes/7/assignments/3 and a score of 11 out of 10 throwing an error."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { getAssignment, getSubmissions, gradeSubmission } from '../api/assignments.js'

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

const assignment = { id: 3, class_id: 7, title: 'Lab 1', due_date: '2026-12-15T23:59:59.000Z', points_possible: 10 }

test('getAssignment gets one assignment in the class', async () => {
  const fetchMock = fakeFetch({ assignment })

  expect(await getAssignment(7, 3)).toEqual(assignment)
  expect(fetchMock.mock.calls[0][0]).toBe('/api/classes/7/assignments/3')
})

test('getAssignment throws the server error when the assignment is not found', async () => {
  fakeFetch({ error: 'Assignment not found' }, 404)

  await expect(getAssignment(7, 99)).rejects.toThrow('Assignment not found')
})

test("getSubmissions gets every student's submission for the assignment", async () => {
  const submissions = [
    { id: 11, assignment_id: 3, student_id: 2, username: 'alex_kim', display_name: 'Alex Kim', text: 'My answer', score: null },
  ]
  const fetchMock = fakeFetch({ submissions })

  expect(await getSubmissions(7, 3)).toEqual(submissions)
  expect(fetchMock.mock.calls[0][0]).toBe('/api/classes/7/assignments/3/submissions')
})

test('getSubmissions throws the server error when the user is not the teacher', async () => {
  fakeFetch({ error: 'Only the class teacher can do this' }, 403)

  await expect(getSubmissions(7, 3)).rejects.toThrow('Only the class teacher can do this')
})

test('gradeSubmission sends the score and feedback as JSON with PUT', async () => {
  const fetchMock = fakeFetch({ graded: true })

  await gradeSubmission(7, 3, 11, { score: 9, feedback: 'Nice work' })

  expect(fetchMock).toHaveBeenCalledWith('/api/classes/7/assignments/3/submissions/11/grade', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ score: 9, feedback: 'Nice work' }),
  })
})

test('gradeSubmission throws the server error when the score is out of range', async () => {
  fakeFetch({ error: 'score must be a number from 0 to 10' }, 400)

  await expect(gradeSubmission(7, 3, 11, { score: 11 })).rejects.toThrow('score must be a number from 0 to 10')
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
