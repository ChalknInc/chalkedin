import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getCurrentUser, logout } from '../api/auth.js'
import { getTaughtClasses } from '../api/classes.js'
import ActivateTeacherForm from '../components/ActivateTeacherForm.jsx'
import CreateClassModal from '../components/CreateClassModal.jsx'
import TaughtClassesTable from '../components/TaughtClassesTable.jsx'
import './TeacherDashboard.css'

// For local testing only: set to true to see the activated teacher view without an activation key.
const FORCE_ACTIVE_FOR_TESTING = true

// Dashboard for teacher accounts.
// New teachers start inactive until they enter an activation key.
function TeacherDashboard() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [classes, setClasses] = useState([])
  const [classesError, setClassesError] = useState('')
  const [showCreateClass, setShowCreateClass] = useState(false)

  const isTeacher = user?.role === 'teacher'
  const isActive = FORCE_ACTIVE_FOR_TESTING || Boolean(user?.teacher_active)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const currentUser = await getCurrentUser()
        if (!cancelled) setUser(currentUser)
      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')

  async function handleLogout() {
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setLogoutError(err instanceof TypeError ? 'Could not reach the server' : err.message)
    }
  }

  // Load the teacher's classes once they're an active teacher.
  useEffect(() => {
    if (!isTeacher || !isActive) return
    let cancelled = false

    getTaughtClasses()
      .then((taught) => {
        if (!cancelled) setClasses(taught)
      })
      .catch((err) => {
        if (!cancelled) setClassesError(err.message)
      })

    return () => {
      cancelled = true
    }
  }, [isTeacher, isActive])

  // Called by the activation form once the key is accepted.
  function handleActivated(updatedUser) {
    setUser(updatedUser)
  }

  // Adds the new class to the top of the list, since the list is newest first.
  function handleClassCreated(newClass) {
    const created = { created_at: new Date().toISOString(), ...newClass }
    setClasses((current) => [created, ...current])
    setShowCreateClass(false)
  }

  if (loading) {
    return <p className="teacher-dashboard-loading">Loading...</p>
  }

  if (error) {
    return <p className="teacher-dashboard-error">{error}</p>
  }

  if (!user) {
    return <p className="teacher-dashboard-error">Please log in to see your dashboard.</p>
  }

  if (!isTeacher) {
    return <p className="teacher-dashboard-error">This page is for teacher accounts.</p>
  }

  return (
    <div className="teacher-dashboard">
      <header className="teacher-dashboard-header">
        <strong>{user.username}</strong>
        <div className="teacher-dashboard-header-right">
          <span className="teacher-dashboard-status">
            {isActive ? 'Teacher' : 'Inactive teacher'}
          </span>
          <Link className="teacher-dashboard-link" to="/profile">My profile</Link>
          <button type="button" className="teacher-dashboard-link" onClick={handleLogout}>Logout</button>
          {logoutError && <span className="teacher-dashboard-error">{logoutError}</span>}
        </div>
      </header>

      <main className="teacher-dashboard-main">
        <h1>Teacher Dashboard</h1>

        {isActive ? (
          <section className="teacher-dashboard-section">
            <div className="teacher-dashboard-section-header">
              <h2>Your classes</h2>
              <button
                type="button"
                className="teacher-dashboard-button"
                onClick={() => setShowCreateClass(true)}
              >
                Create class
              </button>
            </div>

            {classesError ? (
              <p className="teacher-dashboard-error">{classesError}</p>
            ) : (
              <TaughtClassesTable classes={classes} />
            )}

            {showCreateClass && (
              <CreateClassModal
                onClose={() => setShowCreateClass(false)}
                onCreated={handleClassCreated}
              />
            )}
          </section>
        ) : (
          <ActivateTeacherForm onActivated={handleActivated} />
        )}
      </main>
    </div>
  )
}

export default TeacherDashboard
