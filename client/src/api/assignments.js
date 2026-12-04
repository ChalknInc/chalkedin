import { request } from './request.js'

// Creates an assignment. Teacher only. `fields` is { title, description, due_date, points_possible }.
export function createAssignment(classId, fields) {
  return request(`/api/classes/${classId}/assignments`, { method: 'POST', body: fields })
}

// Changes only the fields sent. Teacher only.
export function updateAssignment(classId, assignmentId, fields) {
  return request(`/api/classes/${classId}/assignments/${assignmentId}`, { method: 'PUT', body: fields })
}

// Deletes an assignment. Teacher only. Fails with 409 once a student has submitted it.
export function deleteAssignment(classId, assignmentId) {
  return request(`/api/classes/${classId}/assignments/${assignmentId}`, { method: 'DELETE' })
}

// Gets one assignment in the class ({ id, title, description, due_date, points_possible, ... }).
export async function getAssignment(classId, assignmentId) {
  const data = await request(`/api/classes/${classId}/assignments/${assignmentId}`)
  return data.assignment
}

// Gets the submissions for an assignment. Teacher only. Only students who turned something in
// are listed. Each has id, student_id, username, display_name, text, submitted_at, and
// score, feedback and graded_at (null until graded).
export async function getSubmissions(classId, assignmentId) {
  const data = await request(`/api/classes/${classId}/assignments/${assignmentId}/submissions`)
  return data.submissions
}

// Grades a submission. Teacher only. `grade` is { score, feedback }: score is a number from 0 to
// the assignment's points_possible, and feedback is optional. Grading again replaces the grade.
export function gradeSubmission(classId, assignmentId, submissionId, grade) {
  return request(`/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}/grade`, {
    method: 'PUT',
    body: grade,
  })
}

// Submits (or resubmits, until graded) the student's text for an assignment. Students only.
export function submitAssignment(classId, assignmentId, text) {
  return request(`/api/classes/${classId}/assignments/${assignmentId}/submission`, {
    method: 'PUT',
    body: { text },
  })
}
