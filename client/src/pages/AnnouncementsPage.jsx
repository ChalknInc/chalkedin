import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { getAnnouncements, getClass } from '../api/classes.js'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString('en-US',{ month: 'short', day: 'numeric', year: 'numeric' })
}

// Shows one announcement: its title if it has one, who posted it and when, and its message.
function Announcement({ announcement }) {
  const author = announcement.author_display_name || announcement.author_username
  return (
    <article>
      {announcement.title && <h2>{announcement.title}</h2>}
      <p>Posted by {author} on {formatDate(announcement.created_at)}</p>
      <p>{announcement.body}</p>
    </article>
  )
}

// Shows a class's announcements, newest first. Open it at /classes/:classId/announcements.
// Only the class's teacher and its students can see them. The server refuses anyone
// else, and the page shows the server's reason.
function AnnouncementsPage() {
  const { classId } = useParams()
  const [classInfo, setClassInfo] = useState(null)
  const [announcements, setAnnouncements] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  // Loads the class and its announcements.
  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      try {
        const [course, classAnnouncements] = await Promise.all([getClass(classId), getAnnouncements(classId)])
        if (ignore) return
        setClassInfo(course.class)
        setAnnouncements(classAnnouncements)
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [classId])

  // TODO: go to the class page once class pages exist.
  function goBackToClass() {}

  return (
    <main>
      <h1>Announcements</h1>
      <button type="button" onClick={goBackToClass}>Back to class</button>

      {status === 'loading' && <p>Loading announcements...</p>}

      {status === 'error' && <p>{error}</p>}

      {status === 'ready' && (
        <>
          <p>Class: {classInfo.name}</p>
          {announcements.length === 0 && <p>This class has no announcements yet.</p>}
          {announcements.map((announcement) => (
            <Announcement key={announcement.id} announcement={announcement} />
          ))}
        </>
      )}
    </main>
  )
}

export default AnnouncementsPage
