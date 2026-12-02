import { useState } from 'react'
import { joinClass } from '../api/classes.js'
import './JoinClassForm.css'

// Box on the student dashboard for joining a class with the code the teacher shares.
// Calls onJoined(course) with { id, name } once the student is in the class.
function JoinClassForm({ onJoined }) {
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = code.trim()
    setMessage('')
    setError('')
    if (!trimmed) {
      setError('Enter a join code.')
      return
    }

    setJoining(true)
    try {
      const course = await joinClass(trimmed)
      setMessage(`You joined ${course.name}.`)
      setCode('')
      onJoined(course)
    } catch (err) {
      setError(err.message)
    } finally {
      setJoining(false)
    }
  }

  return (
    <form className="join-class-form" onSubmit={handleSubmit}>
      <h2>Join a class</h2>
      <label htmlFor="join-code">Join code</label>
      <div className="join-class-form-row">
        <input
          id="join-code"
          value={code}
          onChange={(event) => setCode(event.target.value.trim())}
          placeholder="e.g. A1B2C3D4"
          maxLength={8}
          autoComplete="off"
          spellCheck={false}
          disabled={joining}
        />
        <button type="submit" disabled={joining}>
          {joining ? 'Joining...' : 'Join'}
        </button>
      </div>
      {message && (
        <p className="join-class-form-success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="join-class-form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

export default JoinClassForm
