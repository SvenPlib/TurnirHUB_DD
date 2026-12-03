import { afterEach, describe, expect, it, vi } from 'vitest'
import { changePage, newSearch, normalizeFilters, resetSearch, searchTournaments } from './tournamentSearch'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function mockResponse(data, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status < 400,
    status,
    json: async () => data,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('SK2: filtri in zahtevki pregleda turnirjev', () => {
  it('normalizira samo štiri filtre in ohrani datum ter velikost črk', () => {
    expect(normalizeFilters({
      sport: ' Nogomet ', location: ' ljubl ', date: '2026-12-12', registrationState: 'OPEN', name: 'Ne pošiljaj',
    })).toEqual({ sport: 'Nogomet', location: 'ljubl', date: '2026-12-12', registrationState: 'OPEN' })
  })

  it('pošlje vse štiri filtre, kodira posebne znake in uporabi GET s piškotki', async () => {
    const fetchMock = mockResponse({ tournaments: [], pagination: { page: 2, total: 0, totalPages: 0, pageSize: 20 } })
    await searchTournaments(changePage(newSearch({
      sport: ' Šah & nogomet ', location: ' 100%_A+B\\C? #č ', date: '2026-12-12', registrationState: 'CLOSED',
    }), 2))
    const [url, options] = fetchMock.mock.calls[0]
    const parsed = new URL(url)
    expect(parsed.pathname).toBe('/api/tournaments')
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      sport: 'Šah & nogomet', location: '100%_A+B\\C? #č', date: '2026-12-12', registrationState: 'CLOSED', page: '2',
    })
    expect(options).toMatchObject({ method: 'GET', credentials: 'include' })
    expect(options.body).toBeUndefined()
    expect(parsed.searchParams.getAll('sport')).toHaveLength(1)
  })

  it('prazni vnosi ne omejujejo zahtevka, stanje je ALL in stran 1', async () => {
    const fetchMock = mockResponse({})
    await searchTournaments(newSearch({ sport: '  ', location: ' ', date: '', registrationState: ' ' }))
    expect(Object.fromEntries(new URL(fetchMock.mock.calls[0][0]).searchParams)).toEqual({ registrationState: 'ALL', page: '1' })
  })

  it('neveljavnega datuma ne pretvori v drug dan pred strežniško validacijo', async () => {
    const fetchMock = mockResponse({ error: 'Neveljavni parametri iskanja', fields: { date: 'Neveljaven datum' } }, 400)
    await expect(searchTournaments(newSearch({ date: '2026-02-31' }))).rejects.toMatchObject({ status: 400 })
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('date')).toBe('2026-02-31')
  })
})

describe('SK3–SK4: prehodi strani in ponastavitev', () => {
  it('navigacija ohrani uporabljene filtre in ne spreminja prejšnjega stanja', () => {
    const form = { sport: 'Nogomet', location: 'Ljubl', date: '2026-12-12', registrationState: 'OPEN' }
    const search = newSearch(form)
    form.sport = 'Šah'
    const next = changePage(search, 2)
    expect(next).toEqual({ page: 2, filters: { ...form, sport: 'Nogomet' } })
    expect(search.page).toBe(1)
    expect(changePage(next, 1).filters).toEqual(search.filters)
  })

  it('nova oddaja in ponastavitev vedno začneta na prvi strani', () => {
    const previous = changePage(newSearch({ sport: 'Nogomet', location: 'Ljubl', date: '2026-12-12', registrationState: 'OPEN' }), 3)
    expect(newSearch({ ...previous.filters, sport: 'Šah' }).page).toBe(1)
    expect(resetSearch()).toEqual({ page: 1, filters: { sport: '', location: '', date: '', registrationState: 'ALL' } })
  })

  it.each([
    { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    { page: 3, pageSize: 20, total: 0, totalPages: 0 },
    { page: 3, pageSize: 20, total: 21, totalPages: 2 },
  ])('ohrani prazen odziv in zahtevano stran $page pri total=$total', async (pagination) => {
    const data = { tournaments: [], pagination }
    const fetchMock = mockResponse(data)
    const search = changePage(resetSearch(), pagination.page)
    expect(await searchTournaments(search)).toEqual(data)
    expect(search.page).toBe(pagination.page)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('Napake zahtevkov', () => {
  it.each([400, 401, 403, 500])('ohrani message, status in fields pri HTTP %i', async (status) => {
    const fields = status === 400 ? { date: 'Neveljaven datum' } : {}
    mockResponse({ error: 'Zahteva zavrnjena', fields }, status)
    await expect(searchTournaments(resetSearch())).rejects.toMatchObject({
      message: 'Zahteva zavrnjena', status, fields,
    })
  })

  it('omrežne napake ne zamenja za prazen rezultat', async () => {
    const error = new TypeError('Failed to fetch')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error))
    await expect(searchTournaments(resetSearch())).rejects.toBe(error)
  })
})
