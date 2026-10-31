import { useEffect, useState } from 'react'
import AuthForm from './components/AuthForm.jsx'

function App() {
  const [serverStatus, setServerStatus] = useState('checking...')
  const [databaseStatus, setDatabaseStatus] = useState('checking...')
  const [authMode, setAuthMode] = useState('login')
  const [user, setUser] = useState(null)
  const [checkingLogin, setCheckingLogin] = useState(true)

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setServerStatus(data.status)
        setDatabaseStatus(data.database)
      })
      .catch(() => {
        setServerStatus('unreachable')
        setDatabaseStatus('unknown')
      })

    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingLogin(false))
  }, [])

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setUser(null)
  }

  return (
    <main>
      <h1>ChalkedIn</h1>
      <p>Server: {serverStatus}</p>
      <p>Database: {databaseStatus}</p>

      {checkingLogin ? null : user ? (
        <div>
          <p>Logged in as {user.username}</p>
          <button onClick={handleLogout}>Log out</button>
        </div>
      ) : (
        <>
          <div>
            <button onClick={() => setAuthMode('login')} disabled={authMode === 'login'}>
              Log in
            </button>
            <button onClick={() => setAuthMode('signup')} disabled={authMode === 'signup'}>
              Sign up
            </button>
          </div>
          <AuthForm key={authMode} mode={authMode} onAuthenticated={setUser} />
        </>
      )}
    </main>
  )
}

export default App
