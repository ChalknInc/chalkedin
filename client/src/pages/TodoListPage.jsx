import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getCurrentUser } from '../api/auth.js'
import { getTodo } from '../api/classes.js'
import './TodoListPage.css'

// How often the list is fetched again, so assignments a teacher adds show up on their own.
const REFRESH_MS = 30_000

// Statuses that still need the student's work. Submitted and graded assignments leave the list.
const OPEN_STATUSES = new Set(['to_do', 'missing'])

// Formats a due date from the server, e.g. "Dec 5, 2026, 11:59 PM".
function formatDue(value) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

// Where an assignment lives: its card on the class page's Assignments tab.
function assignmentPath(assignment) {
  return `/classes/${assignment.class_id}?tab=assignments#assignment-${assignment.id}`
}

// Sorts assignments earliest due date first. Ones with no due date go last.
function byDueDate(a, b) {
  if (a.due_date === null) return b.due_date === null ? 0 : 1
  if (b.due_date === null) return -1
  return new Date(a.due_date) - new Date(b.due_date)
}

// Shows a student every assignment from all their classes that they still need to turn in,
// earliest due first.
// The list is fetched again every refreshMs milliseconds while the page is open.
function TodoListPage({ refreshMs = REFRESH_MS }) {
  const [assignments, setAssignments] = useState([])
  // 'loading' | 'ready' | 'logged-out' | 'not-student' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request
    let timer = null

    // [GenAI Use] Prompt: "Make the to-do list refresh every 30 seconds so new assignments show up without reloading. Stop when the page closes."
    // [GenAI Use] LLM Response Start
    // Fetches the list and shows it. Only the first load shows errors; if a later
    // refresh fails, the list already on screen stays until the next one works.
    async function refresh(isFirstLoad) {
      try {
        const todo = await getTodo()
        if (ignore) return
        setAssignments(todo.filter((assignment) => OPEN_STATUSES.has(assignment.status)).sort(byDueDate))
        setStatus('ready')
      } catch (err) {
        if (ignore || !isFirstLoad) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      }
    }
    // [GenAI Use] LLM Response End
    // [GenAI Use] Reflection: Works. I made it only show errors on the first load so a failed refresh doesn't wipe the list.

    async function load() {
      try {
        const me = await getCurrentUser()
        if (ignore) return
        if (!me) {
          setStatus('logged-out')
          return
        }
        if (me.role !== 'student') {
          setStatus('not-student')
          return
        }
      } catch (err) {
        if (ignore) return
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
        return
      }
      await refresh(true)
      if (!ignore) timer = setInterval(() => refresh(false), refreshMs)
    }

    load()
    return () => {
      ignore = true
      clearInterval(timer)
    }
  }, [refreshMs])

  return (
    <main className="todo-page">
      <h1>To-Do List</h1>

      {status === 'loading' && <p>Loading your to-do list...</p>}

      {status === 'logged-out' && <p>You need to log in to see your to-do list.</p>}

      {status === 'not-student' && <p>The to-do list is for student accounts.</p>}

      {status === 'error' && <p className="todo-page-error">{error}</p>}

      {status === 'ready' && assignments.length === 0 && <p>You're all caught up. Nothing to do!</p>}

      {status === 'ready' && assignments.length > 0 && (
        <table className="todo-page-table">
          <thead>
            <tr>
              <th scope="col">Assignment</th>
              <th scope="col">Class</th>
              <th scope="col">Due</th>
            </tr>
          </thead>
          <tbody>
            {assignments.map((assignment) => (
              <tr key={assignment.id}>
                <td>
                  <Link to={assignmentPath(assignment)}>{assignment.title}</Link>
                  {assignment.status === 'missing' && <span className="todo-page-missing">Missing</span>}
                </td>
                <td>{assignment.class_name}</td>
                <td>{assignment.due_date ? formatDue(assignment.due_date) : 'No due date'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}

export default TodoListPage
