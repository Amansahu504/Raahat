import React, { useEffect, useState } from 'react'
import { getHealth } from '../../services/api'

export default function Home() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    getHealth()
      .then(setStatus)
      .catch(err => setError(err.message))
  }, [])

  return (
    <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1>Raahat Client</h1>
      <p>Backend health status:</p>
      {!status && !error && <p>Loading...</p>}
      {error && <pre style={{ color: 'crimson' }}>{error}</pre>}
      {status && (
        <pre style={{ background: '#f5f5f5', padding: 12, borderRadius: 8 }}>
{JSON.stringify(status, null, 2)}
        </pre>
      )}
    </div>
  )
}


