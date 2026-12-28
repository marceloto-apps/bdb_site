// Acesso às rotas de liga, contra o MySQL local de teste, com a liberação temporária ligada e desligada.
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import ts from 'typescript'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/prisma'

const estado = vi.hoisted(() => ({ usuario: null as string | null, liberacao: false }))

vi.mock('server-only', () => ({}))
vi.mock('@/auth', () => ({ auth: vi.fn(async () => (estado.usuario ? { user: { id: estado.usuario } } : null)) }))
// O arquivo de verdade, só com a chave TEMPORARY_ALL_LEAGUES_FREE trocada: é o que acontecerá no dia em que ela for desligada.
vi.mock('@/lib/auth/free-leagues', () => {
  const fonte = readFileSync('lib/auth/free-leagues.ts', 'utf8')
  const chave = /(TEMPORARY_ALL_LEAGUES_FREE = )(true|false)/
  if (!chave.test(fonte)) throw new Error('TEMPORARY_ALL_LEAGUES_FREE mudou de forma: ajuste este teste')
  const com = (valor: boolean) => {
    const exports: any = {}
    new Function('exports', ts.transpile(fonte.replace(chave, `$1${valor}`), { module: ts.ModuleKind.CommonJS }))(exports)
    return exports
  }
  const ligada = com(true), desligada = com(false)
  return { ...desligada, isLeagueAccessible: (slug: string, vip?: boolean) => (estado.liberacao ? ligada : desligada).isLeagueAccessible(slug, vip) }
})
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const PREFIXO = 'acesso-'
const FREE = 'division-profesional'
const VIP = 'acesso-liga-vip'
const CASA = 'acesso-bookmaker'
const MERCADO = 'acesso-mercado'
const [semPlano, basico, pro, vitalicio] = ['free', 'basico', 'pro', 'vitalicio'].map((u) => PREFIXO + u)

/** Toda rota que existir em app/api/ligas/[slug]: uma rota nova entra na conferência sozinha. */
const RAIZ = '/app/api/ligas/[slug]/'
const modulos = (import.meta as any).glob('/app/api/ligas/**/route.ts') as Record<string, () => Promise<any>>
const rotas = Object.keys(modulos).map((p) => p.replace(RAIZ, '').replace('/route.ts', '')).sort()
const CORRIGIDAS = ['odds-mercado', 'odds-mercado/historico', 'partidas/proximas']

const jogos: Record<string, { id: string; qs: string }> = {}

async function limpar() {
  await prisma.oddsMovement.deleteMany({ where: { bookmaker: { slug: CASA } } })
  await prisma.competition.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.team.deleteMany({ where: { externalId: { startsWith: PREFIXO } } })
  await prisma.bookmaker.deleteMany({ where: { slug: CASA } })
  await prisma.market.deleteMany({ where: { key: MERCADO } })
}

beforeAll(async () => {
  await limpar()
  // Planos em memória, com a regra de verdade (hasVipAccess): tests/points apaga todos os usuários do banco no meio da suíte.
  const planos: Record<string, object> = {
    [semPlano]: { plan: 'FREE', legacyAccess: null },
    [basico]: { plan: 'VIP_BASICO', legacyAccess: null },
    [pro]: { plan: 'VIP_PRO', legacyAccess: null },
    [vitalicio]: { plan: 'FREE', legacyAccess: { id: 'v' } },
  }
  vi.spyOn(prisma.user, 'findUnique').mockImplementation((async ({ where }: any) => planos[where.id] ?? null) as any)
  const casa = await prisma.bookmaker.create({ data: { name: CASA, slug: CASA } })
  const mercado = await prisma.market.create({ data: { key: MERCADO, name: MERCADO, category: 'main' } })
  for (const slug of [FREE, VIP]) {
    const [m, v] = await Promise.all(['m', 'v'].map((l) => prisma.team.create({ data: { externalId: `${PREFIXO}${slug}-${l}`, name: `${slug} ${l}` } })))
    const c = await prisma.competition.create({ data: { externalId: `${PREFIXO}${slug}`, name: slug, slug, country: 'X' } })
    const s = await prisma.season.create({ data: { externalId: `${PREFIXO}${slug}`, competitionId: c.id, year: '2027', isCurrent: true } })
    const jogo = await prisma.match.create({
      data: { externalId: `${PREFIXO}${slug}`, seasonId: s.id, homeTeamId: m.id, awayTeamId: v.id, round: 1, utcDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) },
    })
    await prisma.oddsMovement.create({ data: { matchId: jogo.id, bookmakerId: casa.id, marketId: mercado.id, selection: 'yes', odds: 1.9, capturedAt: new Date() } })
    jogos[slug] = { id: jogo.id, qs: `homeTeamId=${m.id}&awayTeamId=${v.id}&bookmaker=${CASA}` }
  }
})
afterAll(async () => { vi.restoreAllMocks(); await limpar(); await prisma.$disconnect() })
beforeEach(() => { estado.usuario = semPlano; estado.liberacao = false })

async function pedir(rota: string, slug: string, qs = jogos[slug]?.qs ?? '') {
  const { GET } = await modulos[`${RAIZ}${rota}/route.ts`]()
  const res: Response = await GET(new NextRequest(`http://localhost/api/ligas/${slug}/${rota}?${qs}`), { params: { slug } })
  return { status: res.status, corpo: await res.json() }
}
/** O jogo que a rota devolveu: prova de que o dado da liga saiu, e não só o código 200. */
const jogoDe = (corpo: any) => corpo.data?.matchId ?? corpo.data?.partidas?.[0]?.id

it('a conferência pega todas as rotas da pasta', () => {
  expect(rotas).toEqual(expect.arrayContaining([...CORRIGIDAS, 'previsao', 'times']))
})

describe.each(CORRIGIDAS)('%s, com a liberação temporária desligada', (rota) => {
  it('liga FREE: qualquer usuário logado recebe os dados', async () => {
    const r = await pedir(rota, FREE)
    expect(r.status).toBe(200)
    expect(jogoDe(r.corpo)).toBe(jogos[FREE].id)
  })

  it.each([basico, pro, vitalicio])('liga VIP com acesso (%s): recebe os dados', async (usuario) => {
    estado.usuario = usuario
    const r = await pedir(rota, VIP)
    expect(r.status).toBe(200)
    expect(jogoDe(r.corpo)).toBe(jogos[VIP].id)
  })

  it('liga VIP sem acesso: 403, sem nenhum dado', async () => {
    const r = await pedir(rota, VIP)
    expect(r).toEqual({ status: 403, corpo: { error: 'FORBIDDEN', message: 'Acesso VIP necessário.' } })
  })

  it('sem acesso, a resposta é a mesma com parâmetro errado ou faltando', async () => {
    expect((await pedir(rota, VIP, 'rodadas=99&oddsType=x')).status).toBe(403)
  })
})

describe.each(rotas)('%s, como todas as rotas de liga', (rota) => {
  it('sem login: 401', async () => {
    estado.usuario = null
    expect((await pedir(rota, FREE)).status).toBe(401)
  })

  it('liga VIP sem acesso: 403', async () => {
    expect((await pedir(rota, VIP)).status).toBe(403)
  })

  it('liga FREE sem plano e liga VIP com plano: passam da conferência de acesso', async () => {
    expect([401, 403]).not.toContain((await pedir(rota, FREE)).status)
    estado.usuario = basico
    expect([401, 403]).not.toContain((await pedir(rota, VIP)).status)
  })

  it('com a liberação temporária ligada, como hoje: liga VIP abre sem plano', async () => {
    estado.liberacao = true
    expect([401, 403]).not.toContain((await pedir(rota, VIP)).status)
  })
})
