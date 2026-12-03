import { useEffect, useState } from 'react'
import { createFeedback, getFeedback } from '../api/classes.js'
import FeedbackForm from './FeedbackForm.jsx'
import './FeedbackTab.css'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// The Feedback tab: an anonymous board where students post feedback for the teacher, newest first.
// Students get a "New feedback" button that opens a form to post one. Teachers only read.
function FeedbackTab({ classId, isTeacher }) {
  const [posts, setPosts] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let ignore = false // stops state updates if the tab closes mid-request

    getFeedback(classId)
      .then((loaded) => {
        if (ignore) return
        setPosts(loaded)
        setStatus('ready')
      })
      .catch((err) => {
        if (ignore) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      })

    return () => {
      ignore = true
    }
  }, [classId])

  // Posts the feedback, closes the form, then reloads the list so it shows at the top.
  async function handleCreate(body) {
    await createFeedback(classId, body)
    setCreating(false)
    setPosts(await getFeedback(classId))
  }

  if (status === 'loading') return <p>Loading feedback...</p>
  if (status === 'error') return <p className="feedback-tab-error">{error}</p>

  return (
    <div className="feedback-tab">
      {!isTeacher &&
        (creating ? (
          <FeedbackForm onSave={handleCreate} onCancel={() => setCreating(false)} />
        ) : (
          <button type="button" className="feedback-tab-new" onClick={() => setCreating(true)}>
            New feedback
          </button>
        ))}

      {posts.length === 0 && <p>No feedback yet.</p>}
      {posts.map((post) => (
        <article key={post.id} className="feedback-post">
          <p>
            Posted on {formatDate(post.created_at)}
          </p>
          <p>{post.body}</p>
        </article>
      ))}
    </div>
  )
}

export default FeedbackTab
