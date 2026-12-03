import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import TournamentList from './TournamentList'
import { resetSearch } from '../tournamentSearch'

const tournament = {
  id: 'test-turnir', name: 'Zimski pokal', sport: 'Nogomet', location: 'Ljubljana',
  startDate: '2026-12-12', status: 'REGISTRATION_OPEN', registrationState: 'OPEN',
}

function result(total = 1, page = 1) {
  return {
    tournaments: Array.from({ length: Math.min(20, Math.max(0, total - (page - 1) * 20)) }, (_, index) => ({
      ...tournament, id: `test-${index}`, name: index === 0 ? tournament.name : `Turnir ${index}`,
    })),
    pagination: { page, pageSize: 20, total, totalPages: Math.ceil(total / 20) },
  }
}

function render(props = {}) {
  return renderToStaticMarkup(createElement(TournamentList, {
    form: resetSearch().filters,
    onChange: () => {}, onSearch: () => {}, onReset: () => {}, onPage: () => {},
    loading: false, data: result(), ...props,
  }))
}

function button(html, label) {
  return html.match(new RegExp(`<button[^>]*>${label}</button>`))?.[0]
}

describe('SK1: prikaz zahtevanih podatkov', () => {
  it('prikaže ime, šport, kraj, koledarski datum in stanje prijav', () => {
    const html = render()
    for (const text of ['Zimski pokal', 'Nogomet', 'Ljubljana', '12. 12. 2026', 'Prijave odprte']) {
      expect(html).toContain(text)
    }
    expect(html).not.toContain('REGISTRATION_OPEN')
  })

  it('uporabi CLOSED iz API tudi pri statusu REGISTRATION_OPEN s poteklim rokom', () => {
    const data = result()
    data.tournaments[0].registrationState = 'CLOSED'
    const html = render({ data })
    expect(html).toContain('Prijave zaprte')
    expect(html).not.toContain('Prijave odprte')
  })
})

describe('SK2: obrazec', () => {
  it('prikaže štiri označene kontrole z vrednostmi in gumba za iskanje ter ponastavitev', () => {
    const html = render({ form: { sport: 'Šah', location: 'Maribor', date: '2026-12-31', registrationState: 'CLOSED' } })
    expect(html.match(/<label>/g)).toHaveLength(4)
    expect(html).toContain('name="sport"')
    expect(html).toContain('value="Šah"')
    expect(html).toContain('name="location"')
    expect(html).toContain('value="Maribor"')
    expect(html).toContain('type="date"')
    expect(html).toContain('value="2026-12-31"')
    expect(html).toContain('<option value="CLOSED" selected="">Zaprte</option>')
    expect(html).toContain('>Vsa</option>')
    expect(html).toContain('>Odprte</option>')
    expect(button(html, 'Išči')).toContain('type="submit"')
    expect(button(html, 'Ponastavi filtre')).toContain('type="button"')
    expect(html).not.toContain('name="name"')
  })

  it('poveže validacijske napake s pripadajočimi polji', () => {
    const html = render({ error: { status: 400, message: 'Neveljavni parametri iskanja', fields: {
      sport: 'Napaka športa', location: 'Napaka kraja', date: 'Neveljaven datum', registrationState: 'Neveljavno stanje', page: 'Neveljavna stran',
    } } })
    for (const name of ['sport', 'location', 'date', 'registrationState']) {
      expect(html).toContain(`aria-describedby="${name}-error"`)
      expect(html).toContain(`id="${name}-error"`)
    }
    expect(html.match(/aria-invalid="true"/g)).toHaveLength(4)
    expect(html).toContain('Neveljavni parametri iskanja')
    expect(html).toContain('Neveljavna stran')
    expect(html).not.toContain('Zimski pokal')
    expect(html).not.toContain('Ni najdenih turnirjev')
  })
})

describe('SK3: strani in meje navigacije', () => {
  it.each([
    [1, 1, 1, true, true],
    [20, 1, 20, true, true],
    [21, 1, 20, true, false],
    [21, 2, 1, false, true],
    [41, 2, 20, false, false],
    [41, 3, 1, false, true],
  ])('pri total=%i, page=%i prikaže %i kartic in pravilne meje', (total, page, count, previousDisabled, nextDisabled) => {
    const html = render({ data: result(total, page) })
    expect(html.match(/<li /g)).toHaveLength(count)
    expect(html).toContain(`Stran ${page} od ${Math.ceil(total / 20)}`)
    expect(button(html, 'Prejšnja').includes('disabled')).toBe(previousDisabled)
    expect(button(html, 'Naslednja').includes('disabled')).toBe(nextDisabled)
  })

  it('ločeno prikaže neobstoječo stran in dejanje za prvo stran', () => {
    const html = render({ data: result(21, 3) })
    expect(html).toContain('Zahtevana stran ne obstaja')
    expect(html).toContain('Stran 3 od 2')
    expect(button(html, 'Na prvo stran')).not.toContain('disabled')
    expect(button(html, 'Prejšnja')).toContain('disabled')
    expect(button(html, 'Naslednja')).toContain('disabled')
    expect(html).not.toContain('Ni najdenih turnirjev')
  })
})

describe('SK4: prazni rezultati, nalaganje in napake', () => {
  it.each([1, 3])('total=0 na strani %i prikaže točno sporočilo in ponastavitev brez navigacije', (page) => {
    const html = render({ data: result(0, page) })
    expect(html).toContain('<p>Ni najdenih turnirjev</p>')
    expect(button(html, 'Ponastavi filtre')).toBeDefined()
    expect(html).not.toContain('Stran ')
    expect(html).not.toContain('Zahtevana stran ne obstaja')
  })

  it('nalaganje skrije zastarele kartice in onemogoči navigacijo', () => {
    const html = render({ loading: true, data: result(41, 2) })
    expect(html).toContain('Nalaganje turnirjev')
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('Zimski pokal')
    expect(html).not.toContain('Ni najdenih turnirjev')
    expect(button(html, 'Prejšnja')).toContain('disabled')
    expect(button(html, 'Naslednja')).toContain('disabled')
  })

  it.each([new TypeError('Failed to fetch'), { status: 500, message: 'Notranja napaka' }])('omrežna ali strežniška napaka skrije podatke in omogoči novo iskanje', (error) => {
    const html = render({ error })
    expect(html).toContain('Turnirjev ni mogoče naložiti')
    expect(button(html, 'Išči')).not.toContain('disabled')
    expect(html).not.toContain('Zimski pokal')
    expect(html).not.toContain('Ni najdenih turnirjev')
    expect(html).not.toContain('Stran ')
  })

  it('403 prikaže zavrnitev brez seznama ali filtrov', () => {
    const html = render({ error: { status: 403 } })
    expect(html).toContain('Dostop zavrnjen')
    expect(html).not.toContain('<form')
    expect(html).not.toContain('Zimski pokal')
    expect(html).not.toContain('Ni najdenih turnirjev')
  })
})
