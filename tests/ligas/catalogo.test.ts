// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CatalogoLigas, type LigaDoCatalogo } from '@/components/ligas/CatalogoLigas'
import { agruparPorRegiao, filtrarLigas, OUTRAS, regiaoDoPais } from '@/lib/ligas/catalogo'

const andamento = { tipo: 'EM_ANDAMENTO', rotulo: 'Em andamento' } as const
const encerrada = { tipo: 'ENCERRADA', rotulo: 'Temporada encerrada', ultimoJogo: '03/12/2026' } as const
const liga = (nome: string, pais: string, codigoPais: string | null, extra: Partial<LigaDoCatalogo> = {}): LigaDoCatalogo => ({
  nome, slug: `${nome}-${pais}`, pais, codigoPais, logoUrl: null, temporada: '26/27', totalJogos: 1, tier: 'VIP', disponivel: true, estado: andamento, ...extra,
})
/** Na ordem em que a página entrega: abertas, depois encerradas. */
const LIGAS = [
  liga('Premier League', 'Inglaterra', 'EN'),
  liga('Serie A', 'Itália', 'IT', { disponivel: false }),
  liga('Serie B', 'Itália', 'IT'),
  liga('Premier League', 'Egito', 'EG'),
  liga('Brasileirão Série A', 'Brasil', 'BR', { tier: 'FREE', estado: encerrada }),
  liga('Allsvenskan', 'Suécia', 'SE', { estado: encerrada }),
]
const nomes = (ls: { nome: string; pais: string | null }[]) => ls.map((l) => `${l.nome} ${l.pais}`)
afterEach(cleanup)

describe('busca', () => {
  it.each([
    ['', 6], ['   ', 6], ['ITALIA', 2], ['itália', 2], ['serie', 3], ['SÉRIE a', 2], ['brasileirao', 1], ['suecia', 1],
    ['egito premier', 1], ['serie b italia', 1], ['serie i', 2], ['e', 1], ['marte', 0],
  ])('"%s" acha %i', (busca, total) => expect(filtrarLigas(LIGAS, busca)).toHaveLength(total))
})

describe('agrupamento', () => {
  it('segue a ordem das regiões, mantém a ordem recebida e não cria grupo vazio', () => {
    expect(agruparPorRegiao(LIGAS).map((g) => [g.regiao, nomes(g.ligas)])).toEqual([
      ['América do Sul', ['Brasileirão Série A Brasil']],
      ['Europa', ['Premier League Inglaterra', 'Serie A Itália', 'Serie B Itália', 'Allsvenskan Suécia']],
      ['África', ['Premier League Egito']],
    ])
  })

  it('todo país com liga ativa em 26/12/2026 tem região; país novo cai em "Outras ligas"', () => {
    const ativos = 'EN US DE AU SCT AR AT BE BR KR DK ES FI FR NL IE IT JP MX NO PT SE CH TR ZA SA BO BG CA QA CL CN CY CO HR EG AE EC SK SI GR HU IS IL MY MA PY PE PL CZ RO RU RS UA UY VN'
    expect(ativos.split(' ').filter((c) => regiaoDoPais(c) === OUTRAS)).toEqual([])
    expect(agruparPorRegiao([liga('Nova', 'Lugar', 'XX'), liga('Sem país', '', null)])).toMatchObject([{ regiao: OUTRAS, ligas: [{}, {}] }])
  })
})

describe('tela', () => {
  const campo = () => screen.getByLabelText('Buscar liga ou país')
  const digitar = (value: string) => fireEvent.change(campo(), { target: { value } })

  it('mostra os grupos com atalhos, selo e bloqueio VIP', () => {
    render(createElement(CatalogoLigas, { ligas: LIGAS }))
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['América do Sul1', 'Europa4', 'África1'])
    const europa = screen.getByRole('region', { name: 'Europa' })
    expect(within(europa).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Premier League', 'Serie A', 'Serie B', 'Allsvenskan'])
    expect(within(europa).getAllByRole('link').map((a) => a.getAttribute('href'))[1]).toBe('/planos')
    expect(within(europa).getByText('Acesso VIP')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'América do Sul' })).getByText('FREE')).toBeTruthy()
    for (const atalho of within(screen.getByRole('navigation')).getAllByRole('link'))
      expect(document.querySelector(atalho.getAttribute('href')!), atalho.textContent!).not.toBeNull()
  })

  it('filtra ao digitar, avisa quando não acha e volta ao limpar', () => {
    render(createElement(CatalogoLigas, { ligas: LIGAS }))
    digitar('EGITO')
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
    expect(screen.getByText('1 liga')).toBeTruthy()
    digitar('marte')
    expect(screen.getByText('Nenhuma liga encontrada para “marte”')).toBeTruthy()
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
    fireEvent.click(screen.getByLabelText('Limpar busca'))
    expect((campo() as HTMLInputElement).value).toBe('')
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6)
  })
})
