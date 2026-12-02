import { useState } from 'react'
import { updateMyProfile } from '../api/auth.js'

function EditProfileForm({ profile, onSaved, onCancel }) {
  const [values, setValues] = useState({
    display_name: profile.display_name ?? '',
    pronouns: profile.pronouns ?? '',
    school: profile.school ?? '',
    bio: profile.bio ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const changed = {}
  for (const key of Object.keys(values)) {
    if (values[key] !== (profile[key] ?? '')) {
      changed[key] = values[key]
    }
  }
  const hasChanges = Object.keys(changed).length > 0

  function handleChange(event) {
    setValues({ ...values, [event.target.name]: event.target.value })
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
    <form onSubmit={handleSubmit}>
      {error && <p role="alert">{error}</p>}
      <label htmlFor="profile-display-name">Display name</label>
      <input id="profile-display-name" name="display_name" maxLength={100} value={values.display_name} onChange={handleChange} />
      <label htmlFor="profile-pronouns">Pronouns</label>
      <input id="profile-pronouns" name="pronouns" maxLength={30} value={values.pronouns} onChange={handleChange} />
      <label htmlFor="profile-school">School</label>
      <input id="profile-school" name="school" maxLength={100} value={values.school} onChange={handleChange} />
      <label htmlFor="profile-bio">Bio</label>
      <textarea id="profile-bio" name="bio" maxLength={1000} value={values.bio} onChange={handleChange} />
      <button type="submit" disabled={!hasChanges || saving}>Save</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}

export default EditProfileForm
