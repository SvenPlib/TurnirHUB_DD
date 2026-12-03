const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

// Datotečni odgovor potrebuje ločen odjemalec; api() ostaja JSON odjemalec.
export async function exportCalendar() {
  let response
  try {
    response = await fetch(`${API_URL}/api/teams/calendar.ics`, {
      method: 'GET', credentials: 'include', headers: { Accept: 'text/calendar' },
    })
  } catch {
    throw new Error('Povezava s strežnikom ni uspela. Poskusite znova.')
  }

  if (response.status === 204) return false
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const fallback = response.status === 401 ? 'Za izvoz je potrebna prijava.'
      : response.status === 403 ? 'Nimate dovoljenja za izvoz koledarja.'
        : 'Napaka na strežniku pri izvozu koledarja.'
    const error = new Error(data?.error || fallback)
    error.status = response.status
    error.fields = data?.fields || {}
    throw error
  }
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  if (response.status !== 200 || type !== 'text/calendar') {
    throw new Error('Strežnik ni vrnil koledarske datoteke.')
  }

  let blob
  try {
    blob = await response.blob()
  } catch {
    throw new Error('Koledarske datoteke ni mogoče prebrati. Poskusite znova.')
  }

  let url
  let link
  try {
    url = URL.createObjectURL(blob)
    link = document.createElement('a')
    link.href = url
    link.download = 'turnirhub-tekme.ics'
    document.body.appendChild(link)
    link.click()
  } catch {
    throw new Error('Koledarske datoteke ni mogoče shraniti. Poskusite znova.')
  } finally {
    link?.remove()
    // Brskalniku pustimo, da začne prenos, preden sprostimo URL.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  return true
}
