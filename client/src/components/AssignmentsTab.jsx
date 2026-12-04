import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { createAssignment, deleteAssignment, updateAssignment } from '../api/assignments.js'
import { getAssignments, getMySubmissions } from '../api/classes.js'
import AssignmentForm from './AssignmentForm.jsx'
import SubmissionForm from './SubmissionForm.jsx'
import './AssignmentsTab.css'

// Formats a due date from the server, e.g. "Dec 15, 2026, 11:59 PM".
function formatDueDate(value) {
  if (!value) return 'No due date'
  return `Due ${new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
}

// The Assignments tab. Teachers create, edit and delete assignments.
// Students see the assignments and submit text for each one.
function AssignmentsTab({ classId, isTeacher }) {
  const [assignments, setAssignments] = useState([])
  // The student's submissions, keyed by assignment id. Empty for teachers.
  const [submissions, setSubmissions] = useState({})
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Goes up by one after a change, so the list loads again.
  const [reloadCount, setReloadCount] = useState(0)

  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState(null)
  // The assignment waiting for a second click on "Yes, delete".
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [actionError, setActionError] = useState('')

  // [GenAI Use] Prompt: "Links from the to-do list go to #assignment-3 but the page doesn't scroll there because the cards load after. How do I fix this?"
  // [GenAI Use] LLM Response Start
  // A link like #assignment-3 (from the to-do list) points at one assignment's card.
  const { hash } = useLocation()
  const linkedCardId = hash.startsWith('#assignment-') ? hash.slice(1) : null

  // Once the cards are on screen, scrolls the linked one into view. The browser can't do
  // this itself because the cards load after the page opens.
  useEffect(() => {
    if (status !== 'ready' || !linkedCardId) return
    document.getElementById(linkedCardId)?.scrollIntoView({ block: 'center' })
  }, [status, linkedCardId])
  // [GenAI Use] LLM Response End
  // [GenAI Use] Reflection: Works. The page scrolls to the right card and highlights it.

  useEffect(() => {
    let ignore = false

    async function load() {
      try {
        const [list, mine] = await Promise.all([
          getAssignments(classId),
          isTeacher ? Promise.resolve([]) : getMySubmissions(classId),
        ])
        if (ignore) return
        setAssignments(list)
        setSubmissions(Object.fromEntries(mine.map((submission) => [submission.assignment_id, submission])))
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
  }, [classId, isTeacher, reloadCount])

  function reload() {
    setReloadCount((count) => count + 1)
  }

  async function handleCreate(fields) {
    await createAssignment(classId, fields)
    setActionError('')
    setCreating(false)
    reload()
  }

  async function handleUpdate(assignmentId, fields) {
    await updateAssignment(classId, assignmentId, fields)
    setActionError('')
    setEditingId(null)
    reload()
  }

  async function handleDelete(assignmentId) {
    setActionError('')
    try {
      await deleteAssignment(classId, assignmentId)
      reload()
    } catch (err) {
      setActionError(err.message)
    } finally {
      setConfirmDeleteId(null)
    }
  }

  if (status === 'loading') return <p>Loading assignments...</p>
  if (status === 'error') return <p className="assignments-tab-error">{error}</p>

  return (
    <div className="assignments-tab">
      {isTeacher &&
        (creating ? (
          <AssignmentForm onSave={handleCreate} onCancel={() => setCreating(false)} />
        ) : (
          <button type="button" className="assignments-tab-new" onClick={() => setCreating(true)}>
            New assignment
          </button>
        ))}

      {actionError && (
        <p className="assignments-tab-error" role="alert">
          {actionError}
        </p>
      )}

      {assignments.length === 0 && <p className="assignments-tab-empty">No assignments yet.</p>}

      {assignments.map((assignment) =>
        editingId === assignment.id ? (
          <AssignmentForm
            key={assignment.id}
            assignment={assignment}
            onSave={(fields) => handleUpdate(assignment.id, fields)}
            onCancel={() => setEditingId(null)}
          />
        ) : (
          <article
            key={assignment.id}
            id={`assignment-${assignment.id}`}
            className={
              `assignment-${assignment.id}` === linkedCardId ? 'assignment-card assignment-card-highlight' : 'assignment-card'
            }
          >
            <header className="assignment-card-header">
              <h3>
                {isTeacher ? (
                  <Link to={`/classes/${classId}/assignments/${assignment.id}`}>{assignment.title}</Link>
                ) : (
                  assignment.title
                )}
              </h3>
              <span>{assignment.points_possible} points</span>
            </header>
            <p className="assignment-card-due">{formatDueDate(assignment.due_date)}</p>
            {assignment.description && <p className="assignment-card-description">{assignment.description}</p>}

            {isTeacher ? (
              <div className="assignment-card-buttons">
                <button type="button" onClick={() => setEditingId(assignment.id)}>
                  Edit
                </button>
                {confirmDeleteId === assignment.id ? (
                  <>
                    <span>Delete this assignment?</span>
                    <button type="button" onClick={() => handleDelete(assignment.id)}>
                      Yes, delete
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)}>
                      No
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(assignment.id)}>
                    Delete
                  </button>
                )}
              </div>
            ) : (
              <SubmissionForm classId={classId} assignment={assignment} submission={submissions[assignment.id]} />
            )}
          </article>
        ),
      )}
    </div>
  )
}

export default AssignmentsTab
