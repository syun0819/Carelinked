export async function caseRequest(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`/case-api${path}`, {
      method,
      signal,
      headers: {
        ...(method === 'GET' ? {} : { 'X-Carelinked-Request': 'my-list' }),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Could not reach My List. Please try again.')
  }

  if (response.status === 202 || response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const error = new Error(data?.detail || 'Could not complete the request. Please try again.')
    error.status = response.status
    if (response.status === 429) {
      const delay = Number(response.headers.get('Retry-After')) || 60
      error.message = `Too many attempts. Try again in ${delay} ${delay === 1 ? 'second' : 'seconds'}.`
    }
    throw error
  }
  return data
}

export const contactStatuses = {
  to_contact: 'To contact',
  awaiting_reply: 'Awaiting reply',
  replied: 'Replied',
}
