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
export async function getClass(classId) {
  const res = await fetch(`/api/classes/${encodeURIComponent(classId)}`)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `Could not get class (${res.status})`)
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

// Gets the logged-in student's submissions in a class.
// Each has assignment_id, score (null until graded) and feedback.
export async function getMySubmissions(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/my-submissions`, 'Could not get your grades')
  return data.submissions
}