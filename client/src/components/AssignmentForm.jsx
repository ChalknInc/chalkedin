import { useState } from 'react'

// Turns a due date from the server into the "YYYY-MM-DD" a date input expects, in local time.
function toDateInputValue(value) {
  if (!value) return ''
  const date = new Date(value)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// Form for creating an assignment, or editing one when `assignment` is given.
// Calls onSave(fields) with { title, description, points_possible, due_date? }. onSave
// should throw to show an error. When editing, due_date is only sent if it changed,
// because the server rejects a past due date unless it's the one already saved.
// due_date is 11:59:59 PM on the picked day in the teacher's own time zone, so picking
// today works and the date doesn't show a day off for teachers behind UTC.
function AssignmentForm({ assignment = null, onSave, onCancel }) {
  const initialDueDate = toDateInputValue(assignment?.due_date)
  const [title, setTitle] = useState(assignment?.title ?? '')
  const [description, setDescription] = useState(assignment?.description ?? '')
  const [dueDate, setDueDate] = useState(initialDueDate)
  const [points, setPoints] = useState(String(assignment?.points_possible ?? 100))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Title is required.')
      return
    }
    const pointsNumber = Number(points)
    if (!Number.isInteger(pointsNumber) || pointsNumber < 1 || pointsNumber > 10000) {
      setError('Points must be a whole number from 1 to 10000.')
      return
    }

    const fields = { title: title.trim(), description, points_possible: pointsNumber }
    if (!assignment || dueDate !== initialDueDate) {
      // "" clears the due date.
      fields.due_date = dueDate ? new Date(`${dueDate}T23:59:59`).toISOString() : ''
    }

    setSaving(true)
    setError('')
    try {
      await onSave(fields)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  const idPrefix = assignment ? `assignment-${assignment.id}` : 'new-assignment'

  return (
    <form className="assignment-form" onSubmit={handleSubmit}>
      <h3>{assignment ? 'Edit assignment' : 'New assignment'}</h3>

      <label htmlFor={`${idPrefix}-title`}>Title</label>
      <input
        id={`${idPrefix}-title`}
        value={title}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
      />

      <label htmlFor={`${idPrefix}-description`}>Description</label>
      <textarea
        id={`${idPrefix}-description`}
        rows={4}
        maxLength={5000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />

      <div className="assignment-form-row">
        <div>
          <label htmlFor={`${idPrefix}-due`}>Due date (optional)</label>
          <input
            id={`${idPrefix}-due`}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-points`}>Points</label>
          <input
            id={`${idPrefix}-points`}
            type="number"
            min={1}
            max={10000}
            step={1}
            value={points}
            onChange={(event) => setPoints(event.target.value)}
          />
        </div>
      </div>

      {error && (
        <p className="assignments-tab-error" role="alert">
          {error}
        </p>
      )}

      <div className="assignment-form-buttons">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export default AssignmentForm
