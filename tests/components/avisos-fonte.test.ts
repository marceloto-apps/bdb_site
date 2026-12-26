import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { NotaFonteXg } from '@/components/ligas/NotaFonteXg'
import { AvisoDataJogadores } from '@/components/ligas/partida/AvisoDataJogadores'

const aviso = (atualizacao: any) => renderToStaticMarkup(createElement(AvisoDataJogadores, { atualizacao }))

describe('NotaFonteXg', () => {
  it('mostra a nota, ou nada', () => {
    expect(renderToStaticMarkup(createElement(NotaFonteXg, { nota: 'xG: TheStatsAPI até 15/10/2026, FutOdds depois.' }))).toContain('FutOdds depois')
    expect(renderToStaticMarkup(createElement(NotaFonteXg, { nota: null }))).toBe('')
  })
})

describe('AvisoDataJogadores', () => {
  it('data do último dado e jogos que ficaram de fora', () => {
    expect(aviso({ ultimaData: '2026-10-15T23:00:00.000Z', jogosDepois: 20 }))
      .toContain('Estatísticas por jogador até 15/10/2026. 20 jogos destes times depois dessa data não entram')
    expect(aviso({ ultimaData: '2026-10-15T23:00:00.000Z', jogosDepois: 1 })).toContain('1 jogo destes times depois dessa data não entra ')
    expect(aviso({ ultimaData: '2026-10-15T23:00:00.000Z', jogosDepois: 0 })).toMatch(/até 15\/10\/2026\.</)
  })
  it('sem dado nenhum', () => {
    expect(aviso({ ultimaData: null, jogosDepois: 9 })).toContain('Não há estatística por jogador destes times')
    expect(aviso({ ultimaData: null, jogosDepois: 0 })).toBe('')
    expect(aviso(undefined)).toBe('')
  })
})
