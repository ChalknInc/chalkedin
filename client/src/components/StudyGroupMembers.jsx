import { useEffect, useState } from 'react'
import { addStudyGroupMember, getStudyGroup, removeStudyGroupMember } from '../api/studyGroups.js'

// The members of one study group, in the order they joined. Loads when it's shown.
// Teachers also add students to the group by username and remove them; onChanged() is called
// after each change.
function StudyGroupMembers({ classId, groupId, isTeacher, reloadKey, onChanged }) {
  const [members, setMembers] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  const [username, setUsername] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [removeError, setRemoveError] = useState('')

  useEffect(() => {
    let ignore = false // stops state updates if the list closes mid-request

    getStudyGroup(classId, groupId)
      .then((group) => {
        if (ignore) return
        setMembers(group.members)
        setStatus('ready')
      })
      .catch((err) => {
        if (ignore) return
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      })

    return () => {
      ignore = true
    }
  }, [classId, groupId, reloadKey])

  async function handleAdd(event) {
    event.preventDefault()
    const trimmed = username.trim()
    setAddError('')
    if (!trimmed) {
      setAddError('Enter a username.')
      return
    }

    setAdding(true)
    try {
      // The server answers 404 when no student in the class has that username, and 409 when
      // they're already in the group or it's full. Those land in the catch below.
      await addStudyGroupMember(classId, groupId, trimmed)
      setUsername('')
      onChanged()
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  // Takes the student out of the group. The server deletes a student-made group once it's empty;
  // a group the teacher made stays, so they can add other students to it.
  async function handleRemove(member) {
    setRemoveError('')
    try {
      await removeStudyGroupMember(classId, groupId, member.id)
      onChanged()
    } catch (err) {
      setRemoveError(err.message)
    }
  }

  if (status === 'loading') return <p>Loading members...</p>
  if (status === 'error') return <p className="study-groups-tab-error">{error}</p>

  return (
    <section className="study-group-members" aria-label="Members">
      {members.length === 0 ? (
        <p className="study-group-note">No members yet.</p>
      ) : (
        <ul>
          {members.map((member) => (
            <li key={member.id}>
              {member.display_name ? `${member.display_name} (${member.username})` : member.username}
              {isTeacher && (
                <button
                  type="button"
                  className="study-group-remove"
                  aria-label={`Remove ${member.username}`}
                  onClick={() => handleRemove(member)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {removeError && (
        <p className="study-groups-tab-error" role="alert">
          {removeError}
        </p>
      )}

      {isTeacher && (
        <form className="study-group-add" onSubmit={handleAdd}>
          <label htmlFor={`add-member-${groupId}`}>Add a student by username</label>
          <div className="study-group-add-row">
            <input
              id={`add-member-${groupId}`}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
              disabled={adding}
            />
            <button type="submit" disabled={adding}>
              {adding ? 'Adding...' : 'Add to group'}
            </button>
          </div>
          {addError && (
            <p className="study-groups-tab-error" role="alert">
              {addError}
            </p>
          )}
        </form>
      )}
    </section>
  )
}

export default StudyGroupMembers
