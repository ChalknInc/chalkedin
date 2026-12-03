import { useState } from 'react'

// Form for posting anonymous feedback. Calls onSave(body). onSave should throw to show an error.
function FeedbackForm({ onSave, onCancel }) {
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!body.trim()) {
      setError('Message is required.')
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSave(body)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="feedback-form" onSubmit={handleSubmit}>
      <h3>New feedback</h3>
      <p>Your name is not shown to anyone, including your teacher.</p>

      <label htmlFor="new-feedback-body">Message</label>
      <textarea
        id="new-feedback-body"
        rows={4}
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />

      {error && (
        <p className="feedback-tab-error" role="alert">
          {error}
        </p>
      )}

      <div className="feedback-form-buttons">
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

export default FeedbackForm
