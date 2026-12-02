import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getCurrentUser } from '../api/auth.js'
import { getEnrolledClasses, getTodo } from '../api/classes.js'
import AssignmentCalendar from '../components/AssignmentCalendar.jsx'
import ClassesTable from '../components/ClassesTable.jsx'
import JoinClassForm from '../components/JoinClassForm.jsx'
import './StudentDashboard.css'

// The student's home page: a header, a calendar of their assignments and a table of their classes.
function StudentDashboard() {
  const [user, setUser] = useState(null)
  const [classes, setClasses] = useState([])
  // 'loading' | 'ready' | 'logged-out' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Shown under the join box when the class list can't be reloaded after joining.
  const [reloadError, setReloadError] = useState('')
  // Every assignment in the student's classes, for the calendar. Stays empty for teachers.
  const [todo, setTodo] = useState([])
  const [todoError, setTodoError] = useState('')

  // Loads the user, their classes and (for students) their assignments once, when the page opens.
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
        let assignments = []
        let calendarError = ''
        if (me.role === 'student') {
          try {
            assignments = await getTodo()
          } catch (err) {
            calendarError = `Could not load your calendar: ${err.message}`
          }
        }
        if (ignore) return
        setUser(me)
        setClasses(enrolled)
        setTodo(assignments)
        setTodoError(calendarError)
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

  // Reloads the table after the student joins a class, so the new class shows up.
  // If that fails, the rest of the dashboard stays and the error shows under the join box.
  async function handleJoined() {
    setReloadError('')
    try {
      setClasses(await getEnrolledClasses())
    } catch (err) {
      setReloadError(`Could not reload your classes: ${err.message}`)
    }
    try {
      setTodo(await getTodo())
      setTodoError('')
    } catch (err) {
      setTodoError(`Could not load your calendar: ${err.message}`)
    }
  }

  return (
    <div className="student-dashboard">
      <header className="student-dashboard-header">
        <strong>ChalkedIn</strong>
        {user && <span>Logged in as {user.username}</span>}
        <nav className="student-dashboard-links">
          <Link className="student-dashboard-link" to="/profile">My profile</Link>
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
            {user.role === 'student' && (
              <>
                <h2>My calendar</h2>
                {todoError ? <p>{todoError}</p> : <AssignmentCalendar assignments={todo} />}
              </>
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