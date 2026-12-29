// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LogoLiga } from '@/components/ligas/LogoLiga'
import { FREE_LEAGUE_SLUGS } from '@/lib/auth/free-leagues'
import { LOGOS_LIGAS, logoDaLiga } from '@/lib/ligas/logos'

afterEach(cleanup)
const PASTA = 'public/images/ligas'

describe('logos das ligas', () => {
  it('a lista e a pasta têm exatamente as mesmas ligas', () => {
    const arquivos = readdirSync(PASTA).map((f) => f.replace(/\.png$/, '')).sort()
    expect(Array.from(LOGOS_LIGAS.keys()).sort()).toEqual(arquivos)
  })

  it('todo arquivo é PNG de 112 × 112 px e leve', () => {
    for (const slug of Array.from(LOGOS_LIGAS.keys())) {
      const b = readFileSync(`${PASTA}/${slug}.png`)
      expect(b.readUInt32BE(0), slug).toBe(0x89504e47)
      expect([b.readUInt32BE(16), b.readUInt32BE(20)], slug).toEqual([112, 112])
      expect(b.length, slug).toBeLessThan(30_000)
    }
  })

  it('as ligas FREE têm logo', () => {
    for (const slug of FREE_LEAGUE_SLUGS) expect(logoDaLiga(slug), slug).not.toBeNull()
  })

  it('logo branco aparece em fundo escuro, e os demais em fundo claro', () => {
    const { container, rerender } = render(createElement(LogoLiga, { slug: 'eredivisie' }))
    expect(container.querySelector('[data-logo-liga="escuro"] img')).toHaveAttribute('src', '/images/ligas/eredivisie.png')
    rerender(createElement(LogoLiga, { slug: 'premier-league' }))
    expect(container.querySelector('[data-logo-liga="claro"] img')).toHaveAttribute('src', '/images/ligas/premier-league.png')
  })

  it('liga sem logo mostra o troféu no mesmo tamanho', () => {
    const { container } = render(createElement(LogoLiga, { slug: 'liga-nova', tamanho: 56 }))
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-logo-liga="reserva"] svg')).not.toBeNull()
    expect(container.firstElementChild).toHaveStyle({ width: '56px', height: '56px' })
  })
})
