import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getAssignment } from '../api/assignments.js'
import './AssignmentGradingPage.css'

// Formats a due date from the server, e.g. "Due Dec 15, 2026, 11:59 PM".
function formatDueDate(value) {
  if (!value) return 'No due date'
  return `Due ${new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
}

// Teacher page for grading one assignment, at /classes/:classId/assignments/:assignmentId.
// Shows the assignment's title, points and due date.
function AssignmentGradingPage() {
  const { classId, assignmentId } = useParams()
  const [assignment, setAssignment] = useState(null)
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      setStatus('loading')
      try {
        const loaded = await getAssignment(classId, assignmentId)
        if (ignore) return
        setAssignment(loaded)
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        setError(err.message)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [classId, assignmentId])

  return (
    <div className="grading-page">
      <main className="grading-page-main">
        <Link className="grading-page-back" to={`/classes/${classId}?tab=assignments`}>
          Back to class
        </Link>

        {status === 'loading' && <p>Loading assignment...</p>}
        {status === 'error' && <p className="grading-page-error">{error}</p>}
        {status === 'ready' && (
          <header className="grading-page-header">
            <h1>{assignment.title}</h1>
            <p className="grading-page-details">
              <span>{assignment.points_possible} points</span>
              <span>{formatDueDate(assignment.due_date)}</span>
            </p>
          </header>
        )}
      </main>
    </div>
  )
}

export default AssignmentGradingPage
