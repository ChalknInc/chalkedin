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

// Gets JSON from the server. Throws the server's error message if the request fails.
async function getJson(url, failMessage) {
  const res = await fetch(url)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `${failMessage} (${res.status})`)
  }
  return data
}

// Gets one class: id, name, teacher_username and teacher_display_name.
export async function getClass(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}`, 'Could not get the class')
  return data.class
}

// Gets a class's assignments, soonest due first.
// Each has id, title, description, due_date and points_possible.
export async function getAssignments(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/assignments`, 'Could not get assignments')
  return data.assignments
}

// Gets the logged-in student's submissions in a class.
// Each has assignment_id, score (null until graded) and feedback.
export async function getMySubmissions(classId) {
  const data = await getJson(`/api/classes/${encodeURIComponent(classId)}/my-submissions`, 'Could not get your grades')
  return data.submissions
}