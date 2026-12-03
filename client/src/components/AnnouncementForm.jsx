import { useState } from 'react'

// Form for posting an announcement. Calls onSave(title, body). onSave should throw to show an error.
function AnnouncementForm({ onSave, onCancel }) {
  const [title, setTitle] = useState('')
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
      await onSave(title.trim(), body)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="announcement-form" onSubmit={handleSubmit}>
      <h3>New announcement</h3>

      <label htmlFor="new-announcement-title">Title (optional)</label>
      <input
        id="new-announcement-title"
        value={title}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
      />

      <label htmlFor="new-announcement-body">Message</label>
      <textarea
        id="new-announcement-body"
        rows={4}
        maxLength={5000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />

      {error && (
        <p className="announcements-tab-error" role="alert">
          {error}
        </p>
      )}

      <div className="announcement-form-buttons">
        <button type="submit" disabled={saving}>
          {saving ? 'Posting...' : 'Post'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export default AnnouncementForm
