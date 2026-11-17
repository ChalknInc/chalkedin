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