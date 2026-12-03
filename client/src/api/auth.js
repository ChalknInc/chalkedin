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

// Logs the current user out. Throws if the server didn't accept the request.
export async function logout() {
  const res = await fetch('/api/auth/logout', { method: 'POST' })
  if (!res.ok) {
    throw new Error('Could not log out. Please try again.')
  }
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

// Reads a response's JSON body. Throws the server's error message if the request
// failed, or `failMessage` with the status code if the server didn't send one.
async function readJson(res, failMessage) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error ?? `${failMessage} (${res.status})`)
  }
  return data
}

// Gets another user's profile ({ id, username, role, display_name, bio, pronouns, school, ... }).
// The server only allows this if it's your own profile or you share a class with them.
export async function getUserProfile(userId) {
  const res = await fetch(`/api/auth/profile/${encodeURIComponent(userId)}`)
  const data = await readJson(res, 'Could not get the profile')
  return data.profile
}

// Saves the given profile fields, e.g. { display_name, bio }, and leaves the others unchanged.
// Sending "" clears a field.
export async function updateMyProfile(fields) {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  })
  await readJson(res, 'Could not save your profile')
}
