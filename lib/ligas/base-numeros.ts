/** Textos e tipos sobre a base dos números de uma liga. Sem banco: a tela também usa. */

export interface BaseTorneio {
  seasonId: string
  /** "Apertura 2026" */
  torneio: string
  /** "Clausura 2027": o torneio que está usando a base */
  torneioAtual: string
  jogos: number
  /** Em dd/mm/aaaa */
  ultimoJogo: string
}

/** Mínimo de jogos encerrados na liga para projetar (o mesmo de `calcularMediasLiga`). */
export const MIN_JOGOS_LIGA = 20

/** Por que a liga ainda não projeta. Vale para o aviso da página e para o da previsão. */
export function motivoPoucosJogos(jogos: number, temporada: string): string {
  const quanto = jogos === 0
    ? `A temporada ${temporada} ainda não tem jogo encerrado`
    : `A temporada ${temporada} tem só ${jogos} ${jogos === 1 ? 'jogo encerrado' : 'jogos encerrados'}`
  return `${quanto}. A projeção começa com ${MIN_JOGOS_LIGA} jogos na liga; os da temporada anterior não entram.`
}
