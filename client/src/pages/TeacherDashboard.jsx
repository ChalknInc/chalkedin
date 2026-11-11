import { useEffect, useState } from 'react'
import { getCurrentUser } from '../api/auth.js'
import { getEnrolledClasses } from '../api/classes.js'
import ClassesTable from '../components/ClassesTable.jsx'
import ActivateTeacherForm from '../components/ActivateTeacherForm.jsx'
import './TeacherDashboard.css'

// Dashboard for teacher accounts.
// New teachers start inactive (student permissions only) until they enter an activation key.
function TeacherDashboard() {
  const [user, setUser] = useState(null)
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const currentUser = await getCurrentUser()
        if (cancelled) return
        setUser(currentUser)

        // Inactive teachers only have student permissions, so show the classes they're enrolled in.
        if (currentUser && !currentUser.teacher_active) {
          const enrolled = await getEnrolledClasses()
          if (!cancelled) setClasses(enrolled)
        }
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
            <h2>Your classes</h2>
            <p className="teacher-dashboard-placeholder">
              Teacher tools will go here (create and manage classes).
            </p>
          </section>
        ) : (
          <>
            <ActivateTeacherForm onActivated={handleActivated} />

            <section className="teacher-dashboard-section">
              <h2>Classes you're enrolled in</h2>
              <ClassesTable classes={classes} />
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default TeacherDashboard