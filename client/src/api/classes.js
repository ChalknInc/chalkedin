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

// Gets the classes the logged-in teacher teaches, newest first.
// Each class has id, name, join_code and created_at.
export async function getTaughtClasses() {
  const res = await fetch('/api/classes')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `Could not get classes (${res.status})`)
  }
  return data.classes
}

// Gets one class the logged-in user teaches or is enrolled in.
// Returns { class, my_role }: class has id, name, teacher_id, created_at, teacher_username
// and teacher_display_name; my_role is 'teacher' or 'student'.
// The error it throws has the response's status, so 401 (not logged in) can be told apart.
export async function getClass(classId) {
  const res = await fetch(`/api/classes/${encodeURIComponent(classId)}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error ?? `Could not get class (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

// Creates a class taught by the logged-in teacher. Returns { id, name, join_code }.
export async function createClass(name) {
  const res = await fetch('/api/classes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `Could not create class (${res.status})`)
  }
  return data.class
}

// Gets JSON from the server. Throws the server's error message if the request fails.
async function getJson(url, failMessage) {
  const res = await fetch(url)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `${failMessage} (${res.status})`)
  }
  return data
}

// Gets a class's assignments, soonest due first.
// Each has id, title, description, due_date and points_possible.
export async function getAssignments(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/assignments`, 'Could not get assignments')
  return data.assignments
}

// Gets a class's announcements, newest first. Each has id, title (null if it has none),
// body, created_at, updated_at (null unless edited), author_username and author_display_name.
export async function getAnnouncements(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/announcements`, 'Could not get announcements')
  return data.announcements
}

// Posts an announcement to the class. Teacher of the class only. The title is optional.
export function createAnnouncement(classId, title, body) {
  return request(`/api/classes/${classId}/announcements`, { method: 'POST', body: { title, body } })
}

// Gets the logged-in student's submissions in a class.
// Each has assignment_id, score (null until graded) and feedback.
export async function getMySubmissions(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/my-submissions`, 'Could not get your grades')
  return data.submissions
}

// Gets the class's feedback posts, newest first. Each has id, body, created_at, and
// author_username and author_display_name (both null when the post is anonymous).
export async function getFeedback(classId) {
  const data = await request(`/api/classes/${classId}/feedback`)
  return data.posts
}

// Posts anonymous feedback to the class's teacher. Students only.
export function createFeedback(classId, body) {
  return request(`/api/classes/${classId}/feedback`, { method: 'POST', body: { body, anonymous: true } })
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

// Gets every assignment in the logged-in student's classes, soonest due first (no due date last).
// Each has id, class_id, class_name, title, due_date, points_possible and status
// ('to_do', 'missing', 'submitted' or 'graded'). Students only.
export async function getTodo() {
  const data = await getJson('/api/classes/todo', 'Could not get your assignments')
  return data.assignments
}
