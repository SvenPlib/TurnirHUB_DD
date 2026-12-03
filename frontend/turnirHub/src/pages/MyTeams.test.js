import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import MyTeams from './MyTeams'

describe('US-15: Moje ekipe (statični izris, brez izvedbe učinkov ali klikov)', () => {
  it('ima en samostojen gumb za izvoz vseh ekip že med nalaganjem', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(MyTeams)))
    expect(html.match(/Izvozi v koledar/g)).toHaveLength(1)
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>Izvozi v koledar<\/button>/)
    expect(html).toContain('Nalaganje ...')
    expect(html).toContain('Nova ekipa')
    expect(html).toContain('Ustvari ekipo')
    expect(html).not.toContain('Ni tekem z določenim časom za izvoz.')
  })
})
