// Jogo sem hora informada, contra o MySQL local de teste: painel do dia, próximas partidas, estado da liga e palpite.
import { NextRequest } from 'next/server'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardMatchCard } from '@/components/dashboard/DashboardMatchCard'
import { ListaProximasPartidas } from '@/components/ligas/ListaProximasPartidas'
import { fechamentoDoPalpite } from '@/lib/bolao/fechamento'
import { carregarJogosDoDia } from '@/lib/dashboard/jogos-do-dia'
import { buscarProximosJogos } from '@/lib/ligas/proximos-jogos'
import { prisma } from '@/lib/prisma'
import { dataHoraDoJogo } from '@/lib/utils/horario-jogo'
import { GET as proximas } from '@/app/api/ligas/[slug]/partidas/proximas/route'
import { POST as palpitar } from '@/app/api/bolao/[bolaoId]/palpite/route'

vi.mock('server-only', () => ({}))
vi.mock('@/auth', () => ({ auth: vi.fn().mockResolvedValue({ user: { id: 'e9-u' } }) }))
vi.mock('@/lib/auth/check-access', () => ({ hasVipAccess: vi.fn().mockResolvedValue(true) }))
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const PREFIXO = 'e9-'
const SLUG = 'e9-liga'
/** 12:00 de Brasília do dia 29/01/2027, a hora de enchimento. */
const MEIO_DIA = '2027-01-29T15:00:00Z'
const em = (iso: string) => vi.setSystemTime(new Date(iso))
let times: string[] = []
let seasonId = ''
let n = 0

async function limpar() {
  await prisma.bolao.deleteMany({ where: { id: { startsWith: PREFIXO } } })
  await prisma.competition.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.team.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.user.deleteMany({ where: { id: { startsWith: PREFIXO } } })
}
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-28T12:00:00Z') }) })
afterAll(async () => { vi.useRealTimers(); await limpar(); await prisma.$disconnect() })
beforeEach(async () => {
  em('2027-01-28T12:00:00Z')
  await limpar()
  await prisma.team.createMany({ data: Array.from({ length: 4 }, (_, i) => ({ externalId: `${PREFIXO}t${i}`, name: `Time ${i}` })) })
  times = (await prisma.team.findMany({ where: { externalId: { startsWith: PREFIXO } }, orderBy: { name: 'asc' } })).map((t) => t.id)
  const c = await prisma.competition.create({ data: { externalId: `${PREFIXO}c`, name: 'Liga', slug: SLUG, country: 'X' } })
  seasonId = (await prisma.season.create({ data: { externalId: `${PREFIXO}s`, competitionId: c.id, year: '2027', isCurrent: true } })).id
})

const jogo = (utcDate: string, kickoffTbd: boolean, round: number | null = 1) =>
  prisma.match.create({ data: { externalId: `${PREFIXO}m${n++}`, seasonId, homeTeamId: times[0], awayTeamId: times[1], round, utcDate: new Date(utcDate), kickoffTbd } })
const noPainel = async () => (await carregarJogosDoDia('e9-u')).partidas.filter((p) => p.competition.slug === SLUG)
const lerProximas = async (qs = '') => (await (await proximas(new Request(`http://localhost/api?${qs}`), { params: { slug: SLUG } })).json()).data
const lista = (partidas: any[]) => renderToStaticMarkup(createElement(ListaProximasPartidas, { partidas, onSelecionar: () => {} }))

describe('texto da hora', () => {
  it('sem hora mostra o dia; 15:00 UTC de verdade segue com a hora', () => {
    expect(dataHoraDoJogo(MEIO_DIA, true)).toBe('29/01, horário a confirmar')
    expect(dataHoraDoJogo(MEIO_DIA, false)).toBe('29/01, 12:00')
    expect(dataHoraDoJogo('2027-01-30T01:30:00Z', false)).toBe('29/01, 22:30')
    expect(dataHoraDoJogo('2027-01-30T03:00:00Z', false)).toBe('30/01, 00:00')
  })
})

describe('Jogos do Dia', () => {
  it('o jogo sem hora fica o dia inteiro, só no dia dele e no fim da lista', async () => {
    const semHora = await jogo(MEIO_DIA, true)
    const comHora = await jogo('2027-01-30T00:00:00Z', false) // 21:00 de Brasília do dia 29
    for (const [agora, esperado] of [
      ['2027-01-29T02:59:00Z', []], // 28/01, 23:59
      ['2027-01-29T03:01:00Z', [comHora.id, semHora.id]], // 29/01, 00:01
      ['2027-01-29T15:01:00Z', [comHora.id, semHora.id]], // 12:01
      ['2027-01-30T02:59:00Z', [semHora.id]], // 23:59
      ['2027-01-30T03:01:00Z', []], // 30/01, 00:01
    ] as const) {
      em(agora)
      expect((await noPainel()).map((p) => p.id), agora).toEqual(esperado)
    }
  })

  it('jogo real às 12:00 mostra a hora e sai quando começa', async () => {
    await jogo(MEIO_DIA, false)
    em('2027-01-29T14:59:00Z')
    const [p] = await noPainel()
    expect(p.horaSP).toBe('12:00')
    expect(renderToStaticMarkup(createElement(DashboardMatchCard, { match: p }))).toContain('12:00')
    em('2027-01-29T15:01:00Z')
    expect(await noPainel()).toEqual([])
  })

  it('o cartão troca a hora pelo aviso, e volta a ter hora quando ela chega', async () => {
    const m = await jogo(MEIO_DIA, true)
    em('2027-01-29T12:00:00Z')
    const cartao = async () => renderToStaticMarkup(createElement(DashboardMatchCard, { match: (await noPainel())[0] }))
    expect(await cartao()).toContain('Horário a confirmar')
    expect(await cartao()).not.toContain('12:00')
    await prisma.match.update({ where: { id: m.id }, data: { utcDate: new Date('2027-01-29T22:00:00Z'), kickoffTbd: false } })
    expect(await cartao()).toContain('19:00')
    expect(await cartao()).not.toContain('confirmar')
  })
})

describe('Próximas Partidas', () => {
  it('liga com rodada: as 2 primeiras na ordem das datas, sem o jogo sem rodada, com a rodada em cada jogo', async () => {
    const r5 = await jogo('2027-01-30T19:00:00Z', false, 5)
    const adiado = await jogo('2027-01-31T19:00:00Z', false, 2)
    const r5b = await jogo('2027-02-01T15:00:00Z', true, 5)
    await jogo('2027-02-07T19:00:00Z', false, 6)
    await jogo('2027-01-30T20:00:00Z', false, null)
    const d = await lerProximas()
    expect(d).toMatchObject({ agrupamento: 'RODADA', rodadaAtual: '5' })
    expect(d.partidas.map((p: any) => p.id)).toEqual([r5.id, adiado.id, r5b.id])
    const html = lista(d.partidas)
    expect(html).toContain('Rodada 5')
    expect(html).toContain('30/01, 16:00')
    expect(html).toContain('01/02, horário a confirmar')
    expect(html).not.toContain('12:00')
    expect(html).not.toContain('sáb.')
  })

  it('liga sem rodada: agrupa por dia de Brasília, com o sem hora no fim do dia', async () => {
    const semHora = await jogo('2027-01-30T15:00:00Z', true, null)
    const noite = await jogo('2027-01-31T01:00:00Z', false, null) // 30/01, 22:00
    const domingo = await jogo('2027-01-31T19:00:00Z', false, null)
    const d = await lerProximas()
    expect(d).toMatchObject({ agrupamento: 'DATA', rodadaAtual: null })
    expect(d.partidas.map((p: any) => p.id)).toEqual([noite.id, semHora.id, domingo.id])
    const html = lista(d.partidas)
    expect(html.match(/sáb\., 30\/01/g)).toHaveLength(1)
    expect(html.match(/dom\., 31\/01/g)).toHaveLength(1)
    expect(html).toContain('22:00')
    expect(html).toContain('horário a confirmar')
    expect(html).not.toMatch(/Rodada|12:00/)
  })

  it('liga sem rodada: dias inteiros até somar 10 jogos por rodada pedida', async () => {
    for (const dia of ['2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02'])
      for (let i = 0; i < 6; i++) await jogo(`${dia}T19:00:00Z`, false, null)
    expect((await lerProximas('rodadas=1')).partidas).toHaveLength(12)
    expect((await lerProximas()).partidas).toHaveLength(24)
  })

  it('o jogo de hoje sem hora continua na lista à tarde; sem agenda a lista vem vazia', async () => {
    await jogo(MEIO_DIA, true)
    em('2027-01-29T20:00:00Z')
    expect((await lerProximas()).partidas).toHaveLength(1)
    em('2027-01-30T12:00:00Z')
    expect(await lerProximas()).toMatchObject({ partidas: [], rodadaAtual: null })
  })
})

it('a liga não entra em recesso na tarde do único jogo, se ele está sem hora', async () => {
  await jogo(MEIO_DIA, true)
  em('2027-01-29T22:00:00Z')
  expect((await buscarProximosJogos([seasonId])).has(seasonId)).toBe(true)
  em('2027-01-30T07:00:00Z')
  expect((await buscarProximosJogos([seasonId])).has(seasonId)).toBe(false)
})

describe('bolão', () => {
  it('fecha 1 hora antes; sem hora, à 0h do dia do jogo', () => {
    expect(fechamentoDoPalpite({ utcDate: MEIO_DIA, kickoffTbd: false })).toEqual(new Date('2027-01-29T14:00:00Z'))
    expect(fechamentoDoPalpite({ utcDate: MEIO_DIA, kickoffTbd: true })).toEqual(new Date('2027-01-29T03:00:00Z'))
  })

  it('a rota aceita o palpite na véspera e recusa no dia do jogo sem hora', async () => {
    const m = await jogo(MEIO_DIA, true)
    await prisma.user.create({ data: { id: 'e9-u', email: 'e9@teste.local' } })
    const b = await prisma.bolao.create({ data: { id: `${PREFIXO}b`, nome: 'B', competitionId: (await prisma.season.findUniqueOrThrow({ where: { id: seasonId } })).competitionId, seasonId } })
    const enviar = async () => (await palpitar(new NextRequest('http://localhost', { method: 'POST', body: JSON.stringify({ matchId: m.id, golsMandante: 1, golsVisitante: 0 }) }), { params: { bolaoId: b.id } })).status
    em('2027-01-29T02:59:00Z')
    expect(await enviar()).toBe(200)
    em('2027-01-29T03:00:00Z')
    expect(await enviar()).toBe(403)
  })
})
