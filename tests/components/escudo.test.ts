// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DashboardMatchCard } from '@/components/dashboard/DashboardMatchCard'
import { ListaProximasPartidas } from '@/components/ligas/ListaProximasPartidas'
import { TabJogadores } from '@/components/ligas/partida/TabJogadores'
import { Escudo, iniciaisDoTime } from '@/components/times/Escudo'

afterEach(cleanup)
const URL_A = 'https://res.cloudinary.com/conta/image/upload/v1/escudos/fo_1.png'
const URL_B = 'https://res.cloudinary.com/conta/image/upload/v1/escudos/s365_2.png'
const imagens = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-escudo="imagem"] img')).map((i) => i.getAttribute('src'))
const reservas = (c: HTMLElement) => Array.from(c.querySelectorAll('[data-escudo="reserva"]')).map((r) => r.textContent)

describe('Escudo', () => {
  it('sem endereço, mostra as iniciais no mesmo tamanho', () => {
    const { container } = render(createElement(Escudo, { url: null, nome: 'São Paulo', tamanho: 32 }))
    expect(reservas(container)).toEqual(['SP'])
    expect(container.firstElementChild).toHaveStyle({ width: '32px', height: '32px' })
  })

  it('imagem que não carrega vira a reserva, e o time seguinte volta a tentar', () => {
    const { container, rerender } = render(createElement(Escudo, { url: URL_A, nome: 'Flamengo' }))
    expect(imagens(container)).toEqual([URL_A])
    fireEvent.error(container.querySelector('img')!)
    expect(reservas(container)).toEqual(['FL'])
    rerender(createElement(Escudo, { url: URL_B, nome: 'Palmeiras' }))
    expect(imagens(container)).toEqual([URL_B])
  })

  it('usa o arquivo direto, sem o otimizador, e fica fora da leitura de tela', () => {
    const { container } = render(createElement(Escudo, { url: URL_A, nome: 'Flamengo' }))
    expect(container.querySelector('img')!.getAttribute('src')).toBe(URL_A)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('iniciais', () => {
    expect(['Flamengo', 'São Paulo', 'Atlético-MG', '9 de Octubre', 'AIK'].map(iniciaisDoTime)).toEqual(['FL', 'SP', 'AM', '9D', 'AI'])
  })
})

describe('escudos nas telas', () => {
  it('Jogos do Dia: cada time com o seu, e a reserva em quem não tem', () => {
    const time = (name: string, logoUrl: string | null) => ({ id: name, name, displayName: name, logoUrl })
    const { container } = render(createElement(DashboardMatchCard, {
      match: {
        id: 'm', utcDate: '2026-12-27T19:00:00.000Z', horaSP: '16:00', status: 'SCHEDULED', round: 1, fthg: null, ftag: null, hasXg: false,
        homeTeam: time('Limerick', null), awayTeam: time('Wexford', URL_B),
        competition: { id: 'c', name: '1ª Divisão', slug: 'ireland-1st-division', country: 'Irlanda', tier: 'VIP' },
      },
    }))
    expect(reservas(container)).toEqual(['LI'])
    expect(imagens(container)).toEqual([URL_B])
  })

  it('Próximas Partidas: mandante à esquerda, visitante à direita', () => {
    const time = (id: string, logo: string | null) => ({ id, name: id, shortName: null, displayName: id, logo })
    const { container } = render(createElement(ListaProximasPartidas, {
      partidas: [{ id: 'j', round: '1', date: '2026-12-27T19:00:00.000Z', kickoffTbd: false, homeTeam: time('Casa', URL_A), awayTeam: time('Fora', URL_B) }] as never,
      onSelecionar: () => {},
    }))
    expect(imagens(container)).toEqual([URL_A, URL_B])
  })

  it('Jogadores: um escudo por time; sem dados do time, nenhum', () => {
    const stats = (teamName: string, logoUrl: string | null) => ({ teamId: teamName, teamName, logoUrl, teamRating: null, sectorRatings: { GOL: null, DEF: null, MEI: null, ATA: null }, players: [] })
    const { container, rerender } = render(createElement(TabJogadores, { homeStats: stats('Casa', URL_A), awayStats: stats('Fora', null), coverage: {} }))
    expect(imagens(container)).toEqual([URL_A])
    expect(reservas(container)).toEqual(['FO'])
    rerender(createElement(TabJogadores, { homeStats: null, awayStats: null, coverage: {} }))
    expect(container.querySelectorAll('[data-escudo]')).toHaveLength(0)
  })
})
