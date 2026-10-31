import { useEffect, useState } from 'react'

function App() {
  const [serverStatus, setServerStatus] = useState('checking...')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setServerStatus(data.status))
      .catch(() => setServerStatus('unreachable'))
  }, [])

  return (
    <main>
      <h1>ChalkedIn</h1>
      <p>Server: {serverStatus}</p>
    </main>
  )
}

export default App
