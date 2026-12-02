import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { getCurrentUser, getMyProfile, getUserProfile } from '../api/auth.js'
import EditProfileForm from '../components/EditProfileForm.jsx'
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

// The dashboard for a role: teachers have their own, everyone else uses the student one.
function dashboardPath(role) {
  return role === 'teacher' ? '/teacher-dashboard' : '/dashboard'
}

// Shows a profile: name, username, role, basic information and join date.
// At /profile it shows your own, and empty fields say "Not added yet" so you know what
// you can fill in. At /profile/:userId it shows someone else's, and empty fields are
// left out, since there is nothing useful to show.
// At /profile?setup=1 (where new users land after signing up) it welcomes them, opens the
// edit form straight away, and sends them to their dashboard once they save or skip.
function ProfilePage() {
  const { userId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  // Setup mode only applies to your own profile, never to /profile/:userId.
  const isSetup = userId === undefined && searchParams.get('setup') === '1'
  const [profile, setProfile] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(isSetup)
  const isOwnProfile = userId === undefined || (currentUser !== null && String(currentUser.id) === userId)

  useEffect(() => {
    let cancelled = false

    const loadProfile = userId === undefined ? getMyProfile() : getUserProfile(userId)
    const loadCurrentUser = userId === undefined ? Promise.resolve(null) : getCurrentUser().catch(() => null)
    Promise.all([loadProfile, loadCurrentUser])
      .then(([loaded, currentUser]) => {
        if (cancelled) return
        setProfile(loaded)
        setCurrentUser(currentUser)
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
  }, [userId])

  // After a save, reload the profile so the page shows exactly what the server stored.
  // If the reload fails, the save still worked, so show the saved fields the way the
  // server stores them (trimmed, with "" as empty) instead of leaving the form open.
  async function handleSaved(savedFields) {
    if (isSetup) {
      goToDashboard()
      return
    }
    try {
      setProfile(await getMyProfile())
    } catch {
      const updated = { ...profile }
      for (const [key, value] of Object.entries(savedFields)) {
        updated[key] = value.trim() || null
      }
      setProfile(updated)
    }
    setEditing(false)
  }

  // Ends profile setup: teachers go to their dashboard, students to theirs.
  function goToDashboard() {
    navigate(dashboardPath(profile.role))
  }

  if (loading) {
    return <p className="profile-page-loading">Loading...</p>
  }

  if (error) {
    return <p className="profile-page-error">{error}</p>
  }

  if (!profile) {
    return <p className="profile-page-error">Please log in to see your profile.</p>
  }

  const visibleFields = PROFILE_FIELDS.filter(({ key }) => isOwnProfile || profile[key])
  // The role of whoever is looking at the page, so "Back to dashboard" goes to their own
  // dashboard (a student viewing a teacher's profile goes back to the student dashboard).
  // Unknown if we couldn't tell who is logged in, and then the link is hidden.
  const viewerRole = userId === undefined ? profile.role : currentUser?.role

  return (
    <div className="profile-page">
      <main className="profile-page-main">
        {viewerRole && !isSetup && (
          <Link className="profile-page-back" to={dashboardPath(viewerRole)}>Back to dashboard</Link>
        )}
        <h1>{profile.display_name || profile.username}</h1>
        <p className="profile-page-subtitle">
          <span>@{profile.username}</span>
          <span className="profile-page-role">{profile.role === 'teacher' ? 'Teacher' : 'Student'}</span>
        </p>

        {isSetup && <p className="profile-page-welcome">Welcome! Tell us a bit about yourself.</p>}

        {isOwnProfile && !editing && (
          <button type="button" className="profile-page-button" onClick={() => setEditing(true)}>
            Edit profile
          </button>
        )}

        {editing ? (
          <EditProfileForm
            profile={profile}
            onSaved={handleSaved}
            onCancel={isSetup ? goToDashboard : () => setEditing(false)}
            cancelLabel={isSetup ? 'Skip for now' : 'Cancel'}
          />
        ) : (
          <dl className="profile-page-fields">
            {visibleFields.map(({ key, label }) => (
              <div className="profile-page-field" key={key}>
                <dt>{label}</dt>
                <dd className={profile[key] ? undefined : 'profile-page-empty'}>
                  {profile[key] || 'Not added yet'}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <p className="profile-page-joined">Joined {formatDate(profile.created_at)}</p>
      </main>
    </div>
  )
}

export default ProfilePage
