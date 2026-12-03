import { api } from './api'

export function normalizeFilters(filters = {}) {
  return {
    sport: (filters.sport || '').trim(),
    location: (filters.location || '').trim(),
    date: (filters.date || '').trim(),
    registrationState: (filters.registrationState || '').trim() || 'ALL',
  }
}

export function newSearch(filters) {
  return { filters: normalizeFilters(filters), page: 1 }
}

export function resetSearch() {
  return newSearch()
}

export function changePage(search, page) {
  return { ...search, page }
}

export function searchTournaments({ filters, page }) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(normalizeFilters(filters))) {
    if (value) params.set(key, value)
  }
  params.set('page', String(page))
  return api(`/api/tournaments?${params}`)
}
