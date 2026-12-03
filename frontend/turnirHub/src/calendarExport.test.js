import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportCalendar } from './calendarExport'

describe('US-15: avtenticiran prenos koledarja', () => {
  let link
  let createObjectURL
  let revokeObjectURL
  let createElement

  beforeEach(() => {
    vi.useFakeTimers()
    link = { click: vi.fn(), remove: vi.fn() }
    createElement = vi.fn().mockReturnValue(link)
    createObjectURL = vi.fn().mockReturnValue('blob:test-calendar')
    revokeObjectURL = vi.fn()
    vi.stubGlobal('document', { createElement, body: { appendChild: vi.fn() } })
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function response(overrides = {}) {
    return {
      ok: true, status: 200,
      headers: new Headers({ 'Content-Type': 'text/calendar; charset=utf-8' }),
      blob: vi.fn().mockResolvedValue(new Blob(['BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'], { type: 'text/calendar' })),
      json: vi.fn().mockResolvedValue({}), ...overrides,
    }
  }

  function fetchResponse(result) {
    const fetch = vi.fn().mockResolvedValue(result)
    vi.stubGlobal('fetch', fetch)
    return fetch
  }

  function noDownload() {
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(createElement).not.toHaveBeenCalled()
    expect(link.click).not.toHaveBeenCalled()
  }

  it('200 prenese prejeti Blob z ustreznim imenom in počisti vire po kliku', async () => {
    const result = response()
    const fetch = fetchResponse(result)
    expect(await exportCalendar()).toBe(true)
    expect(fetch).toHaveBeenCalledWith(
      `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/teams/calendar.ics`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'text/calendar' } },
    )
    expect(createObjectURL).toHaveBeenCalledWith(await result.blob.mock.results[0].value)
    expect(link.download).toBe('turnirhub-tekme.ics')
    expect(link.href).toBe('blob:test-calendar')
    expect(document.body.appendChild).toHaveBeenCalledWith(link)
    expect(link.click).toHaveBeenCalledOnce()
    expect(link.remove).toHaveBeenCalledOnce()
    expect(revokeObjectURL).not.toHaveBeenCalled()
    vi.runOnlyPendingTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-calendar')
    expect(result.json).not.toHaveBeenCalled()
  })

  it('204 vrne false brez branja telesa ali ustvarjanja datoteke', async () => {
    const result = response({ status: 204, headers: new Headers() })
    fetchResponse(result)
    expect(await exportCalendar()).toBe(false)
    expect(result.blob).not.toHaveBeenCalled()
    expect(result.json).not.toHaveBeenCalled()
    noDownload()
  })

  it.each([401, 403, 500])('JSON napaka %s ohrani sporočilo, status in fields', async (status) => {
    const result = response({ ok: false, status,
      json: vi.fn().mockResolvedValue({ error: `Napaka ${status}`, fields: { test: 'Podrobnost' } }),
    })
    fetchResponse(result)
    await expect(exportCalendar()).rejects.toMatchObject({
      message: `Napaka ${status}`, status, fields: { test: 'Podrobnost' },
    })
    expect(result.blob).not.toHaveBeenCalled()
    noDownload()
  })

  it.each([401, 403, 500])('ne-JSON napaka %s uporabi slovensko nadomestno sporočilo', async (status) => {
    fetchResponse(response({ ok: false, status, json: vi.fn().mockRejectedValue(new SyntaxError()) }))
    await expect(exportCalendar()).rejects.toMatchObject({
      status, fields: {}, message: expect.stringMatching(/prijava|dovoljenja|strežniku/),
    })
    noDownload()
  })

  it('omrežna napaka ne ustvari prenosa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(exportCalendar()).rejects.toThrow('Povezava s strežnikom ni uspela')
    noDownload()
  })

  it.each(['application/json', 'text/html', ''])('200 s tipom %s ni koledar', async (type) => {
    const result = response({ headers: new Headers(type ? { 'Content-Type': type } : {}) })
    fetchResponse(result)
    await expect(exportCalendar()).rejects.toThrow('Strežnik ni vrnil koledarske datoteke')
    expect(result.blob).not.toHaveBeenCalled()
    noDownload()
  })

  it('napaka branja Blob ne sproži shranjevanja', async () => {
    fetchResponse(response({ blob: vi.fn().mockRejectedValue(new Error('Read failed')) }))
    await expect(exportCalendar()).rejects.toThrow('Koledarske datoteke ni mogoče prebrati')
    noDownload()
  })

  it('napaka klika sprosti povezavo in object URL ter ne pomeni uspeha', async () => {
    fetchResponse(response())
    link.click.mockImplementation(() => { throw new Error('Click failed') })
    await expect(exportCalendar()).rejects.toThrow('Koledarske datoteke ni mogoče shraniti')
    expect(link.remove).toHaveBeenCalledOnce()
    vi.runOnlyPendingTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-calendar')
  })
})
