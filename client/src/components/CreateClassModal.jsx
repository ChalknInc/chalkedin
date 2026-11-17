import { useEffect, useState } from 'react'
import './CreateClassModal.css'

// Pop-up form for creating a class. Submitting doesn't save anything yet.
function CreateClassModal({ onClose }) {
  const [className, setClassName] = useState('')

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
    // TODO: send className to the backend once the create class endpoint exists.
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
            autoFocus
          />

          <div className="create-class-actions">
            <button type="button" className="create-class-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="create-class-button create-class-button-primary">
              Submit
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateClassModal
