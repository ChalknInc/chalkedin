import { useState } from 'react'
import { submitAssignment } from '../api/assignments.js'

// Where a student types and submits their answer to one assignment.
// Students can resubmit until the work is graded or the due date passes.
function SubmissionForm({ classId, assignment, submission }) {
  const [text, setText] = useState(submission?.text ?? '')
  const [submittedAt, setSubmittedAt] = useState(submission?.submitted_at ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isGraded = Boolean(submission?.graded_at)
  // Read the clock once, when the form first shows. The server still checks the due date on submit.
  const [openedAt] = useState(() => Date.now())
  const isPastDue = Boolean(assignment.due_date) && new Date(assignment.due_date).getTime() < openedAt
  const textareaId = `submission-${assignment.id}`

  async function handleSubmit(event) {
    event.preventDefault()
    if (!text.trim()) {
      setError('Write something before submitting.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await submitAssignment(classId, assignment.id, text)
      setSubmittedAt(new Date().toISOString())
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (isGraded) {
    const feedback = submission.feedback?.trim()
    return (
      <div className="submission-form">
        <p className="submission-form-status">
          Graded: {Number(submission.score)} / {assignment.points_possible}
        </p>
        <p className="submission-form-text">{submission.text}</p>
        {feedback && (
          <div className="submission-form-feedback">
            <p className="submission-form-feedback-label">Teacher feedback</p>
            <p className="submission-form-text">{feedback}</p>
          </div>
        )}
      </div>
    )
  }

  return (
    <form className="submission-form" onSubmit={handleSubmit}>
      <p className="submission-form-status">
        {submittedAt ? `Submitted ${new Date(submittedAt).toLocaleString()}` : 'Not submitted'}
      </p>

      {isPastDue ? (
        <p className="submission-form-closed">The due date has passed, so you can no longer submit.</p>
      ) : (
        <>
          <label htmlFor={textareaId}>Your answer</label>
          <textarea id={textareaId} rows={5} value={text} onChange={(event) => setText(event.target.value)} />
          {error && (
            <p className="assignments-tab-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving}>
            {saving ? 'Submitting...' : submittedAt ? 'Resubmit' : 'Submit'}
          </button>
        </>
      )}
    </form>
  )
}

export default SubmissionForm
