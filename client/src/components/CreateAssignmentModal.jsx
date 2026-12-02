import { useEffect, useState } from 'react'
import './CreateAssignmentModal.css'

// Pop-up form for creating an assignment in a class.
// For now it only collects the assignment name and makes no backend call:
// Submit checks the name and calls onSubmit(name), Cancel calls onClose().
function CreateAssignmentModal({ onClose, onSubmit }) {
  const [assignmentName, setAssignmentName] = useState('')
  const [error, setError] = useState('')

  // Close the pop-up when Escape is pressed.
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSubmit(event) {
    event.preventDefault()
    const trimmed = assignmentName.trim()
    if (!trimmed) {
      setError('Assignment name is required')
      return
    }
    onSubmit(trimmed)
  }

  return (
    <div className="create-assignment-backdrop" onClick={onClose}>
      <div
        className="create-assignment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-assignment-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="create-assignment-title">Create an assignment</h2>

        <form onSubmit={handleSubmit}>
          <label className="create-assignment-label" htmlFor="assignment-name">
            Assignment name
          </label>
          <input
            id="assignment-name"
            className="create-assignment-input"
            type="text"
            value={assignmentName}
            onChange={(event) => setAssignmentName(event.target.value)}
            autoFocus
          />

          {error && (
            <p className="create-assignment-error" role="alert">
              {error}
            </p>
          )}

          <div className="create-assignment-actions">
            <button type="button" className="create-assignment-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="create-assignment-button create-assignment-button-primary">
              Submit
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateAssignmentModal
