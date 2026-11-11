// Gets the logged-in user ({ id, username, role }), or null if no one is logged in.
export async function getCurrentUser() {
  const res = await fetch('/api/auth/me')
  if (res.status === 401) {
    return null
  }
  if (!res.ok) {
    throw new Error(`Could not get the current user (${res.status})`)
  }
  const data = await res.json()
  return data.user
}
