import { useEffect, useState } from 'react'

function App() {
  const [serverStatus, setServerStatus] = useState('checking...')
  const [databaseStatus, setDatabaseStatus] = useState('checking...')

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
    </main>
  )
}

export default App
