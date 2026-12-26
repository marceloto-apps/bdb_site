import { describe, expect, it } from 'vitest'
import { normalizarXg, notaFontesXg, xgDoJogo, type LinhaXg } from '@/lib/analytics/xg-jogo'
import { calcularMediasLigaXG, calcularMediasTimeXGDescritivas } from '@/lib/analytics/medias'
import { buildTeamMatchStats } from '@/lib/analytics/estatisticas-builder'

const VAZIA: LinhaXg = {
  homeXg: null, awayXg: null, homeXgFutodds: null, awayXgFutodds: null,
  homeXgFirstHalf: null, awayXgFirstHalf: null, homeXgSecondHalf: null, awayXgSecondHalf: null,
  homeXgFutoddsFirstHalf: null, awayXgFutoddsFirstHalf: null,
}
const linha = (v: Partial<LinhaXg>): LinhaXg => ({ ...VAZIA, ...v })
const semEt = { ethg: null }

const TSA = { homeXg: 1.5, awayXg: 0.7, homeXgFirstHalf: 0.6, awayXgFirstHalf: 0.2, homeXgSecondHalf: 0.9, awayXgSecondHalf: 0.5 }
const FUT = { homeXgFutodds: 1.3, awayXgFutodds: 0.6, homeXgFutoddsFirstHalf: 0.5, awayXgFutoddsFirstHalf: 0.1 }

describe('xgDoJogo', () => {
  it('só TheStatsAPI', () => {
    expect(xgDoJogo(linha(TSA), semEt)).toEqual({
      home: 1.5, away: 0.7, primeiroTempo: { home: 0.6, away: 0.2 }, segundoTempo: { home: 0.9, away: 0.5 }, fonte: 'THESTATSAPI',
    })
  })

  it('só FutOdds: o 2º tempo é o jogo inteiro menos o 1º', () => {
    expect(xgDoJogo(linha(FUT), semEt)).toEqual({
      home: 1.3, away: 0.6, primeiroTempo: { home: 0.5, away: 0.1 }, segundoTempo: { home: 0.8, away: 0.5 }, fonte: 'FUTODDS',
    })
  })

  it('as duas presentes: TheStatsAPI inteira, sem somar nem misturar', () => {
    expect(xgDoJogo(linha({ ...TSA, ...FUT }), semEt)).toEqual(xgDoJogo(linha(TSA), semEt))
  })

  it('as duas presentes e a TheStatsAPI sem os tempos: não completa com a outra fonte', () => {
    const xg = xgDoJogo(linha({ homeXg: 1.5, awayXg: 0.7, ...FUT }), semEt)
    expect(xg).toMatchObject({ home: 1.5, away: 0.7, primeiroTempo: null, segundoTempo: null, fonte: 'THESTATSAPI' })
  })

  it('0 e 0 da TheStatsAPI é "não medido": cai para a FutOdds, ou fica sem xG', () => {
    const zeros = { homeXg: 0, awayXg: 0, homeXgFirstHalf: 0, awayXgFirstHalf: 0, homeXgSecondHalf: 0, awayXgSecondHalf: 0 }
    expect(xgDoJogo(linha({ ...zeros, ...FUT }), semEt)).toMatchObject({ home: 1.3, away: 0.6, fonte: 'FUTODDS' })
    expect(xgDoJogo(linha(zeros), semEt)).toEqual({ home: null, away: null, primeiroTempo: null, segundoTempo: null, fonte: null })
  })

  it('zero de um lado só é valor', () => {
    expect(xgDoJogo(linha({ ...FUT, homeXg: 0, awayXg: 2.1 }), semEt)).toMatchObject({ home: 0, away: 2.1, fonte: 'THESTATSAPI' })
    expect(xgDoJogo(linha({ homeXgFutodds: 0.4, awayXgFutodds: 0 }), semEt)).toMatchObject({ home: 0.4, away: 0, fonte: 'FUTODDS' })
  })

  it('um lado nulo não serve: usa a outra fonte inteira', () => {
    expect(xgDoJogo(linha({ ...FUT, homeXg: 1.5 }), semEt)).toMatchObject({ home: 1.3, away: 0.6, fonte: 'FUTODDS' })
  })

  it('nenhuma fonte, ou jogo sem linha de stats', () => {
    expect(xgDoJogo(linha({}), semEt).fonte).toBeNull()
    expect(xgDoJogo(null, semEt)).toMatchObject({ home: null, away: null, fonte: null })
  })

  it('tempos 0-0 nos dois com total positivo: os tempos é que não foram medidos', () => {
    const xg = xgDoJogo(linha({ homeXg: 1.5, awayXg: 0.7, homeXgFirstHalf: 0, awayXgFirstHalf: 0, homeXgSecondHalf: 0, awayXgSecondHalf: 0 }), semEt)
    expect(xg).toMatchObject({ home: 1.5, primeiroTempo: null, segundoTempo: null })
  })

  it('um tempo 0-0 com o outro positivo é valor', () => {
    const xg = xgDoJogo(linha({ homeXg: 1.5, awayXg: 0.7, homeXgFirstHalf: 1.5, awayXgFirstHalf: 0.7, homeXgSecondHalf: 0, awayXgSecondHalf: 0 }), semEt)
    expect(xg.segundoTempo).toEqual({ home: 0, away: 0 })
  })

  describe('prorrogação (ethg não nulo)', () => {
    it('não usa o jogo inteiro da FutOdds, que é de 120 min; o 1º tempo serve', () => {
      expect(xgDoJogo(linha(FUT), { ethg: 2 })).toEqual({
        home: null, away: null, primeiroTempo: { home: 0.5, away: 0.1 }, segundoTempo: null, fonte: 'FUTODDS',
      })
    })
    it('vale também com 0 gols na prorrogação e com a fonte pedida', () => {
      expect(xgDoJogo(linha(FUT), { ethg: 0 }).home).toBeNull()
      expect(xgDoJogo(linha(FUT), { ethg: 0, fonte: 'FUTODDS' }).home).toBeNull()
    })
    it('TheStatsAPI: 1º + 2º tempo, não o jogo inteiro', () => {
      const xg = xgDoJogo(linha({ ...TSA, homeXg: 2.4, awayXg: 1.9, ...FUT }), { ethg: 1 })
      expect(xg).toEqual({
        home: 1.5, away: 0.7, primeiroTempo: { home: 0.6, away: 0.2 }, segundoTempo: { home: 0.9, away: 0.5 }, fonte: 'THESTATSAPI',
      })
    })
    it('TheStatsAPI sem os dois tempos medidos: fica o jogo inteiro', () => {
      const zerados = { homeXgFirstHalf: 0, awayXgFirstHalf: 0, homeXgSecondHalf: 0, awayXgSecondHalf: 0 }
      for (const tempos of [{}, zerados, { homeXgFirstHalf: 0.6, awayXgFirstHalf: 0.2 }]) {
        const s = linha({ homeXg: 2.4, awayXg: 1.9, ...tempos })
        expect(xgDoJogo(s, { ethg: 0 })).toMatchObject({ home: 2.4, away: 1.9, segundoTempo: null, fonte: 'THESTATSAPI' })
        expect(xgDoJogo(s, { ethg: 0, fonte: 'THESTATSAPI' }).home).toBe(2.4)
        expect(xgDoJogo({ ...s, ...FUT }, { ethg: 0 })).toEqual(xgDoJogo(s, { ethg: 0 }))
      }
    })
  })

  describe('fonte isolada', () => {
    const ambas = linha({ ...TSA, ...FUT })
    it('devolve a pedida mesmo com as duas presentes', () => {
      expect(xgDoJogo(ambas, { ...semEt, fonte: 'THESTATSAPI' })).toMatchObject({ home: 1.5, away: 0.7, fonte: 'THESTATSAPI' })
      expect(xgDoJogo(ambas, { ...semEt, fonte: 'FUTODDS' })).toMatchObject({ home: 1.3, away: 0.6, fonte: 'FUTODDS' })
    })
    it('não cai para a outra quando a pedida falta', () => {
      expect(xgDoJogo(linha(FUT), { ...semEt, fonte: 'THESTATSAPI' }).fonte).toBeNull()
      expect(xgDoJogo(linha(TSA), { ...semEt, fonte: 'FUTODDS' }).fonte).toBeNull()
    })
  })
})

describe('nenhuma partida com as duas fontes', () => {
  // Todas as combinações de nulo, zero e valor nas quatro colunas, com e sem prorrogação.
  // Os valores das fontes são disjuntos: qualquer soma, média ou lado trocado seria percebido.
  const casos = [null, 0, 1].flatMap((a) => [null, 0, 2].flatMap((b) => [null, 0, 40].flatMap((c) => [null, 0, 80].flatMap((d) =>
    [null, 1].map((ethg) => ({ ethg, stats: linha({ homeXg: a, awayXg: b, homeXgFutodds: c, awayXgFutodds: d }) }))
  ))))

  it('o par é sempre o de uma fonte só, a mesma nos dois lados, e bate com a origem', () => {
    expect(casos).toHaveLength(162)
    for (const { ethg, stats } of casos) {
      const xg = xgDoJogo(stats, { ethg })
      const par = [xg.home, xg.away]
      if (xg.home === null) expect(xg.away).toBeNull()
      else expect(par).toEqual(xg.fonte === 'THESTATSAPI' ? [stats.homeXg, stats.awayXg] : [stats.homeXgFutodds, stats.awayXgFutodds])
    }
  })

  it('depois de normalizar, a outra fonte não está mais no objeto', () => {
    const n = normalizarXg({ id: 'm1', ethg: null, stats: { ...linha({ ...TSA, ...FUT }), homeCorners: 5 } })
    expect(Object.keys(n.stats!).filter((k) => k.includes('Futodds'))).toEqual([])
    expect(n.stats).toMatchObject({ homeXg: 1.5, awayXg: 0.7, homeXgFirstHalf: 0.6, awayXgSecondHalf: 0.5, fonteXg: 'THESTATSAPI', homeCorners: 5 })
    expect(n.id).toBe('m1')
  })

  it('normalizar não altera a linha original e aceita jogo sem stats', () => {
    const jogo = { ethg: null, stats: linha(FUT) }
    normalizarXg(jogo)
    expect(jogo.stats).toEqual(linha(FUT))
    expect(normalizarXg({ ethg: null, stats: null }).stats).toBeNull()
  })
})

describe('mesma partida, mesmo número em todos os cálculos', () => {
  // 24 jogos de T em casa: um terço só TheStatsAPI, um terço com as duas, um terço só FutOdds
  const jogos = Array.from({ length: 24 }, (_, i) => normalizarXg({
    id: `m${i}`, homeTeamId: 'T', awayTeamId: `r${i}`, fthg: 1, ftag: 1, hthg: 0, htag: 0, ethg: null, odds: [],
    utcDate: new Date(Date.UTC(2026, 8, i + 1)),
    stats: linha({
      ...(i % 3 !== 2 ? { homeXg: 1 + i / 10, awayXg: 0.5 } : {}),
      ...(i % 3 !== 0 ? { homeXgFutodds: 50 + i, awayXgFutodds: 30 } : {}),
    }),
  }))
  const esperado = jogos.reduce((s, _, i) => s + (i % 3 !== 2 ? 1 + i / 10 : 50 + i), 0) / 24

  it('liga, time e estatísticas dão a média dos valores escolhidos', () => {
    expect(calcularMediasLigaXG(jogos)).toMatchObject({ totalJogos: 24 })
    expect(calcularMediasLigaXG(jogos).muH).toBeCloseTo(esperado, 10)
    expect(calcularMediasTimeXGDescritivas('T', jogos)!.xgFC).toBeCloseTo(esperado, 10)
    const est = buildTeamMatchStats('T', 'T', jogos).goalsXgShots
    expect(est.xgFT.sampleSize).toBe(24)
    expect(est.xgFT.average).toBeCloseTo(esperado, 10)
  })
})

describe('notaFontesXg', () => {
  const j = (dia: string, fonteXg: 'THESTATSAPI' | 'FUTODDS' | null) => ({
    utcDate: `${dia}T18:00:00Z`, stats: { homeXg: fonteXg ? 1 : null, fonteXg },
  })

  it('troca limpa', () => {
    expect(notaFontesXg([j('2026-10-20', 'FUTODDS'), j('2026-10-15', 'THESTATSAPI'), j('2026-09-01', 'THESTATSAPI')]))
      .toBe('xG: TheStatsAPI até 15/10/2026, FutOdds depois.')
  })
  it('FutOdds também em buracos anteriores', () => {
    expect(notaFontesXg([j('2026-09-01', 'FUTODDS'), j('2026-10-15', 'THESTATSAPI'), j('2026-10-20', 'FUTODDS')], 'xG da liga'))
      .toBe('xG da liga: TheStatsAPI até 15/10/2026, FutOdds depois e em 1 jogo sem medição na TheStatsAPI antes disso.')
  })
  it('FutOdds só em buracos', () => {
    expect(notaFontesXg([j('2026-09-01', 'FUTODDS'), j('2026-09-08', 'FUTODDS'), j('2026-10-15', 'THESTATSAPI')]))
      .toBe('xG: TheStatsAPI, com FutOdds em 2 jogos sem medição na TheStatsAPI (01/09/2026 a 08/09/2026).')
  })
  it('uma fonte só, ou nenhuma, não gera nota; jogo sem xG de 90 min não conta', () => {
    expect(notaFontesXg([j('2026-10-15', 'THESTATSAPI')])).toBeNull()
    expect(notaFontesXg([j('2026-10-20', 'FUTODDS'), j('2026-10-21', null)])).toBeNull()
    expect(notaFontesXg([j('2026-10-15', 'THESTATSAPI'), { utcDate: '2026-11-01T18:00:00Z', stats: { homeXg: null, fonteXg: 'FUTODDS' } }])).toBeNull()
    expect(notaFontesXg([])).toBeNull()
  })
  it('a data é a de São Paulo', () => {
    expect(notaFontesXg([{ ...j('2026-10-16', 'THESTATSAPI'), utcDate: '2026-10-16T01:00:00Z' }, j('2026-10-20', 'FUTODDS')]))
      .toContain('até 15/10/2026')
  })
})
