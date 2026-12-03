import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import TournamentList from '../components/TournamentList'
import { changePage, newSearch, resetSearch, searchTournaments } from '../tournamentSearch'

export default function Tournaments() {
  const [form, setForm] = useState(() => resetSearch().filters)
  const [search, setSearch] = useState(resetSearch)
  const [response, setResponse] = useState(null)
  const location = useLocation()

  useEffect(() => {
    let active = true
    searchTournaments(search).then(
      (data) => { if (active) setResponse({ search, data }) },
      (error) => { if (active) setResponse({ search, error }) },
    )
    return () => { active = false }
  }, [search])

  // Rezultat pripada konkretni zahtevi; ob novi zahtevi se prejšnji takoj skrije.
  const current = response?.search === search ? response : null
  if (current?.error?.status === 401) {
    return <Navigate to="/prijava" replace state={{ from: location, sessionExpired: true }} />
  }

  function reset() {
    const next = resetSearch()
    setForm(next.filters)
    setSearch(next)
  }

  return <TournamentList
    form={form}
    onChange={(name, value) => setForm((previous) => ({ ...previous, [name]: value }))}
    onSearch={(event) => { event.preventDefault(); setSearch(newSearch(form)) }}
    onReset={reset}
    onPage={(page) => setSearch(changePage(search, page))}
    loading={!current}
    error={current?.error}
    data={current?.data}
  />
}
