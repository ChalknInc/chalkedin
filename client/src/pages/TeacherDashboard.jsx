import { useEffect, useState } from 'react'
import { getCurrentUser } from '../api/auth.js'
import ActivateTeacherForm from '../components/ActivateTeacherForm.jsx'
import CreateClassModal from '../components/CreateClassModal.jsx'
import './TeacherDashboard.css'

// Dashboard for teacher accounts.
// New teachers start inactive until they enter an activation key.
function TeacherDashboard() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreateClass, setShowCreateClass] = useState(false)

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

  // Called by the activation form once the key is accepted.
  function handleActivated(updatedUser) {
    setUser(updatedUser)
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

  if (user.role !== 'teacher') {
    return <p className="teacher-dashboard-error">This page is for teacher accounts.</p>
  }

  const isActive = Boolean(user.teacher_active)

  return (
    <div className="teacher-dashboard">
      <header className="teacher-dashboard-header">
        <strong>{user.username}</strong>
        <span className="teacher-dashboard-status">
          {isActive ? 'Teacher' : 'Inactive teacher'}
        </span>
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
            <p className="teacher-dashboard-placeholder">
              Teacher tools will go here (create and manage classes).
            </p>

            {showCreateClass && <CreateClassModal onClose={() => setShowCreateClass(false)} />}
          </section>
        ) : (
          <ActivateTeacherForm onActivated={handleActivated} />
        )}
      </main>
    </div>
  )
}

export default TeacherDashboard
