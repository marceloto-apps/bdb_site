import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getSaoPauloDayRange,
  formatHoraSP,
  getSaoPauloDateString,
} from '@/lib/utils/date-sp'
import { carregarJogosDoDia } from '@/lib/dashboard/jogos-do-dia'
import { prisma } from '@/lib/prisma'
import { hasVipAccess } from '@/lib/auth/check-access'

vi.mock('@/lib/prisma', () => ({
  prisma: {
    match: {
      findMany: vi.fn(),
    },
  },
}))

vi.mock('@/lib/auth/check-access', () => ({
  hasVipAccess: vi.fn(),
}))

describe('Date SP utilities', () => {
  it('deve calcular corretamente o range UTC do dia em São Paulo', () => {
    // 2026-09-20 às 15:00 UTC = 12:00 em SP
    const testDate = new Date('2026-09-20T15:00:00.000Z')
    const { startUtc, endUtc, dateStr } = getSaoPauloDayRange(testDate)

    expect(dateStr).toBe('2026-09-20')
    // 00:00 em SP = 03:00 UTC
    expect(startUtc.toISOString()).toBe('2026-09-20T03:00:00.000Z')
    // 23:59:59.999 em SP = 02:59:59.999 UTC do dia seguinte
    expect(endUtc.toISOString()).toBe('2026-09-21T02:59:59.999Z')
  })

  it('deve formatar hora no Horário de Brasília (HH:mm)', () => {
    // 19:00 UTC = 16:00 em Brasília
    const hora = formatHoraSP('2026-09-20T19:00:00.000Z')
    expect(hora).toBe('16:00')
  })

  it('deve retornar a data no formato YYYY-MM-DD em São Paulo', () => {
    // 2026-09-21T01:30:00Z ainda é 22:30 de 2026-09-20 em São Paulo!
    const dataNoturna = new Date('2026-09-21T01:30:00.000Z')
    expect(getSaoPauloDateString(dataNoturna)).toBe('2026-09-20')
  })
})

describe('carregarJogosDoDia service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deve buscar apenas partidas SCHEDULED não iniciadas e ordenar ligas por LEAGUE_ORDER_RANK', async () => {
    vi.mocked(hasVipAccess).mockResolvedValue(false)

    const mockMatches = [
      {
        id: 'match-1',
        utcDate: new Date('2026-09-20T19:00:00.000Z'),
        status: 'SCHEDULED',
        round: 26,
        fthg: null,
        ftag: null,
        homeTeam: {
          id: 'team-fla',
          name: 'Flamengo',
          shortName: 'FLA',
          nameReviewedAt: new Date(),
          logoUrl: 'https://example.com/fla.png',
        },
        awayTeam: {
          id: 'team-pal',
          name: 'Palmeiras',
          shortName: 'PAL',
          nameReviewedAt: new Date(),
          logoUrl: 'https://example.com/pal.png',
        },
        season: {
          competition: {
            id: 'comp-br-a',
            name: 'Brasileirão Série A',
            slug: 'brasileirao-serie-a',
            country: 'Brazil',
          },
        },
        stats: {
          homeXg: 1.5,
          awayXg: 1.2,
        },
      },
      {
        id: 'match-2',
        utcDate: new Date('2026-09-20T20:30:00.000Z'),
        status: 'SCHEDULED',
        round: 5,
        fthg: null,
        ftag: null,
        homeTeam: {
          id: 'team-ars',
          name: 'Arsenal',
          shortName: 'ARS',
          nameReviewedAt: null,
          logoUrl: null,
        },
        awayTeam: {
          id: 'team-che',
          name: 'Chelsea',
          shortName: 'CHE',
          nameReviewedAt: null,
          logoUrl: null,
        },
        season: {
          competition: {
            id: 'comp-pl',
            name: 'Premier League',
            slug: 'premier-league',
            country: 'England',
          },
        },
        stats: null,
      },
      {
        id: 'match-3',
        utcDate: new Date('2026-09-20T21:00:00.000Z'),
        status: 'SCHEDULED',
        round: 5,
        fthg: null,
        ftag: null,
        homeTeam: {
          id: 'team-san',
          name: 'Santos',
          shortName: 'SAN',
          nameReviewedAt: new Date(),
          logoUrl: null,
        },
        awayTeam: {
          id: 'team-spo',
          name: 'Sport Recife',
          shortName: 'SPO',
          nameReviewedAt: new Date(),
          logoUrl: null,
        },
        season: {
          competition: {
            id: 'comp-br-b',
            name: 'Brasileirão Série B',
            slug: 'brasileirao-serie-b',
            country: 'Brazil',
          },
        },
        stats: null,
      },
    ]

    vi.mocked(prisma.match.findMany).mockResolvedValue(mockMatches as any)

    const result = await carregarJogosDoDia('user-1', new Date('2026-09-20T12:00:00Z'))

    // Validar chamada ao prisma
    expect(prisma.match.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'SCHEDULED',
        }),
      })
    )

    expect(result.partidas.length).toBe(3)
    expect(result.estatisticas.total).toBe(3)

    // Ligas devem estar ordenadas por LEAGUE_ORDER_RANK (Brasileirão A -> B -> Premier League)
    expect(result.ligas[0].slug).toBe('brasileirao-serie-a')
    expect(result.ligas[1].slug).toBe('brasileirao-serie-b')
    expect(result.ligas[2].slug).toBe('premier-league')

    // Formatação de hora SP
    const match1 = result.partidas.find((p) => p.id === 'match-1')
    expect(match1?.horaSP).toBe('16:00')
    expect(match1?.hasXg).toBe(true)
  })

  it('selo de xG: conta o da FutOdds e não conta 0 e 0 da TheStatsAPI', async () => {
    vi.mocked(hasVipAccess).mockResolvedValue(true)
    const time = (id: string) => ({ id, name: id, shortName: id, nameReviewedAt: null, logoUrl: null })
    const jogo = (id: string, stats: object | null) => ({
      id, utcDate: new Date('2026-09-20T19:00:00.000Z'), status: 'SCHEDULED', round: 1, fthg: null, ftag: null, ethg: null,
      homeTeam: time('a'), awayTeam: time('b'),
      season: { competition: { id: 'c', name: 'Premier League', slug: 'premier-league', country: 'England' } },
      stats,
    })
    vi.mocked(prisma.match.findMany).mockResolvedValue([
      jogo('futodds', { homeXg: null, awayXg: null, homeXgFutodds: 1.1, awayXgFutodds: 0.9 }),
      jogo('zeros', { homeXg: 0, awayXg: 0, homeXgFutodds: null, awayXgFutodds: null }),
      jogo('sem-stats', null),
    ] as any)

    const { partidas } = await carregarJogosDoDia('user-1')
    expect(Object.fromEntries(partidas.map((p) => [p.id, p.hasXg]))).toEqual({ futodds: true, zeros: false, 'sem-stats': false })
  })

  it('selo FREE/VIP: vale a lista do código, mesmo que o banco diga outra coisa', async () => {
    vi.mocked(hasVipAccess).mockResolvedValue(false)
    const time = (id: string) => ({ id, name: id, shortName: id, nameReviewedAt: null, logoUrl: null })
    const jogo = (slug: string, tier: string) => ({
      id: slug, utcDate: new Date('2026-09-20T19:00:00.000Z'), status: 'SCHEDULED', round: 1, fthg: null, ftag: null, ethg: null,
      homeTeam: time('a'), awayTeam: time('b'),
      season: { competition: { id: slug, name: slug, slug, country: null, tier } },
      stats: null,
    })
    vi.mocked(prisma.match.findMany).mockResolvedValue([
      jogo('premier-league', 'FREE'), jogo('ekstraklasa', 'VIP'), jogo('brasileirao-serie-a', 'VIP'),
    ] as any)

    const { partidas, ligas } = await carregarJogosDoDia('user-1')
    const esperado = { 'premier-league': 'VIP', ekstraklasa: 'VIP', 'brasileirao-serie-a': 'FREE' }
    expect(Object.fromEntries(partidas.map((p) => [p.id, p.competition.tier]))).toEqual(esperado)
    expect(Object.fromEntries(ligas.map((l) => [l.slug, l.tier]))).toEqual(esperado)
  })
})
