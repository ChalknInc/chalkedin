import { useEffect, useState } from 'react'
import { getMyProfile } from '../api/auth.js'

function ProfilePage() {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <p>Loading...</p>
  }

  if (error) {
    return <p>{error}</p>
  }

  if (!profile) {
    return <p>Please log in to see your profile.</p>
  }

  const joined = new Date(profile.created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <div>
      <h1>{profile.display_name || profile.username}</h1>
      <p>@{profile.username}</p>
      <p>{profile.role === 'teacher' ? 'Teacher' : 'Student'}</p>
      <dl>
        <dt>Pronouns</dt>
        <dd>{profile.pronouns || 'Not added yet'}</dd>
        <dt>School</dt>
        <dd>{profile.school || 'Not added yet'}</dd>
        <dt>Bio</dt>
        <dd>{profile.bio || 'Not added yet'}</dd>
      </dl>
      <p>Joined {joined}</p>
    </div>
  )
}

export default ProfilePage
