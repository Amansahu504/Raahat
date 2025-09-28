export const API_BASE = 'http://localhost:5000/api'

export async function getHealth() {
  const res = await fetch(`${API_BASE}/health`)
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`)
  return res.json()
}

export async function loginApi(credentials) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
  const data = await res.json()
  if (!res.ok || data.success === false) {
    const message = data?.message || 'Login failed'
    throw new Error(message)
  }
  return data.data
}

export async function registerApi(payload) {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json()
  if (!res.ok || data.success === false) {
    const message = data?.message || 'Registration failed'
    throw new Error(message)
  }
  return data.data
}



