// Activates teacher permissions for the logged-in teacher using a one-time key.
// Returns the updated user ({ id, username, role, teacher_active }).
export async function activateTeacher(key) {
  const res = await fetch('/api/teachers/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `Could not activate your account (${res.status})`)
  }
  return data.user
}
