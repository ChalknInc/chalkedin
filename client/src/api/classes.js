import { request } from './request.js'

// Gets the classes the logged-in student is enrolled in.
// Each class has id, name, teacher_username, teacher_display_name and enrolled_at.
export async function getEnrolledClasses() {
  const res = await fetch('/api/classes/enrolled')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `Could not get classes (${res.status})`)
  }
  return data.classes
}

// Gets one class and the user's role in it ('teacher' or 'student').
// Returns { class: { id, name, teacher_id, teacher_username, teacher_display_name, created_at }, my_role }.
export function getClass(classId) {
  return request(`/api/classes/${classId}`)
}

// Joins the class with this join code. Students only. Returns the class ({ id, name }).
export async function joinClass(joinCode) {
  const data = await request('/api/classes/join', { method: 'POST', body: { join_code: joinCode } })
  return data.class
}

// Gets the class's students, sorted by username. Teacher of the class only.
export async function getStudents(classId) {
  const data = await request(`/api/classes/${classId}/students`)
  return data.students
}

// Gets the class's students whose username or display name contains the query. Teacher of the class only.
export async function searchStudents(classId, query) {
  const data = await request(`/api/classes/${classId}/students/search?q=${encodeURIComponent(query)}`)
  return data.students
}

// Adds a student to the class by username. Teacher of the class only.
export function addStudent(classId, username) {
  return request(`/api/classes/${classId}/students`, { method: 'POST', body: { username } })
}
