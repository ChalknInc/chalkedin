import { useEffect, useState } from 'react'
import AuthForm from './components/AuthForm.jsx'

function App() {
  const [serverStatus, setServerStatus] = useState('checking...')
  const [databaseStatus, setDatabaseStatus] = useState('checking...')
  const [authMode, setAuthMode] = useState('login')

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
  }, [])

  return (
    <main>
      <h1>ChalkedIn</h1>
      <p>Server: {serverStatus}</p>
      <p>Database: {databaseStatus}</p>

      <div>
        <button onClick={() => setAuthMode('login')} disabled={authMode === 'login'}>
          Log in
        </button>
        <button onClick={() => setAuthMode('signup')} disabled={authMode === 'signup'}>
          Sign up
        </button>
      </div>

      <AuthForm key={authMode} mode={authMode} />
    </main>
  )
}

export default App
