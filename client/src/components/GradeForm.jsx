import { useState } from 'react'

// Form for grading one submission: a score from 0 to the assignment's points, and optional
// feedback. A graded submission opens with its grade filled in, so saving again replaces it.
// Calls onSave({ score, feedback }) and shows its error message if it throws.
function GradeForm({ assignment, submission, onSave }) {
  const max = assignment.points_possible
  const [score, setScore] = useState(submission.score === null ? '' : String(submission.score))
  const [feedback, setFeedback] = useState(submission.feedback ?? '')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSaved(false)

    // Check the score here so a typo doesn't need a round trip. The server checks it too.
    // Rounded to 2 decimal places, since that's all the database keeps.
    const number = Math.round(Number(score) * 100) / 100
    if (score.trim() === '' || !Number.isFinite(number) || number < 0 || number > max) {
      setError(`Enter a score from 0 to ${max}`)
      return
    }

    setSaving(true)
    try {
      await onSave({ score: number, feedback: feedback.trim() === '' ? null : feedback })
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="grade-form" onSubmit={handleSubmit} noValidate>
      {error && (
        <p className="grade-form-error" role="alert">
          {error}
        </p>
      )}

      <label htmlFor="grade-score">Score (out of {max})</label>
      <input
        id="grade-score"
        type="number"
        min="0"
        max={max}
        step="0.01"
        value={score}
        onChange={(event) => setScore(event.target.value)}
      />

      <label htmlFor="grade-feedback">Feedback</label>
      <textarea id="grade-feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} />

      <div className="grade-form-actions">
        <button type="submit" disabled={saving}>
          Save grade
        </button>
        {saved && <span className="grade-form-saved">Grade saved</span>}
      </div>
    </form>
  )
}

export default GradeForm
