import { useEffect, useState } from 'react'
import { createStudyGroup, getStudyGroups } from '../api/studyGroups.js'
import StudyGroupForm from './StudyGroupForm.jsx'
import './StudyGroupsTab.css'

// "1 member", "3 members", or "3 of 5 members" when the group has a size limit.
function memberCountText(group) {
  if (group.max_members !== null) return `${group.member_count} of ${group.max_members} members`
  return `${group.member_count} ${group.member_count === 1 ? 'member' : 'members'}`
}

// The Study groups tab: the class's study groups, newest first, for students and the teacher.
// Anyone in the class can make a group.
function StudyGroupsTab({ classId, isTeacher }) {
  const [groups, setGroups] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Goes up by one after a change, so the list loads again.
  const [reloadCount, setReloadCount] = useState(0)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let ignore = false // stops state updates if the tab closes mid-request

    getStudyGroups(classId)
      .then((list) => {
        if (ignore) return
        setGroups(list)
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
  }, [classId, reloadCount])

  function reload() {
    setReloadCount((count) => count + 1)
  }

  // Makes the group, closes the form and reloads the list so the new group shows at the top.
  async function handleCreate(fields) {
    await createStudyGroup(classId, fields)
    setCreating(false)
    reload()
  }

  if (status === 'loading') return <p>Loading study groups...</p>
  if (status === 'error') return <p className="study-groups-tab-error">{error}</p>

  return (
    <div className="study-groups-tab">
      {creating ? (
        <StudyGroupForm isTeacher={isTeacher} onSave={handleCreate} onCancel={() => setCreating(false)} />
      ) : (
        <button type="button" className="study-groups-tab-new" onClick={() => setCreating(true)}>
          New study group
        </button>
      )}

      {groups.length === 0 && <p className="study-groups-tab-empty">No study groups yet.</p>}

      {groups.map((group) => (
        <article key={group.id} className="study-group-card" aria-label={group.name}>
          <header className="study-group-card-header">
            <h3>{group.name}</h3>
            {group.teacher_made && <span className="study-group-badge">Teacher’s group</span>}
            {group.is_member && <span className="study-group-badge">You’re in this group</span>}
          </header>
          {group.description && <p className="study-group-description">{group.description}</p>}
          <p className="study-group-meta">
            {memberCountText(group)}
            {group.is_full && ' (full)'} · Made by {group.owner_display_name || group.owner_username}
          </p>
        </article>
      ))}
    </div>
  )
}

export default StudyGroupsTab
