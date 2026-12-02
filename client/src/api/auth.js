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

// Gets the logged-in user's profile ({ id, username, role, display_name, ... }),
// or null if no one is logged in.
export async function getMyProfile() {
  const res = await fetch('/api/auth/profile')
  if (res.status === 401) {
    return null
  }
  if (!res.ok) {
    throw new Error(`Could not get your profile (${res.status})`)
  }
  const data = await res.json()
  return data.profile
}

export async function getUserProfile(userId) {
  const res = await fetch(`/api/auth/profile/${userId}`)
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.error)
  }
  return data.profile
}

export async function updateMyProfile(fields) {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  })
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.error)
  }
}
