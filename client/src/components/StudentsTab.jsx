import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { addStudent, getStudents, searchStudents } from '../api/classes.js'
import './StudentsTab.css'

// How long to wait after the last keystroke before searching, so typing doesn't send a request per letter.
const SEARCH_DELAY_MS = 300

// Teacher-only tab: add students by username and search the class roster.
function StudentsTab({ classId }) {
  const [students, setStudents] = useState([])
  const [query, setQuery] = useState('')
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Goes up by one after adding a student, so the roster loads again.
  const [reloadCount, setReloadCount] = useState(0)

  const [username, setUsername] = useState('')
  const [adding, setAdding] = useState(false)
  const [addMessage, setAddMessage] = useState('')
  const [addError, setAddError] = useState('')

  // Loads the whole roster, or the search results when there's a query.
  useEffect(() => {
    let ignore = false
    const trimmed = query.trim()

    const timer = setTimeout(
      async () => {
        try {
          const list = trimmed ? await searchStudents(classId, trimmed) : await getStudents(classId)
          if (ignore) return
          setStudents(list)
          setStatus('ready')
        } catch (err) {
          if (ignore) return
          setError(err.message)
          setStatus('error')
        }
      },
      trimmed ? SEARCH_DELAY_MS : 0,
    )

    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [classId, query, reloadCount])

  async function handleAdd(event) {
    event.preventDefault()
    const trimmed = username.trim()
    setAddMessage('')
    setAddError('')
    if (!trimmed) {
      setAddError('Enter a username.')
      return
    }

    setAdding(true)
    try {
      // The server answers 404 when no student has that username, which lands in the catch below.
      await addStudent(classId, trimmed)
      setAddMessage(`Added ${trimmed}.`)
      setUsername('')
      setReloadCount((count) => count + 1)
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="students-tab">
      <form className="students-tab-add" onSubmit={handleAdd}>
        <label htmlFor="add-student-username">Add a student by username</label>
        <div className="students-tab-row">
          <input
            id="add-student-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
            disabled={adding}
          />
          <button type="submit" disabled={adding}>
            {adding ? 'Adding...' : 'Add student'}
          </button>
        </div>
        {addMessage && (
          <p className="students-tab-success" role="status">
            {addMessage}
          </p>
        )}
        {addError && (
          <p className="students-tab-error" role="alert">
            {addError}
          </p>
        )}
      </form>

      <label htmlFor="search-students">Search the roster</label>
      <input
        id="search-students"
        type="search"
        className="students-tab-search"
        placeholder="Username or name"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {status === 'loading' && <p>Loading students...</p>}
      {status === 'error' && <p className="students-tab-error">{error}</p>}
      {status === 'ready' && students.length === 0 && (
        <p className="students-tab-empty">
          {query.trim() ? 'No students match your search.' : 'No students in this class yet.'}
        </p>
      )}
      {status === 'ready' && students.length > 0 && (
        <table className="students-tab-table">
          <thead>
            <tr>
              <th scope="col">Username</th>
              <th scope="col">Name</th>
              <th scope="col">Joined</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <tr key={student.id}>
                <td>
                  <Link to={`/profile/${student.id}`}>{student.username}</Link>
                </td>
                <td>{student.display_name || '-'}</td>
                <td>{new Date(student.enrolled_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export default StudentsTab
