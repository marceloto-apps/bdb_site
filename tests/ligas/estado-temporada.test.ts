import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { estadoTemporada, inicioDaBusca, type EstadoTemporada } from '@/lib/ligas/estado-temporada'
import { AvisoSemAgenda } from '@/components/ligas/AvisoSemAgenda'
import { LigaCard } from '@/components/ligas/LigaCard'
import { SeletorConfronto } from '@/components/ligas/SeletorConfronto'

const fim = new Date('2026-12-04T00:30:00Z') // 03/12 em Brasília
const jogo = new Date('2027-01-08T01:00:00Z') // 07/01 em Brasília

const andamento = estadoTemporada({ endDate: null, jogosDisputados: 10, proximoJogo: jogo })
const recesso = estadoTemporada({ endDate: null, jogosDisputados: 10, proximoJogo: null })
const encerrada = estadoTemporada({ endDate: fim, jogosDisputados: 380, proximoJogo: null })
const aIniciar = estadoTemporada({ endDate: null, jogosDisputados: 0, proximoJogo: jogo })

describe('estadoTemporada', () => {
  it('dá os quatro estados, com a data no fuso de Brasília', () => {
    expect(andamento).toEqual({ tipo: 'EM_ANDAMENTO', rotulo: 'Em andamento' })
    expect(recesso).toEqual({ tipo: 'EM_RECESSO', rotulo: 'Em recesso' })
    expect(encerrada).toEqual({ tipo: 'ENCERRADA', rotulo: 'Temporada encerrada', ultimoJogo: '03/12/2026' })
    expect(aIniciar).toEqual({ tipo: 'A_INICIAR', rotulo: 'Início em 07/01' })
  })

  it('jogo novo na agenda vence a marca de encerrada', () => {
    expect(estadoTemporada({ endDate: fim, jogosDisputados: 380, proximoJogo: jogo }).tipo).toBe('EM_ANDAMENTO')
  })

  it('sem a marca, falta de agenda é recesso, nunca encerramento', () => {
    expect(estadoTemporada({ endDate: null, jogosDisputados: 380, proximoJogo: null }).tipo).toBe('EM_RECESSO')
    expect(estadoTemporada({ endDate: null, jogosDisputados: 0, proximoJogo: null }).tipo).toBe('EM_RECESSO')
  })

  it('jogo em campo ainda conta como agenda por 3 horas', () => {
    expect(inicioDaBusca(new Date('2026-12-26T18:00:00Z'))).toEqual(new Date('2026-12-26T15:00:00Z'))
  })
})

describe('telas', () => {
  const aviso = (estado: EstadoTemporada) => renderToStaticMarkup(createElement(AvisoSemAgenda, { estado }))
  const cartao = (estado: EstadoTemporada) => renderToStaticMarkup(createElement(LigaCard, {
    nome: 'Liga', slug: 'liga', pais: null, logoUrl: null, temporada: '2026', totalJogos: 10, tier: 'FREE', disponivel: true, estado,
  }))
  const seletor = (estado: EstadoTemporada) => renderToStaticMarkup(createElement(SeletorConfronto, {
    slug: 'liga', estado, times: [], onConfrontoDefinido: () => {}, onCalcular: () => {}, isCalculando: false,
  }))

  it('recesso diz que não há jogo por ora, sem falar em fim', () => {
    expect(aviso(recesso)).toContain('Não há jogo agendado por ora')
    expect(aviso(recesso)).not.toMatch(/encerr|termin/i)
  })

  it('encerrada troca "Próximas Partidas" pelo aviso e mantém a escolha de confronto', () => {
    const html = seletor(encerrada)
    expect(html).not.toContain('Próximas Partidas')
    expect(html).toContain('A temporada terminou.')
    expect(html).toContain('03/12/2026')
    expect(html).toContain('Escolha de Confronto')
    expect(seletor(andamento)).toContain('Próximas Partidas')
  })

  it('o cartão mostra o rótulo do estado', () => {
    for (const e of [andamento, recesso, encerrada, aIniciar]) expect(cartao(e)).toContain(e.rotulo)
  })
})
