import { useState } from 'react'

function AuthForm({ mode }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  const isSignup = mode === 'signup'

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')

    try {
      const res = await fetch(`/api/auth/${isSignup ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()

      if (!res.ok) {
        setMessage(data.error)
        return
      }
      setMessage(isSignup ? `Account created for ${data.user.username}` : `Logged in as ${data.user.username}`)
      setPassword('')
    } catch {
      setMessage('Could not reach the server')
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>{isSignup ? 'Sign up' : 'Log in'}</h2>
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} required />
      </label>
      <label>
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <button type="submit">{isSignup ? 'Create account' : 'Log in'}</button>
      {message && <p>{message}</p>}
    </form>
  )
}

export default AuthForm
