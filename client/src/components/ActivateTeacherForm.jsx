import { useState } from 'react'
import { activateTeacher } from '../api/teacher.js'
import './ActivateTeacherForm.css'

// Box where an inactive teacher enters the one-time activation key.
// Calls onActivated(updatedUser) when the key is accepted.
function ActivateTeacherForm({ onActivated }) {
  const [key, setKey] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = key.trim()
    if (!trimmed) {
      setError('Please enter an activation key.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const user = await activateTeacher(trimmed)
      onActivated(user)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="activate-form" onSubmit={handleSubmit}>
      <h2>Activate your teacher account</h2>
      <p className="activate-form-help">
        Your account has student access only. Enter the activation key from your
        administrator to unlock teacher features. Keys are single-use and expire
        after 24 hours.
      </p>

      <label className="activate-form-label" htmlFor="activation-key">
        Activation key
      </label>
      <div className="activate-form-row">
        <input
          id="activation-key"
          className="activate-form-input"
          type="text"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          disabled={submitting}
        />
        <button className="activate-form-button" type="submit" disabled={submitting}>
          {submitting ? 'Activating...' : 'Activate'}
        </button>
      </div>

      {error && (
        <p className="activate-form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

export default ActivateTeacherForm