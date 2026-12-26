// A mesma partida tem de dar o mesmo xG na previsão, nas estatísticas e no gráfico (página da liga).
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as previsao } from '../../app/api/ligas/[slug]/previsao/route'
import { GET as estatisticas } from '../../app/api/ligas/[slug]/estatisticas/route'
import { GET as jogadores } from '../../app/api/ligas/[slug]/jogadores/route'
import LigaDashboardPage from '../../app/(dashboard)/dashboard/ligas/[slug]/page'
import { prisma } from '../../lib/prisma'

vi.mock('server-only', () => ({}))
vi.mock('@/auth', () => ({ auth: vi.fn().mockResolvedValue({ user: { id: 'u1' } }) }))
vi.mock('@/lib/auth/check-access', () => ({ hasVipAccess: vi.fn().mockResolvedValue(true) }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn() }))
vi.mock('../../app/(dashboard)/dashboard/ligas/[slug]/DashboardLigaClient', () => ({ DashboardLigaClient: () => null }))
vi.mock('../../lib/prisma', () => ({
  prisma: {
    competition: { findUnique: vi.fn() },
    match: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn().mockResolvedValue([]) },
    team: { findUnique: vi.fn(), findMany: vi.fn() },
    playerMatchStats: { findMany: vi.fn() },
  },
}))

const T1 = 'cm2a2q0o0000108ld2x202xyz'
const T2 = 'cm2a2q0o0000008ld2x201xyz'
const VAZIA = {
  homeXg: null, awayXg: null, homeXgFirstHalf: null, awayXgFirstHalf: null, homeXgSecondHalf: null, awayXgSecondHalf: null,
  homeXgFutodds: null, awayXgFutodds: null, homeXgFutoddsFirstHalf: null, awayXgFutoddsFirstHalf: null,
}
const tsa = { homeXg: 2, awayXg: 1 }
const fut = { homeXgFutodds: 1, awayXgFutodds: 0.5 }

// Cada time com 9 jogos por mando. xG por jogo do mando, em ordem: 3 só TheStatsAPI, 1 com as duas,
// 1 zerado na TheStatsAPI com FutOdds, 1 só FutOdds, 1 zerado sem FutOdds, 1 só FutOdds com prorrogação,
// 1 da TheStatsAPI com prorrogação (jogo inteiro de 120 min; os dois tempos somam 2 x 1).
const LINHAS = [
  { ...tsa }, { ...tsa }, { ...tsa }, { ...tsa, ...fut },
  { homeXg: 0, awayXg: 0, ...fut }, { ...fut }, { homeXg: 0, awayXg: 0 }, { ...fut },
  { homeXg: 9, awayXg: 9, homeXgFirstHalf: 1.5, awayXgFirstHalf: 0.25, homeXgSecondHalf: 0.5, awayXgSecondHalf: 0.75 },
]
// 7 jogos com xG por mando: 5 × 2 + 2 × 1 = 12 para o mandante; metade para o visitante
const MANDANTE = 12 / 7
const VISITANTE = 6 / 7

function montarJogos() {
  const jogos: any[] = []
  const add = (home: string, away: string, i: number) => jogos.push({
    id: `m${jogos.length}`, homeTeamId: home, awayTeamId: away, fthg: 1 + (jogos.length % 2), ftag: 1, hthg: 0, htag: 0,
    ethg: i >= 7 ? 2 : null, utcDate: new Date(Date.UTC(2026, 8, 1 + i * 7)), round: i + 1, odds: [],
    homeTeam: { id: home, name: home, shortName: null }, awayTeam: { id: away, name: away, shortName: null },
    stats: { ...VAZIA, ...LINHAS[i] },
  })
  for (const t of [T1, T2]) LINHAS.forEach((_, i) => { add(t, `r${i}`, i); add(`r${i}`, t, i) })
  return jogos
}

const slug = { params: { slug: 'premier-league' } }
const req = (rota: string, qs: string) => new NextRequest(`http://localhost/api/ligas/premier-league/${rota}?${qs}`)

beforeEach(() => {
  vi.clearAllMocks()
  ;(prisma.competition.findUnique as any).mockResolvedValue({
    id: 'c1', name: 'Premier League', slug: 'premier-league', country: 'England', seasons: [{ id: 's1', year: '26/27' }],
  })
  ;(prisma.match.findFirst as any).mockResolvedValue(null)
  ;(prisma.match.findMany as any).mockResolvedValue(montarJogos())
  ;(prisma.team.findUnique as any).mockImplementation(({ where }: any) => Promise.resolve({ id: where.id, name: where.id }))
})

describe('xG igual nas três leituras', () => {
  it('previsão, estatísticas e gráfico', async () => {
    const qs = `homeTeamId=${T1}&awayTeamId=${T2}&modelo=POISSON&lambdaMethod=XG`
    const p = (await (await previsao(req('previsao', qs), slug)).json()).data
    const e = (await (await estatisticas(req('estatisticas', qs), slug)).json()).data
    const pagina: any = await LigaDashboardPage(slug)
    const partidas: any[] = pagina.props.children.props.partidasIniciais

    expect(p.xgDisponivel).toBe(true)
    expect(p.lambdaMethodAtivo).toBe('XG')
    expect(p.mediasHomeXG).toMatchObject({ jogosCasa: 7 })
    expect(p.mediasHomeXG.xgFC).toBeCloseTo(MANDANTE, 10)
    expect(p.mediasAwayXG.xgFV).toBeCloseTo(VISITANTE, 10)
    expect(p.ligaMediasXG.totalJogos).toBe(28)
    expect(p.ligaMediasXG.muH).toBeCloseTo(MANDANTE, 10)

    expect(e.homeStats.goalsXgShots.xgFT.sampleSize).toBe(7)
    expect(e.homeStats.goalsXgShots.xgFT.average).toBeCloseTo(MANDANTE, 10)
    expect(e.awayStats.goalsXgShots.xgFT.average).toBeCloseTo(VISITANTE, 10)

    const casa = partidas.filter((j) => j.homeTeamId === T1).map((j) => [j.stats.homeXg, j.stats.awayXg, j.stats.fonteXg])
    expect(casa).toEqual([
      [2, 1, 'THESTATSAPI'], [2, 1, 'THESTATSAPI'], [2, 1, 'THESTATSAPI'], [2, 1, 'THESTATSAPI'],
      [1, 0.5, 'FUTODDS'], [1, 0.5, 'FUTODDS'], [null, null, null], [null, null, null],
      [2, 1, 'THESTATSAPI'],
    ])
  })

  it('as duas rotas trazem a nota das fontes', async () => {
    const qs = `homeTeamId=${T1}&awayTeamId=${T2}&modelo=POISSON`
    const p = (await (await previsao(req('previsao', qs), slug)).json()).data
    const e = (await (await estatisticas(req('estatisticas', qs), slug)).json()).data
    expect(p.notaXg).toBe('xG da liga: TheStatsAPI, com FutOdds em 8 jogos sem medição na TheStatsAPI (28/09/2026 a 05/10/2026).')
    expect(e.notaXg).toBe('xG: TheStatsAPI, com FutOdds em 4 jogos sem medição na TheStatsAPI (28/09/2026 a 05/10/2026).')
  })

  it('a consulta pede todas as colunas de xG, inclusive as dos tempos', async () => {
    await previsao(req('previsao', `homeTeamId=${T1}&awayTeamId=${T2}&modelo=POISSON`), slug)
    await LigaDashboardPage(slug)
    const chamadas = (prisma.match.findMany as any).mock.calls.filter(([a]: any) => a.include?.stats)
    expect(chamadas).toHaveLength(2)
    for (const [args] of chamadas) {
      expect(args.include.stats.select).toMatchObject(Object.fromEntries(Object.keys(VAZIA).map((c) => [c, true])))
    }
  })
})

describe('data do último dado de jogador (D3)', () => {
  const chamar = async (linhas: any[], jogosDepois: number) => {
    ;(prisma.team.findMany as any).mockResolvedValue([{ id: T1, name: 'A', logoUrl: null }, { id: T2, name: 'B', logoUrl: null }])
    ;(prisma.playerMatchStats.findMany as any).mockResolvedValue(linhas)
    ;(prisma.match.count as any).mockResolvedValue(jogosDepois)
    const res = await jogadores(req('jogadores', `temporada=2026&time=${T1},${T2}&dataPartida=2026-12-26T00:00:00.000Z`), slug)
    return (await res.json()).data.atualizacao
  }
  const linha = (dia: string, teamId = T1) => ({
    playerId: 'p1', teamId, matchId: dia, minutesPlayed: 90, player: { name: 'P', position: null },
    match: { utcDate: new Date(`${dia}T18:00:00Z`), round: 1, homeTeamId: T1, awayTeam: { name: 'B' }, homeTeam: { name: 'A' } },
  })

  it('a mais recente dos dois times, com os jogos encerrados depois dela', async () => {
    expect(await chamar([linha('2026-10-04'), linha('2026-10-10', T2), linha('2026-09-01')], 20))
      .toEqual({ ultimaData: '2026-10-10T18:00:00.000Z', jogosDepois: 20 })
    const { where } = (prisma.match.count as any).mock.calls[0][0]
    expect(where.AND).toContainEqual({ utcDate: { gt: new Date('2026-10-10T18:00:00Z') } })
  })

  it('sem nenhum dado de jogador', async () => {
    expect(await chamar([], 9)).toEqual({ ultimaData: null, jogosDepois: 9 })
  })
})
