import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { getMyProfile, getUserProfile } from '../api/auth.js'
import './ProfilePage.css'

// The profile fields shown on the page, in order. Grade is left out on purpose:
// the server stores it, but profiles don't show it.
const PROFILE_FIELDS = [
  { key: 'pronouns', label: 'Pronouns' },
  { key: 'school', label: 'School' },
  { key: 'bio', label: 'Bio' },
]

// Formats a date from the server, e.g. "Sep 1, 2026". Always US format so the
// page looks the same for everyone.
function formatDate(value) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Shows the logged-in user's profile: name, username, role, basic information and join date.
// Empty fields show "Not added yet" so the user knows what they can fill in.
function ProfilePage() {
  const { userId } = useParams()
  const isOwnProfile = userId === undefined
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const loadProfile = isOwnProfile ? getMyProfile() : getUserProfile(userId)
    loadProfile
      .then((loaded) => {
        if (!cancelled) setProfile(loaded)
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOwnProfile, userId])

  if (loading) {
    return <p className="profile-page-loading">Loading...</p>
  }

  if (error) {
    return <p className="profile-page-error">{error}</p>
  }

  if (!profile) {
    return <p className="profile-page-error">Please log in to see your profile.</p>
  }

  return (
    <div className="profile-page">
      <main className="profile-page-main">
        <h1>{profile.display_name || profile.username}</h1>
        <p className="profile-page-subtitle">
          <span>@{profile.username}</span>
          <span className="profile-page-role">{profile.role === 'teacher' ? 'Teacher' : 'Student'}</span>
        </p>

        <dl className="profile-page-fields">
          {PROFILE_FIELDS.filter(({ key }) => isOwnProfile || profile[key]).map(({ key, label }) => (
            <div className="profile-page-field" key={key}>
              <dt>{label}</dt>
              <dd className={profile[key] ? undefined : 'profile-page-empty'}>
                {profile[key] || 'Not added yet'}
              </dd>
            </div>
          ))}
        </dl>

        <p className="profile-page-joined">Joined {formatDate(profile.created_at)}</p>
      </main>
    </div>
  )
}

export default ProfilePage
