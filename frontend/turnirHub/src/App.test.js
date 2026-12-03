import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'
import { AuthContext } from './auth/AuthContext'

function render(user, entry = '/turnirji') {
  return renderToStaticMarkup(createElement(AuthContext.Provider, {
    value: { user, loading: false },
  }, createElement(MemoryRouter, { initialEntries: [entry] }, createElement(App))))
}

describe('SK1 in P1: vstopna pot ter navigacija (statični izris)', () => {
  it.each(['PLAYER', 'ORGANIZER', 'ADMIN'])('vloga %s doseže obrazec prek /turnirji', (role) => {
    const html = render({ role, displayName: 'Testni uporabnik' })
    expect(html).toMatch(/<a[^>]*href="\/turnirji"[^>]*>Turnirji<\/a>/)
    expect(html).toContain('<h1>Turnirji</h1>')
    expect(html).toContain('name="sport"')
    expect(html).toContain('Nalaganje turnirjev')
    expect(html.includes('href="/organizator/turniri"')).toBe(role === 'ORGANIZER')
  })

  it('neprijavljenemu ne izriše zaščitenega obrazca in povezave', () => {
    const html = render(null)
    expect(html).not.toContain('name="sport"')
    expect(html).not.toContain('href="/turnirji"')
    expect(html).toContain('href="/prijava"')
  })

  it('neznano vlogo zavrne', () => {
    expect(render({ role: 'UNKNOWN' })).toContain('Dostop zavrnjen')
  })

  it('po poteku seje izriše prijavo tudi ob zastarelem uporabniku v kontekstu', () => {
    const html = render({ role: 'PLAYER' }, {
      pathname: '/prijava', state: { sessionExpired: true, from: { pathname: '/turnirji' } },
    })
    expect(html).toContain('<h1>Prijava</h1>')
    expect(html).toContain('type="password"')
    expect(html).not.toContain('name="sport"')
  })
})

describe('US-15: dostop do izvoza na /ekipe (statični izris)', () => {
  it.each(['PLAYER', 'ORGANIZER'])('%s vidi gumb za izvoz', (role) => {
    const html = render({ role, displayName: 'Testni uporabnik' }, '/ekipe')
    expect(html).toContain('<h1>Moje ekipe</h1>')
    expect(html).toContain('Izvozi v koledar')
  })

  it('ADMIN nima dostopa do funkcionalnosti', () => {
    const html = render({ role: 'ADMIN' }, '/ekipe')
    expect(html).toContain('Dostop zavrnjen')
    expect(html).not.toContain('Izvozi v koledar')
  })

  it('neprijavljenemu ne prikaže gumba ali vsebine Moje ekipe', () => {
    const html = render(null, '/ekipe')
    expect(html).not.toContain('Izvozi v koledar')
    expect(html).not.toContain('<h1>Moje ekipe</h1>')
  })
})
