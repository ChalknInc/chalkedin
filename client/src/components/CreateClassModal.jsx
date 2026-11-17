import { useEffect, useState } from 'react'
import { createClass } from '../api/classes.js'
import './CreateClassModal.css'

// Pop-up form for creating a class.
// Calls onCreated(newClass) once the server saves it.
function CreateClassModal({ onClose, onCreated }) {
  const [className, setClassName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // Close the pop-up when Escape is pressed.
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = className.trim()
    if (!trimmed) {
      setError('Class name is required')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const newClass = await createClass(trimmed)
      onCreated(newClass)
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <div className="create-class-backdrop" onClick={onClose}>
      <div
        className="create-class-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-class-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="create-class-title">Create a class</h2>

        <form onSubmit={handleSubmit}>
          <label className="create-class-label" htmlFor="class-name">
            Class name
          </label>
          <input
            id="class-name"
            className="create-class-input"
            type="text"
            value={className}
            onChange={(event) => setClassName(event.target.value)}
            disabled={submitting}
            autoFocus
          />

          {error && (
            <p className="create-class-error" role="alert">
              {error}
            </p>
          )}

          <div className="create-class-actions">
            <button type="button" className="create-class-button" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="create-class-button create-class-button-primary"
              disabled={submitting}
            >
              {submitting ? 'Creating...' : 'Submit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateClassModal
