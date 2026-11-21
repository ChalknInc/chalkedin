import { request } from './request.js'

// Gets the class's assignments, soonest due first. Any member of the class.
export async function getAssignments(classId) {
  const data = await request(`/api/classes/${classId}/assignments`)
  return data.assignments
}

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

// Submits (or resubmits, until graded) the student's text for an assignment. Students only.
export function submitAssignment(classId, assignmentId, text) {
  return request(`/api/classes/${classId}/assignments/${assignmentId}/submission`, {
    method: 'PUT',
    body: { text },
  })
}

// Gets the logged-in student's submissions in the class.
export async function getMySubmissions(classId) {
  const data = await request(`/api/classes/${classId}/my-submissions`)
  return data.submissions
}
