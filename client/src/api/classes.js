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