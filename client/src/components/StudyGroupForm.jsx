import { useState } from 'react'

// Form for making a study group. Calls onSave({ name, description, max_members }); onSave should
// throw to show an error. Max members is optional: left blank, the group has no size limit.
// `isTeacher` adds a note that students can't join or leave a group the teacher makes.
function StudyGroupForm({ isTeacher, onSave, onCancel }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [maxMembers, setMaxMembers] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!name.trim()) {
      setError('Name is required.')
      return
    }
    let limit = null
    if (maxMembers.trim()) {
      limit = Number(maxMembers)
      if (!Number.isInteger(limit) || limit < 2 || limit > 50) {
        setError('Max members must be a whole number from 2 to 50, or blank for no limit.')
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      await onSave({ name: name.trim(), description: description.trim(), max_members: limit })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="study-group-form" onSubmit={handleSubmit} noValidate>
      <h3>New study group</h3>
      {isTeacher && (
        <p className="study-group-note">Students can’t join or leave a group you make. You add them yourself.</p>
      )}

      <label htmlFor="study-group-name">Name</label>
      <input id="study-group-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />

      <label htmlFor="study-group-description">Description (optional)</label>
      <textarea
        id="study-group-description"
        rows={3}
        maxLength={500}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />

      <label htmlFor="study-group-max-members">Max members (optional)</label>
      <input
        id="study-group-max-members"
        type="number"
        min={2}
        max={50}
        value={maxMembers}
        onChange={(event) => setMaxMembers(event.target.value)}
      />

      {error && (
        <p className="study-groups-tab-error" role="alert">
          {error}
        </p>
      )}

      <div className="study-group-form-buttons">
        <button type="submit" disabled={saving}>
          {saving ? 'Creating...' : 'Create'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export default StudyGroupForm
