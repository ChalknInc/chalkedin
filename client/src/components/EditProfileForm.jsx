import { useState } from 'react'
import { updateMyProfile } from '../api/auth.js'

// The fields the form edits, with the same maximum lengths the server allows.
// Grade is left out on purpose: profiles don't show it.
const EDITABLE_FIELDS = [
  { key: 'display_name', label: 'Display name', maxLength: 100 },
  { key: 'pronouns', label: 'Pronouns', maxLength: 30 },
  { key: 'school', label: 'School', maxLength: 100 },
  { key: 'bio', label: 'Bio', maxLength: 1000, multiline: true },
]

// Starts the form with the saved values, using "" for empty fields.
function initialValues(profile) {
  return Object.fromEntries(EDITABLE_FIELDS.map(({ key }) => [key, profile[key] ?? '']))
}

// Form for editing your own profile. Only the fields you changed are sent, so a save
// never overwrites fields you didn't touch. Clearing a field sends "", which empties it.
// Calls onSaved(changedFields) after a successful save, and onCancel() when cancelled.
function EditProfileForm({ profile, onSaved, onCancel, cancelLabel = 'Cancel' }) {
  const [values, setValues] = useState(() => initialValues(profile))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const changed = Object.fromEntries(
    EDITABLE_FIELDS.filter(({ key }) => values[key] !== (profile[key] ?? '')).map(({ key }) => [key, values[key]]),
  )
  const hasChanges = Object.keys(changed).length > 0

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await updateMyProfile(changed)
      onSaved(changed)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="edit-profile-form" onSubmit={handleSubmit}>
      {error && <p className="profile-page-error" role="alert">{error}</p>}

      {EDITABLE_FIELDS.map(({ key, label, maxLength, multiline }) => {
        const Input = multiline ? 'textarea' : 'input'
        return (
          <div className="edit-profile-field" key={key}>
            <label htmlFor={`profile-${key}`}>{label}</label>
            <Input
              id={`profile-${key}`}
              name={key}
              maxLength={maxLength}
              value={values[key]}
              onChange={handleChange}
            />
          </div>
        )
      })}

      <div className="edit-profile-actions">
        <button type="submit" className="profile-page-button" disabled={!hasChanges || saving}>
          Save
        </button>
        <button type="button" className="profile-page-button" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </form>
  )
}

export default EditProfileForm
