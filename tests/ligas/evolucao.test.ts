import { describe, expect, it } from 'vitest'
import { eixoEvolucao } from '@/lib/ligas/evolucao'

const jogo = (round: number | null, dia: number) => ({ round, utcDate: new Date(Date.UTC(2026, 9, dia, 18)).toISOString() })

describe('eixoEvolucao', () => {
  it('Casa/Fora: cada time com a sua rodada no mesmo ponto', () => {
    const eixo = eixoEvolucao([jogo(1, 1), jogo(3, 15)], [jogo(2, 8), jogo(4, 22), jogo(5, 29)])
    expect(eixo).toEqual({
      tipo: 'RODADA',
      coincidem: false,
      pontos: [
        { mandante: 'R1', visitante: 'R2' },
        { mandante: 'R3', visitante: 'R4' },
        { mandante: null, visitante: 'R5' },
      ],
    })
  })

  it('todos os jogos na mesma rodada: um rótulo só', () => {
    expect(eixoEvolucao([jogo(1, 1), jogo(2, 8)], [jogo(1, 2), jogo(2, 9)]).coincidem).toBe(true)
  })

  it('um jogo sem rodada, ou com a rodada 0 da MLS, leva o eixo inteiro para a data', () => {
    for (const semRodada of [null, 0]) {
      const eixo = eixoEvolucao([jogo(5, 1), jogo(semRodada, 8)], [jogo(5, 2)])
      expect(eixo.tipo).toBe('DATA')
      expect(eixo.pontos).toEqual([{ mandante: '01/10', visitante: '02/10' }, { mandante: '08/10', visitante: null }])
    }
  })

  it('dois torneios na página (Liga MX): sempre a data, porque as rodadas se repetem', () => {
    const doApertura = { ...jogo(3, 1), torneio: 'Apertura 2026' }
    expect(eixoEvolucao([doApertura], [doApertura]).pontos[0].mandante).toBe('01/10')
  })

  it('a data é a de São Paulo', () => {
    expect(eixoEvolucao([{ round: null, utcDate: '2026-10-12T01:30:00.000Z' }], []).pontos[0].mandante).toBe('11/10')
  })
})
