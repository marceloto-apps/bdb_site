import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BannerModeloWarning } from '@/components/ligas/BannerModeloWarning'

const render = (avisoXg?: string | null) =>
  renderToStaticMarkup(createElement(BannerModeloWarning, {
    nbWarning: null, rhoClamped: false, modeloSelecionado: 'POISSON', avisoXg,
  }))

describe('BannerModeloWarning', () => {
  it('mostra o aviso de projeção só com gols', () => {
    const html = render('Projeção feita só com gols: faltou xG.')
    expect(html).toContain('xG indisponível neste confronto')
    expect(html).toContain('Projeção feita só com gols: faltou xG.')
  })

  it('não mostra nada quando o xG entrou no cálculo', () => {
    expect(render(null)).toBe('')
  })
})
