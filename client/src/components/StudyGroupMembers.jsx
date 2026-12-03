import { useEffect, useState } from 'react'
import { getStudyGroup } from '../api/studyGroups.js'

// The members of one study group, in the order they joined. Loads when it's shown.
function StudyGroupMembers({ classId, groupId, reloadKey }) {
  const [members, setMembers] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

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
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default StudyGroupMembers
