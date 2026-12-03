import { useEffect, useState } from 'react'
import { createAnnouncement, getAnnouncements } from '../api/classes.js'
import AnnouncementForm from './AnnouncementForm.jsx'
import './AnnouncementsTab.css'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// The Announcements tab: the class's announcements, newest first.
// Teachers also get a "New announcement" button that opens a form to post one.
function AnnouncementsTab({ classId, isTeacher }) {
  const [announcements, setAnnouncements] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let ignore = false // stops state updates if the tab closes mid-request

    getAnnouncements(classId)
      .then((loaded) => {
        if (ignore) return
        setAnnouncements(loaded)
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

  // Posts the announcement, closes the form, then reloads the list so it shows at the top.
  async function handleCreate(title, body) {
    await createAnnouncement(classId, title, body)
    setCreating(false)
    setAnnouncements(await getAnnouncements(classId))
  }

  if (status === 'loading') return <p>Loading announcements...</p>
  if (status === 'error') return <p className="announcements-tab-error">{error}</p>

  return (
    <div className="announcements-tab">
      {isTeacher &&
        (creating ? (
          <AnnouncementForm onSave={handleCreate} onCancel={() => setCreating(false)} />
        ) : (
          <button type="button" className="announcements-tab-new" onClick={() => setCreating(true)}>
            New announcement
          </button>
        ))}

      {announcements.length === 0 && <p>This class has no announcements yet.</p>}
      {announcements.map((announcement) => (
        <article key={announcement.id}>
          {announcement.title && <h3>{announcement.title}</h3>}
          <p>
            Posted by {announcement.author_display_name || announcement.author_username} on{' '}
            {formatDate(announcement.created_at)}
          </p>
          <p className="announcements-tab-body">{announcement.body}</p>
        </article>
      ))}
    </div>
  )
}

export default AnnouncementsTab
