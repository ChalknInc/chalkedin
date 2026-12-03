import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getCurrentUser, logout } from '../api/auth.js'
import { getEnrolledClasses } from '../api/classes.js'
import ClassesTable from '../components/ClassesTable.jsx'
import JoinClassForm from '../components/JoinClassForm.jsx'
import './StudentDashboard.css'

// The student's home page: a header and a table of their classes.
function StudentDashboard() {
  const [user, setUser] = useState(null)
  const [classes, setClasses] = useState([])
  // 'loading' | 'ready' | 'logged-out' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Shown under the join box when the class list can't be reloaded after joining.
  const [reloadError, setReloadError] = useState('')

  // Loads the user and their classes once, when the page opens.
  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      try {
        const me = await getCurrentUser()
        if (ignore) return
        if (!me) {
          setStatus('logged-out')
          return
        }
        const enrolled = await getEnrolledClasses()
        if (ignore) return
        setUser(me)
        setClasses(enrolled)
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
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

  // Reloads the table after the student joins a class, so the new class shows up.
  // If that fails, the rest of the dashboard stays and the error shows under the join box.
  async function handleJoined() {
    setReloadError('')
    try {
      setClasses(await getEnrolledClasses())
    } catch (err) {
      setReloadError(`Could not reload your classes: ${err.message}`)
    }
  }

  return (
    <div className="student-dashboard">
      <header className="student-dashboard-header">
        <strong>ChalkedIn</strong>
        {user && <span>Logged in as {user.username}</span>}
        <nav className="student-dashboard-links">
          <Link className="student-dashboard-link" to="/profile">My profile</Link>
          <button type="button" className="student-dashboard-link" onClick={handleLogout}>Logout</button>
          {logoutError && <span className="student-dashboard-error">{logoutError}</span>}
          <a className="student-dashboard-link" href="#">API tester</a>
        </nav>
      </header>

      <main className="student-dashboard-main">
        <h1>Dashboard</h1>

        {status === 'loading' && <p>Loading your classes...</p>}

        {status === 'logged-out' && <p>You need to log in to see your classes.</p>}

        {status === 'error' && <p className="student-dashboard-error">{error}</p>}

        {status === 'ready' && (
          <section>
            {user.role === 'student' && <JoinClassForm onJoined={handleJoined} />}
            {reloadError && (
              <p className="student-dashboard-error" role="alert">
                {reloadError}
              </p>
            )}
            <h2>My classes</h2>
            {user.role !== 'student' && <p>You are logged in as a teacher, so no enrolled classes are shown.</p>}
            <ClassesTable classes={classes} />
          </section>
        )}
      </main>
    </div>
  )
}

export default StudentDashboard