import { useEffect, useState } from 'react'
import { getCurrentUser } from '../api/auth.js'
import {
  createStudyGroup,
  deleteStudyGroup,
  getStudyGroups,
  joinStudyGroup,
  leaveStudyGroup,
} from '../api/studyGroups.js'
import StudyGroupForm from './StudyGroupForm.jsx'
import StudyGroupMembers from './StudyGroupMembers.jsx'
import './StudyGroupsTab.css'

// "1 member", "3 members", or "3 of 5 members" when the group has a size limit.
function memberCountText(group) {
  if (group.max_members !== null) return `${group.member_count} of ${group.max_members} members`
  return `${group.member_count} ${group.member_count === 1 ? 'member' : 'members'}`
}

// The Study groups tab: the class's study groups, newest first, for students and the teacher.
// Anyone in the class can make a group. Students join and leave groups, except the teacher's
// groups, which only the teacher adds students to. A group's owner and the teacher can delete it.
function StudyGroupsTab({ classId, isTeacher }) {
  const [groups, setGroups] = useState([])
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // Goes up by one after a change, so the list loads again.
  const [reloadCount, setReloadCount] = useState(0)
  const [creating, setCreating] = useState(false)
  // What the last join or leave did, or why it failed. Shown above the list.
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  // The group whose members are showing, or null. One at a time.
  const [openGroupId, setOpenGroupId] = useState(null)
  // The group waiting for a second click on "Yes, delete".
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  // The logged-in user's username, to tell which groups they own. The group list says who owns
  // each group by username, not id. Null until it loads, and then only the teacher sees Delete.
  const [myUsername, setMyUsername] = useState(null)

  useEffect(() => {
    let ignore = false
    getCurrentUser()
      .then((me) => {
        if (!ignore) setMyUsername(me?.username ?? null)
      })
      .catch(() => {})
    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    let ignore = false // stops state updates if the tab closes mid-request

    getStudyGroups(classId)
      .then((list) => {
        if (ignore) return
        setGroups(list)
        setStatus('ready')
        // A group that's gone (deleted, or emptied and so deleted) can't stay open or waiting
        // for "Yes, delete": if it ever shows again, it starts closed.
        const stillThere = (id) => list.some((group) => group.id === id)
        setOpenGroupId((id) => (stillThere(id) ? id : null))
        setConfirmDeleteId((id) => (stillThere(id) ? id : null))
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
    setMessage('')
    setActionError('')
    reload()
  }

  // Runs one change to a group, then reloads the list. On success it shows messageFor(result);
  // on failure, the server's reason (for example, the group filled up). It reloads after a
  // failure too, since the group probably changed: it filled up, or someone deleted it.
  async function runAction(action, messageFor) {
    setMessage('')
    setActionError('')
    try {
      const result = await action()
      setMessage(messageFor(result))
      reload()
    } catch (err) {
      setActionError(err instanceof TypeError ? 'Could not reach the server' : err.message)
      reload()
    }
  }

  function handleJoin(group) {
    return runAction(() => joinStudyGroup(classId, group.id), () => `You joined ${group.name}.`)
  }

  // The server deletes a student-made group when its last member leaves.
  function handleLeave(group) {
    return runAction(
      () => leaveStudyGroup(classId, group.id),
      (result) =>
        result.group_deleted
          ? `You left ${group.name}. It was deleted because no one was left in it.`
          : `You left ${group.name}.`,
    )
  }

  function handleDelete(group) {
    setConfirmDeleteId(null)
    return runAction(() => deleteStudyGroup(classId, group.id), () => `Deleted ${group.name}.`)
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

      {message && (
        <p className="study-groups-tab-success" role="status">
          {message}
        </p>
      )}
      {actionError && (
        <p className="study-groups-tab-error" role="alert">
          {actionError}
        </p>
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

          <div className="study-group-card-buttons">
            <button
              type="button"
              aria-expanded={openGroupId === group.id}
              onClick={() => setOpenGroupId(openGroupId === group.id ? null : group.id)}
            >
              {openGroupId === group.id ? 'Hide members' : 'Show members'}
            </button>
            {!isTeacher &&
              (group.teacher_made ? (
                <span className="study-group-note">Your teacher adds students to this group.</span>
              ) : group.is_member ? (
                <button type="button" onClick={() => handleLeave(group)}>
                  Leave
                </button>
              ) : (
                <button type="button" onClick={() => handleJoin(group)} disabled={group.is_full}>
                  {group.is_full ? 'Full' : 'Join'}
                </button>
              ))}
            {(isTeacher || group.owner_username === myUsername) &&
              (confirmDeleteId === group.id ? (
                <>
                  <span>Delete this group?</span>
                  <button type="button" onClick={() => handleDelete(group)}>
                    Yes, delete
                  </button>
                  <button type="button" onClick={() => setConfirmDeleteId(null)}>
                    No
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmDeleteId(group.id)}>
                  Delete group
                </button>
              ))}
          </div>

          {openGroupId === group.id && (
            <StudyGroupMembers
              classId={classId}
              groupId={group.id}
              isTeacher={isTeacher}
              reloadKey={reloadCount}
              onChanged={reload}
            />
          )}
        </article>
      ))}
    </div>
  )
}

export default StudyGroupsTab
