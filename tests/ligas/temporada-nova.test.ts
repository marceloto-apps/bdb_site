// Temporada nova contra o MySQL local de teste: as rotas e a página de verdade, sem Prisma simulado.
import { NextRequest } from 'next/server'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisoBaseNumeros } from '@/components/ligas/AvisoBaseNumeros'
import { prisma } from '@/lib/prisma'
import { getSeasonStartDate } from '@/lib/utils/season-filter'
import { GET as estatisticas } from '@/app/api/ligas/[slug]/estatisticas/route'
import { GET as info } from '@/app/api/ligas/[slug]/info/route'
import { GET as jogadores } from '@/app/api/ligas/[slug]/jogadores/route'
import { GET as oddsMercado } from '@/app/api/ligas/[slug]/odds-mercado/route'
import { GET as mapaValor } from '@/app/api/ligas/[slug]/mapa-valor/route'
import { GET as partidas } from '@/app/api/ligas/[slug]/partidas/route'
import { GET as proximas } from '@/app/api/ligas/[slug]/partidas/proximas/route'
import { GET as previsao } from '@/app/api/ligas/[slug]/previsao/route'
import { GET as times } from '@/app/api/ligas/[slug]/times/route'
import LigaDashboardPage from '@/app/(dashboard)/dashboard/ligas/[slug]/page'

vi.mock('server-only', () => ({}))
vi.mock('@/auth', () => ({ auth: vi.fn().mockResolvedValue({ user: { id: 'u1' } }) }))
vi.mock('@/lib/auth/check-access', () => ({ hasVipAccess: vi.fn().mockResolvedValue(true) }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn() }))
vi.mock('@/app/(dashboard)/dashboard/ligas/[slug]/DashboardLigaClient', () => ({ DashboardLigaClient: () => null }))

// Banco de verdade: com o resto da suíte em paralelo, 5 s não bastam
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const PREFIXO = 'e8-'
const AGORA = new Date('2027-01-05T12:00:00Z')
const DIA = 24 * 60 * 60 * 1000
let ids: string[] = []
let sequencia = 0

async function limpar() {
  await prisma.competition.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.team.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.player.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.bookmaker.deleteMany({ where: { slug: 'bet365' } })
  await prisma.market.deleteMany({ where: { key: 'match_odds' } })
}

beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: AGORA }) })
afterAll(async () => { vi.useRealTimers(); await limpar(); await prisma.$disconnect() })
beforeEach(async () => {
  await limpar()
  await prisma.team.createMany({ data: Array.from({ length: 8 }, (_, i) => ({ externalId: `${PREFIXO}t${i}`, name: `Time ${i}` })) })
  ids = (await prisma.team.findMany({ where: { externalId: { startsWith: PREFIXO } }, orderBy: { name: 'asc' } })).map((t) => t.id)
  await prisma.bookmaker.create({ data: { name: 'bet365', slug: 'bet365' } })
  await prisma.market.create({ data: { key: 'match_odds', name: '1x2', category: 'main' } })
  await prisma.player.create({ data: { externalId: `${PREFIXO}p`, name: 'Jogador', position: 'FORWARD' } })
})

const liga = (slug: string) => prisma.competition.create({ data: { externalId: `${PREFIXO}${slug}`, name: slug, slug, country: 'X' } })
const temporada = (competitionId: string, year: string, extra: object = {}) =>
  prisma.season.create({ data: { externalId: `${PREFIXO}s${sequencia++}`, competitionId, year, isCurrent: true, ...extra } })

/** Turno e returno dos 8 times: 56 jogos, 7 em casa e 7 fora para cada um, 4 por rodada. */
function tabela() {
  const rodadas = Array.from({ length: 7 }, (_, r) => {
    const roda = ids.slice(1).map((_, i) => ids[1 + ((i + r) % 7)])
    const ordem = [ids[0], ...roda]
    return Array.from({ length: 4 }, (_, i) => (r % 2 ? [ordem[7 - i], ordem[i]] : [ordem[i], ordem[7 - i]]))
  })
  return [...rodadas, ...rodadas.map((r) => r.map(([a, b]) => [b, a]))].flatMap((r, i) => r.map(([casa, fora]) => ({ casa, fora, rodada: i + 1 })))
}

type Jogo = { casa: string; fora: string; rodada: number }
/** Jogos encerrados com estatística, odds e um jogador em campo. `gols` muda os números de cada temporada. */
async function disputar(seasonId: string, inicio: string, jogos: Jogo[], gols: number) {
  const lote = sequencia++
  const market = await prisma.market.findFirstOrThrow({ where: { key: 'match_odds' } }), bookmaker = await prisma.bookmaker.findFirstOrThrow({ where: { slug: 'bet365' } })
  const player = await prisma.player.findFirstOrThrow({ where: { externalId: `${PREFIXO}p` } })
  await prisma.match.createMany({
    data: jogos.map((j, i) => ({
      externalId: `${PREFIXO}m${lote}-${i}`, seasonId, homeTeamId: j.casa, awayTeamId: j.fora, round: j.rodada, status: 'FINISHED' as const,
      utcDate: new Date(new Date(inicio).getTime() + (j.rodada - 1) * 7 * DIA), fthg: gols + (i % 3), ftag: i % 2, hthg: 0, htag: 0,
    })),
  })
  const criados = await prisma.match.findMany({ where: { externalId: { startsWith: `${PREFIXO}m${lote}-` } } })
  await prisma.matchStats.createMany({ data: criados.map((m) => ({ matchId: m.id, homeXg: gols + 0.5, awayXg: 0.7, homeCorners: gols * 3, awayCorners: 2 })) })
  await prisma.matchOdds.createMany({ data: criados.map((m) => ({ matchId: m.id, bookmakerId: bookmaker.id, marketId: market.id, selection: 'home', odds: 1.5 + gols / 10 })) })
  await prisma.playerMatchStats.createMany({ data: criados.map((m) => ({ matchId: m.id, teamId: m.homeTeamId, playerId: player.id, minutesPlayed: 90, rating: 6 + gols / 10, goals: gols })) })
}

const agendar = (seasonId: string, jogos: Jogo[], inicio: string, status: 'SCHEDULED' | 'POSTPONED' | 'CANCELLED' = 'SCHEDULED') =>
  prisma.match.createMany({
    data: jogos.map((j) => ({ externalId: `${PREFIXO}a${sequencia++}`, seasonId, homeTeamId: j.casa, awayTeamId: j.fora, round: j.rodada, status, utcDate: new Date(new Date(inicio).getTime() + (j.rodada - 1) * 7 * DIA) })),
  })

/** Tudo o que a tela da liga lê, para o confronto Time 0 x Time 7 (o primeiro da tabela). */
async function lerTudo(slug: string, year: string) {
  const alvo = { params: { slug } }
  const confronto = `homeTeamId=${ids[0]}&awayTeamId=${ids[7]}`
  const ler = async (rota: any, qs = '') => (await rota(new Request(`http://localhost/api?${qs}`), alvo)).json()
  const jogadoresDe = (corte: string) => ler(jogadores, `temporada=${encodeURIComponent(year)}&time=${ids[0]},${ids[7]}&${corte}`)
  const leituras = {
    pagina: LigaDashboardPage(alvo).then((p: any) => p.props.children.props),
    times: ler(times),
    info: ler(info),
    proximas: ler(proximas),
    partidas: ler(partidas),
    previsao: ler(previsao, `${confronto}&modelo=POISSON`),
    auto: ler(previsao, confronto),
    casaFora: ler(estatisticas, confronto),
    geral: ler(estatisticas, `${confronto}&mandoContext=GERAL`),
    mapa: ler(mapaValor),
    jogadores: jogadoresDe('dataPartida=2027-12-31T00:00:00.000Z'),
    jogadoresPorRodada: jogadoresDe('rodada=30'),
  }
  const lidas = await Promise.all(Object.values(leituras))
  return Object.fromEntries(Object.keys(leituras).map((k, i) => [k, lidas[i]])) as Record<keyof typeof leituras, any>
}

function temNaN(v: unknown): boolean {
  if (typeof v === 'number') return !Number.isFinite(v)
  return v !== null && typeof v === 'object' && !(v instanceof Date) && Object.values(v).some(temNaN)
}

describe('liga virada, fora da exceção (Brasileirão 2027)', () => {
  const SLUG = 'brasileirao-serie-a'

  it('abre com times, agenda e estado; sem projeção, sem NaN e com o motivo', async () => {
    const c = await liga(SLUG)
    const nova = await temporada(c.id, '2027')
    await disputar((await temporada(c.id, '2026', { isCurrent: false })).id, '2026-08-01T20:00:00Z', tabela(), 3)
    await agendar(nova.id, tabela().slice(0, 4), '2027-01-28T20:00:00Z')

    const t = await lerTudo(SLUG, '2027')
    expect(t.pagina.times.map((x: any) => x.name)).toEqual(Array.from({ length: 8 }, (_, i) => `Time ${i}`))
    expect(t.times.data).toEqual(t.pagina.times)
    expect(t.info.data).toMatchObject({ totalTimes: 8, totalJogos: 0 })
    expect(t.proximas.data.partidas).toHaveLength(4)
    expect(t.pagina.estado.rotulo).toBe('Início em 28/01')
    expect(t.pagina).toMatchObject({ totalJogos: 0, partidasIniciais: [], dispersao: null, mediasLiga: null, base: null })

    const motivo = 'A temporada 2027 ainda não tem jogo encerrado. A projeção começa com 20 jogos na liga; os da temporada anterior não entram.'
    for (const p of [t.previsao.data, t.auto.data]) {
      expect(p).toMatchObject({ previsaoDisponivel: false, motivoIndisponivel: motivo })
      expect(p).not.toHaveProperty('lambdas')
      // NaN sairia como null no JSON
      expect(JSON.stringify([p.medias, p.forcas])).not.toContain('null')
    }
    expect(temNaN(t.pagina)).toBe(false)
    expect(renderToStaticMarkup(createElement(AvisoBaseNumeros, { ...t.pagina, temporada: '2027' }))).toContain(motivo)
  })

  // 0: só agenda; 3 rodadas: pouca amostra; 14: projeta. Em nenhum momento a 2026 muda um número.
  it.each([0, 3, 14])('com %i rodadas disputadas, tudo sai igual com ou sem a temporada 2026 no banco', async (rodadas) => {
    const c = await liga(SLUG)
    const nova = await temporada(c.id, '2027')
    await disputar(nova.id, '2027-01-01T20:00:00Z', tabela().filter((j) => j.rodada <= rodadas), 1)
    await agendar(nova.id, tabela().slice(0, 4), '2027-08-01T20:00:00Z')
    const sozinha = await lerTudo(SLUG, '2027')

    const velha = await temporada(c.id, '2026', { isCurrent: false })
    await disputar(velha.id, '2026-08-01T20:00:00Z', tabela(), 3)
    await agendar(velha.id, tabela().slice(0, 4), '2026-11-20T20:00:00Z', 'POSTPONED')
    await agendar(velha.id, tabela().slice(0, 4), '2027-01-20T20:00:00Z')
    expect(await lerTudo(SLUG, '2027')).toEqual(sozinha)

    expect(sozinha.previsao.data.previsaoDisponivel).toBe(rodadas === 14)
    expect(sozinha.pagina.totalJogos).toBe(rodadas * 4)
    expect(temNaN(sozinha.pagina)).toBe(false)
  })
})

describe('Liga MX: a base é o torneio anterior', () => {
  /** Cinco torneios seguidos, com os rótulos irregulares do banco. */
  async function ligaMx() {
    const clausura = await liga('liga-mx-clausura'), apertura = await liga('liga-mx-apertura')
    const antigo = { isCurrent: false }
    await disputar((await temporada(apertura.id, '25/26', antigo)).id, '2025-07-12T01:00:00Z', tabela(), 5)
    await disputar((await temporada(clausura.id, '2026', antigo)).id, '2026-01-10T01:00:00Z', tabela(), 4)
    const ap = await temporada(apertura.id, '2026', { endDate: new Date('2026-10-17T02:00:00Z') })
    await disputar(ap.id, '2026-09-13T02:05:00Z', tabela(), 2)
    const cl = await temporada(clausura.id, '2027')
    return { ap, cl, clausura, apertura }
  }
  const BASE = { torneio: 'Apertura 2026', torneioAtual: 'Clausura 2027', jogos: 56, ultimoJogo: '12/12/2026' }

  it('Clausura sem jogo projeta com o Apertura 2026, e todas as leituras usam os mesmos jogos', async () => {
    const { cl } = await ligaMx()
    await agendar(cl.id, tabela().slice(0, 3), '2027-01-08T15:00:00Z')
    const t = await lerTudo('liga-mx-clausura', '2027')

    // O que é do torneio novo: times da agenda, estado e contagem
    expect(t.pagina.times).toHaveLength(6)
    expect(t.pagina.estado.rotulo).toBe('Início em 08/01')
    expect(t.pagina.totalJogos).toBe(0)
    expect(t.pagina.mediasLiga).toBeNull()
    expect(t.info.data).toMatchObject({ totalTimes: 6, totalJogos: 0 })
    expect(t.partidas.data).toEqual([])

    // O que vem da base
    expect(t.pagina.base).toMatchObject(BASE)
    expect(t.previsao.data.previsaoDisponivel).toBe(true)
    expect(t.previsao.data.medias.liga.totalJogos).toBe(56)
    const doGrafico = t.pagina.partidasIniciais.map((p: any) => p.id)
    expect(doGrafico).toHaveLength(56)
    for (const amostra of [t.previsao.data.amostra, t.casaFora.data.amostra, t.geral.data.amostra]) {
      for (const lado of ['home', 'away']) for (const id of amostra[lado].matchIds) expect(doGrafico).toContain(id)
    }
    expect(t.casaFora.data.amostra.home.matchIds).toEqual(t.previsao.data.amostra.home.matchIds)
    expect(t.geral.data.amostra.home.usados).toBe(14)
    expect(t.jogadores.data.home.players[0].matchesPlayed).toBe(7)
    expect(t.jogadores.data.home.players[0].goals).toBe(14) // 7 jogos × 2 gols: só o Apertura 2026
    expect(t.mapa.data.casa.reduce((s: number, f: any) => s + f.totalApostas, 0)).toBe(56)

    const aviso = renderToStaticMarkup(createElement(AvisoBaseNumeros, { ...t.pagina, temporada: '2027' }))
    expect(aviso).toContain('Números com base no Apertura 2026')
    expect(aviso).toContain('só os 56 jogos do Apertura 2026, até 12/12/2026')
  })

  it('com o Clausura em andamento, soma os dois até ele ser encerrado', async () => {
    const { cl } = await ligaMx()
    await disputar(cl.id, '2027-01-08T15:00:00Z', tabela(), 1)
    const durante = await lerTudo('liga-mx-clausura', '2027')
    expect(durante.pagina.totalJogos).toBe(56)
    expect(durante.pagina.partidasIniciais).toHaveLength(112)
    expect(new Set(durante.pagina.partidasIniciais.map((p: any) => p.torneio))).toEqual(new Set(['Apertura 2026', 'Clausura 2027']))
    expect(durante.previsao.data.medias.liga.totalJogos).toBe(112)
    expect(renderToStaticMarkup(createElement(AvisoBaseNumeros, { ...durante.pagina, temporada: '2027' })))
      .toContain('somam 56 jogos do Clausura 2027 aos 56 do Apertura 2026')

    await prisma.season.update({ where: { id: cl.id }, data: { endDate: new Date('2027-04-10T00:00:00Z') } })
    const depois = await lerTudo('liga-mx-clausura', '2027')
    expect(depois.pagina.base).toBeNull()
    expect(depois.previsao.data.medias.liga.totalJogos).toBe(56)
    expect(depois.pagina.partidasIniciais).toHaveLength(56)
  })

  it('vice-versa: o Apertura usa o Clausura; torneio encerrado e buraco no banco ficam sem base', async () => {
    const { cl, clausura, apertura } = await ligaMx()
    expect((await lerTudo('liga-mx-apertura', '2026')).pagina.base).toBeNull()

    await prisma.season.updateMany({ where: { competitionId: apertura.id }, data: { isCurrent: false } })
    const ap27 = await temporada(apertura.id, '2027')
    await agendar(ap27.id, tabela().slice(0, 4), '2027-07-10T01:00:00Z')
    // O último Clausura disputado é o de janeiro a abril de 2026: longe demais
    expect((await lerTudo('liga-mx-apertura', '2027')).pagina.base).toBeNull()

    await disputar(cl.id, '2027-02-20T15:00:00Z', tabela(), 1)
    expect((await lerTudo('liga-mx-apertura', '2027')).pagina.base).toMatchObject({ torneio: 'Clausura 2027', torneioAtual: 'Apertura 2027', jogos: 56 })
    expect(clausura.id).not.toBe(apertura.id)
  })
})

describe('escolhas que valem para todas as rotas', () => {
  it('adiado conta como time da temporada; cancelado não', async () => {
    const s = await temporada((await liga('serie-x')).id, '2027')
    const [a, b, c2] = tabela()
    await agendar(s.id, [a], '2027-01-20T20:00:00Z')
    await agendar(s.id, [b], '2027-01-20T20:00:00Z', 'POSTPONED')
    await agendar(s.id, [c2], '2027-01-20T20:00:00Z', 'CANCELLED')
    const lista = (await lerTudo('serie-x', '2027')).times.data.map((t: any) => t.id)
    expect(new Set(lista)).toEqual(new Set([a.casa, a.fora, b.casa, b.fora]))
  })

  it('com duas temporadas correntes, todas leem a criada por último', async () => {
    const c = await liga('serie-x')
    const nova = await temporada(c.id, '2027', { createdAt: new Date('2027-01-04T00:00:00Z') })
    const velha = await temporada(c.id, '2026', { createdAt: new Date('2026-07-08T00:00:00Z') })
    await disputar(velha.id, '2026-08-01T20:00:00Z', tabela(), 3)
    await agendar(velha.id, tabela().slice(4, 8), '2027-01-06T20:00:00Z')
    await agendar(nova.id, tabela().slice(0, 4), '2027-01-28T20:00:00Z')
    const t = await lerTudo('serie-x', '2027')
    expect(t.pagina.liga.temporada).toBe('2027')
    expect(t.pagina.totalJogos).toBe(0)
    expect(t.info.data.temporada.year).toBe('2027')
    expect(t.proximas.data.partidas).toHaveLength(4)
    expect(t.proximas.data.partidas.every((p: any) => p.date.startsWith('2027-01-28'))).toBe(true)
  })

  it('o painel de odds recebe a marca de hora não informada junto com a data', async () => {
    const c = await liga('liga-sem-hora')
    const jogo = await prisma.match.create({
      data: { externalId: `${PREFIXO}sem-hora`, seasonId: (await temporada(c.id, '2027')).id, homeTeamId: ids[0], awayTeamId: ids[1], utcDate: new Date('2027-01-29T15:00:00Z'), kickoffTbd: true },
    })
    const casa = await prisma.bookmaker.findFirstOrThrow({ where: { slug: 'bet365' } }), mercado = await prisma.market.findFirstOrThrow({ where: { key: 'match_odds' } })
    await prisma.matchOdds.create({ data: { matchId: jogo.id, bookmakerId: casa.id, marketId: mercado.id, selection: 'home', odds: 2 } })
    const qs = `homeTeamId=${ids[0]}&awayTeamId=${ids[1]}&bookmaker=bet365&oddsType=current`
    const r = await oddsMercado(new NextRequest(`http://localhost/api?${qs}`), { params: { slug: 'liga-sem-hora' } })
    expect((await r.json()).data).toMatchObject({ matchId: jogo.id, kickoffTbd: true })
  })

  it('o início da temporada sai do primeiro ano do rótulo', () => {
    expect(getSeasonStartDate('2027')).toEqual(new Date('2027-01-01T00:00:00Z'))
    expect(getSeasonStartDate('26/27')).toEqual(new Date('2026-01-01T00:00:00Z'))
  })
})
