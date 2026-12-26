// @vitest-environment jsdom
import { createElement } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DashboardLigaClient } from '@/app/(dashboard)/dashboard/ligas/[slug]/DashboardLigaClient'
import { PainelOddsMercado } from '@/components/ligas/PainelOddsMercado'
import { calcularMediasTimeDescritivas } from '@/lib/analytics'
import { buildTeamMatchStats } from '@/lib/analytics/estatisticas-builder'

/**
 * A tela com a rede na mão do teste: cada requisição fica pendente até `responder`/`cair`, e o
 * cancelamento é ignorado de propósito, para provar que a resposta atrasada também é descartada.
 */
interface Pedido {
  url: URL
  signal?: AbortSignal | null
  responder: (corpo: unknown, status?: number) => Promise<void>
  cair: () => Promise<void>
}
let pedidos: Pedido[] = []

const TIMES = ['a', 'b', 'c', 'd'].map(id => ({ id, name: `Time ${id.toUpperCase()}`, shortName: null, logoUrl: null }))
const time = (id: string) => ({ id, name: `Time ${id.toUpperCase()}`, shortName: null, displayName: `Time ${id.toUpperCase()}`, logo: null })
const PROXIMAS = {
  data: {
    rodadaAtual: '17',
    partidas: [
      { id: 'ab', round: '17', date: '2026-12-27T15:00:00.000Z', homeTeam: time('a'), awayTeam: time('b') },
      { id: 'cd', round: '17', date: '2026-12-27T17:30:00.000Z', homeTeam: time('c'), awayTeam: time('d') },
    ],
  },
}

/** Time A contra o Time X em 16 rodadas, alternando casa e fora; Time B idem, no mando inverso. */
function partidas(semRodada = false) {
  return Array.from({ length: 16 }, (_, i) => ['a', 'b'].map(id => {
    const emCasa = (i % 2 === 0) === (id === 'a')
    return {
      id: `${id}${i + 1}`,
      round: semRodada ? null : i + 1,
      utcDate: new Date(Date.UTC(2026, 7, 1 + i * 7, 15)).toISOString(),
      homeTeamId: emCasa ? id : 'x', awayTeamId: emCasa ? 'x' : id,
      homeTeamName: emCasa ? id : 'X', awayTeamName: emCasa ? 'X' : id,
      fthg: 1, ftag: 0, stats: null,
    }
  })).flat()
}

/** `usados` é só o número que identifica o confronto na tela; `matchIds` é o que o gráfico mostra. */
const resumo = (teamId: string, usados: number, contexto: string, lado: 'homeTeamId' | 'awayTeamId') => ({
  teamId, total: usados, usados, foraPeriodo: 0, foraFaixaOdds: 0, semOdd: 0,
  matchIds: partidas()
    .filter(p => (contexto === 'GERAL' ? p.homeTeamId === teamId || p.awayTeamId === teamId : p[lado] === teamId))
    .map(p => p.id),
})

const corpoPrevisao = (home: string, away: string) => ({
  data: {
    previsaoDisponivel: false,
    motivoIndisponivel: `MOTIVO ${home}x${away}`,
    modelo: 'AUTO',
    medias: {
      home: calcularMediasTimeDescritivas(home, []), away: calcularMediasTimeDescritivas(away, []),
      liga: { muH: 1.5, muA: 1.2, varH: 1, varA: 1, totalJogos: 30 },
    },
    forcas: { home: { fcAtC: 1, fcDfC: 1, fcAtV: 1, fcDfV: 1 }, away: { fcAtC: 1, fcDfC: 1, fcAtV: 1, fcDfV: 1 } },
    xgDisponivel: false, xgJogosDisponiveis: 0,
    oddsFaixasDisponiveisCasa: [], oddsFaixasDisponiveisVisitante: [],
    confronto: null,
  },
})
const corpoEstatisticas = (home: string, away: string, usados: number, contexto = 'CASA_VISITANTE') => ({
  data: {
    homeStats: buildTeamMatchStats(home, home, []), awayStats: buildTeamMatchStats(away, away, []), notaXg: null,
    amostra: { filtrosAtivos: false, contexto, home: resumo(home, usados, contexto, 'homeTeamId'), away: resumo(away, usados, contexto, 'awayTeamId') },
  },
})
const corpoJogadores = (jogosDepois: number) => ({
  data: { home: null, away: null, coverage: {}, atualizacao: { ultimaData: '2026-10-15T23:00:00.000Z', jogosDepois } },
})

const doConfronto = (rota: string, home: string) =>
  pedidos.filter(p => p.url.pathname.endsWith(`/${rota}`) &&
    (p.url.searchParams.get('homeTeamId') === home || p.url.searchParams.get('time')?.startsWith(`${home},`)))
async function pedido(rota: string, home: string): Promise<Pedido> {
  await waitFor(() => expect(doConfronto(rota, home).length).toBeGreaterThan(0))
  return doConfronto(rota, home).at(-1)!
}

const texto = () => document.body.textContent ?? ''
const abrirAba = (nome: RegExp) => fireEvent.mouseDown(screen.getByRole('tab', { name: nome }), { button: 0 })
const calcular = () => fireEvent.click(screen.getByRole('button', { name: /Calcular Previsão/ }))
/** Escolhe o confronto pela lista de próximas partidas. */
const escolher = async (mandante: string) => {
  const nome = await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.textContent === mandante && !!el.closest('button')?.textContent?.includes('Rodada'))
  fireEvent.click(nome.closest('button')!)
}

function montar(props: Record<string, unknown> = {}) {
  return render(createElement(DashboardLigaClient, {
    liga: { id: 'l', name: 'Liga', slug: 'liga', country: null, logoUrl: null, temporada: '2026' },
    estado: { tipo: 'EM_ANDAMENTO' },
    times: TIMES, mediasLiga: null, maxRodada: 16, totalJogos: 32, partidasIniciais: partidas(), dispersao: null,
    ...props,
  } as any))
}

/** Abre a tela com A x B escolhido e todas as buscas respondidas. */
async function telaComAxB(props: Record<string, unknown> = {}) {
  montar(props)
  await escolher('Time A')
  calcular()
  await (await pedido('previsao', 'a')).responder(corpoPrevisao('a', 'b'))
  await (await pedido('estatisticas', 'a')).responder(corpoEstatisticas('a', 'b', 111))
  await (await pedido('jogadores', 'a')).responder(corpoJogadores(333))
}

beforeEach(() => {
  pedidos = []
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('fetch', vi.fn((alvo: string, init?: RequestInit) => {
    const url = new URL(alvo, 'http://teste.local')
    if (url.pathname.endsWith('/proximas')) return Promise.resolve(new Response(JSON.stringify(PROXIMAS)))
    return new Promise<Response>((ok, erro) => {
      pedidos.push({
        url, signal: init?.signal,
        responder: (corpo, status = 200) => act(async () => { ok(new Response(JSON.stringify(corpo), { status })) }),
        cair: () => act(async () => { erro(new TypeError('Failed to fetch')) }),
      })
    })
  }))
})

describe('aviso da base dos números', () => {
  const base = { seasonId: 's', torneio: 'Apertura 2026', torneioAtual: 'Clausura 2027', jogos: 167, ultimoJogo: '13/12/2026' }

  it('diz de qual torneio vêm os números antes mesmo do cálculo', () => {
    montar({ base, totalJogos: 0 })
    expect(screen.getByRole('alert').textContent).toContain('Números com base no Apertura 2026')
    expect(texto()).toContain('só os 167 jogos do Apertura 2026, até 13/12/2026')
  })

  it('temporada nova sem amostra diz o motivo; com amostra ou encerrada, nada', () => {
    montar({ totalJogos: 0, partidasIniciais: [] })
    expect(texto()).toContain('A temporada 2026 ainda não tem jogo encerrado')
    cleanup()
    montar({ totalJogos: 1 })
    expect(texto()).toContain('A temporada 2026 tem só 1 jogo encerrado.')
    cleanup()
    montar({ totalJogos: 20 })
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
    montar({ totalJogos: 6, estado: { tipo: 'ENCERRADA', rotulo: 'Temporada encerrada', ultimoJogo: '01/01/2026' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('trocar de confronto', () => {
  it('limpa previsão, estatísticas e jogadores do confronto anterior', async () => {
    await telaComAxB()
    expect(texto()).toContain('MOTIVO axb')
    await escolher('Time C')
    expect(texto()).not.toContain('MOTIVO axb')
    expect(screen.queryByRole('tab', { name: /Principal/ })).toBeNull()

    // Nas abas do confronto novo, antes de a resposta chegar, também não
    calcular()
    await (await pedido('previsao', 'c')).responder(corpoPrevisao('c', 'd'))
    abrirAba(/Gols \/ xG/)
    expect(texto()).not.toContain('111 jogos')
    expect(texto()).toContain('Carregando estatísticas')
    abrirAba(/Jogadores/)
    expect(texto()).not.toContain('333 jogos')
  })

  it('limpa a mensagem de erro', async () => {
    await telaComAxB()
    abrirAba(/Gols \/ xG/)
    fireEvent.click(screen.getByRole('button', { name: /Contexto: Geral/ }))
    await (await pedido('estatisticas', 'a')).cair()
    expect(screen.getByRole('alert')).toBeTruthy()
    await escolher('Time C')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('no meio do carregamento, resposta atrasada das três buscas é descartada', async () => {
    montar()
    await escolher('Time A')
    calcular()
    const previsaoAB = await pedido('previsao', 'a')
    const estatisticasAB = await pedido('estatisticas', 'a')

    await escolher('Time C')
    // O botão volta a valer na hora: não espera a busca do confronto abandonado
    calcular()
    await (await pedido('previsao', 'c')).responder(corpoPrevisao('c', 'd'))
    await (await pedido('estatisticas', 'c')).responder(corpoEstatisticas('c', 'd', 222))
    await (await pedido('jogadores', 'c')).responder(corpoJogadores(444))

    await previsaoAB.responder(corpoPrevisao('a', 'b'))
    await estatisticasAB.responder(corpoEstatisticas('a', 'b', 111))

    expect(previsaoAB.signal?.aborted).toBe(true)
    expect(estatisticasAB.signal?.aborted).toBe(true)
    expect(doConfronto('jogadores', 'a')).toHaveLength(0)
    expect(texto()).toContain('MOTIVO cxd')
    expect(texto()).not.toContain('MOTIVO axb')
    abrirAba(/Gols \/ xG/)
    expect(texto()).toContain('222 jogos')
    expect(texto()).not.toContain('111 jogos')
    abrirAba(/Jogadores/)
    expect(texto()).toContain('444 jogos')
  })

  it('jogadores do confronto antigo, atrasados, não entram no novo', async () => {
    montar()
    await escolher('Time A')
    calcular()
    await (await pedido('previsao', 'a')).responder(corpoPrevisao('a', 'b'))
    const jogadoresAB = await pedido('jogadores', 'a')

    await escolher('Time C')
    calcular()
    await (await pedido('previsao', 'c')).responder(corpoPrevisao('c', 'd'))
    await (await pedido('jogadores', 'c')).responder(corpoJogadores(444))
    await jogadoresAB.responder(corpoJogadores(333))

    expect(jogadoresAB.signal?.aborted).toBe(true)
    abrirAba(/Jogadores/)
    expect(texto()).toContain('444 jogos')
    expect(texto()).not.toContain('333 jogos')
  })

  it('falha atrasada do confronto antigo não vira erro no novo', async () => {
    montar()
    await escolher('Time A')
    calcular()
    const antigos = [await pedido('previsao', 'a'), await pedido('estatisticas', 'a')]
    await escolher('Time C')
    calcular()
    await (await pedido('previsao', 'c')).responder(corpoPrevisao('c', 'd'))
    for (const p of antigos) await p.cair()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(texto()).toContain('MOTIVO cxd')
  })
})

describe('odds de mercado', () => {
  it('as do confronto antigo, atrasadas, não entram no cálculo de valor do novo', async () => {
    const aoMudar = vi.fn()
    const painel = (home: string, away: string) =>
      createElement(PainelOddsMercado, { slug: 'liga', homeTeamId: home, awayTeamId: away, onOddsChange: aoMudar })
    const corpo = (home: number) => ({
      data: { matchId: 'm', mercados: { x1x2: { home, draw: 3, away: 4 }, btts: { yes: 2, no: 2 }, overUnder: {} } },
    })
    const { rerender } = render(painel('a', 'b'))
    const antiga = await pedido('odds-mercado', 'a')
    rerender(painel('c', 'd'))
    await (await pedido('odds-mercado', 'c')).responder(corpo(2.22))
    await antiga.responder(corpo(1.11))
    expect(aoMudar.mock.calls.map(([o]) => o?.x1x2.home)).toEqual([2.22])
  })
})

describe('mesmo confronto', () => {
  it('trocar o contexto duas vezes fica com a última resposta pedida, não com a última a chegar', async () => {
    await telaComAxB()
    abrirAba(/Gols \/ xG/)
    fireEvent.click(screen.getByRole('button', { name: /Contexto: Geral/ }))
    const geral = await pedido('estatisticas', 'a')
    fireEvent.click(screen.getByRole('button', { name: /Contexto: Casa\/Fora/ }))
    await (await pedido('estatisticas', 'a')).responder(corpoEstatisticas('a', 'b', 555))
    await geral.responder(corpoEstatisticas('a', 'b', 999, 'GERAL'))
    expect(texto()).toContain('555 jogos em casa')
    expect(texto()).not.toContain('999')
  })
})

describe('falha de cada busca aparece na aba dela', () => {
  const alerta = () => within(screen.getByRole('alert'))

  it('previsão: erro na aba Principal, e as outras abas seguem', async () => {
    montar()
    await escolher('Time A')
    calcular()
    await (await pedido('previsao', 'a')).responder({ error: 'INTERNAL_SERVER_ERROR', message: 'Nenhum histórico disponível' }, 500)
    expect(alerta().getByText(/Não foi possível carregar a previsão/)).toBeTruthy()
    // Falha não pode ser contada como falta de histórico
    expect(texto()).not.toContain('Nenhum histórico')

    await (await pedido('estatisticas', 'a')).responder(corpoEstatisticas('a', 'b', 111))
    abrirAba(/Gols \/ xG/)
    expect(texto()).toContain('111 jogos')
    await (await pedido('jogadores', 'a')).responder(corpoJogadores(333))
    abrirAba(/Jogadores/)
    expect(texto()).toContain('333 jogos')

    abrirAba(/Principal/)
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }))
    await (await pedido('previsao', 'a')).responder(corpoPrevisao('a', 'b'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(texto()).toContain('MOTIVO axb')
  })

  it('estatísticas: erro nas quatro abas que dependem dela, com nova tentativa', async () => {
    montar()
    await escolher('Time A')
    calcular()
    await (await pedido('previsao', 'a')).responder(corpoPrevisao('a', 'b'))
    await (await pedido('estatisticas', 'a')).responder({ error: 'X', message: 'interno' }, 500)
    for (const aba of [/Odds \/ Profit/, /Gols \/ xG/, /Escant/, /Over \/ Under/]) {
      abrirAba(aba)
      expect(alerta().getByText(/Não foi possível carregar as estatísticas/)).toBeTruthy()
      expect(texto()).not.toContain('Carregando estatísticas')
    }
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }))
    await (await pedido('estatisticas', 'a')).responder(corpoEstatisticas('a', 'b', 111))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(texto()).toContain('111 jogos')
  })

  it('jogadores: erro na aba Jogadores, distinto de "sem dados"', async () => {
    montar()
    await escolher('Time A')
    calcular()
    await (await pedido('previsao', 'a')).responder(corpoPrevisao('a', 'b'))
    await (await pedido('jogadores', 'a')).cair()
    abrirAba(/Jogadores/)
    expect(alerta().getByText(/Não foi possível carregar os jogadores/)).toBeTruthy()
    expect(texto()).not.toContain('não disponíveis para este confronto')
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }))
    await (await pedido('jogadores', 'a')).responder(corpoJogadores(333))
    expect(texto()).toContain('333 jogos')
  })
})

describe('gráfico de evolução', () => {
  it('Casa/Fora é o padrão, diz isso, e "Todos os jogos" mostra os 16 de cada time', async () => {
    await telaComAxB()
    expect(texto()).toContain('só Time A em casa (8 jogos) e Time B fora (8 jogos)')
    fireEvent.click(screen.getByRole('button', { name: 'Todos os jogos' }))
    expect(texto()).toContain('todos os jogos de Time A (16) e Time B (16)')
    const geral = await pedido('estatisticas', 'a')
    expect(geral.url.searchParams.get('mandoContext')).toBe('GERAL')
    await geral.responder(corpoEstatisticas('a', 'b', 111, 'GERAL'))
    expect(texto()).toContain('todos os jogos de Time A (16) e Time B (16)')
    expect(texto()).toContain('Rodada de cada jogo')
  })

  it('liga sem rodada usa a data', async () => {
    await telaComAxB({ partidasIniciais: partidas(true) })
    expect(texto()).toContain('Data de cada jogo')
    expect(texto()).not.toMatch(/null|undefined|NaN/)
  })
})
