import { formatDataSP } from '@/lib/utils/date-sp'

interface JogoDoEixo {
  round: number | null
  utcDate: string
  /** Só quando a página junta dois torneios (Liga MX) */
  torneio?: string
}

/** Rótulo do n-ésimo jogo de cada time; nulo quando o time tem menos jogos que o outro. */
export interface PontoDoEixo {
  mandante: string | null
  visitante: string | null
}

export interface EixoEvolucao {
  tipo: 'RODADA' | 'DATA'
  pontos: PontoDoEixo[]
  /** Os dois times estão na mesma rodada (ou data) em todos os pontos: basta uma linha de rótulo. */
  coincidem: boolean
}

export const diaMes = (utcDate: string) => formatDataSP(utcDate).slice(0, 5)

/**
 * Eixo do gráfico de evolução. O ponto n é o n-ésimo jogo de cada time, e os dois podem estar em
 * rodadas diferentes nele (no Casa/Fora é o normal), por isso cada time tem o seu rótulo.
 *
 * Basta um jogo sem rodada para o eixo inteiro usar a data: há ligas sem rodada (MLS,
 * Veikkausliiga, USL League One) e misturar "R5" com "12/10" não se lê. Rodada 0 é falsa na fonte.
 * Com dois torneios na página também vale a data: a rodada 3 de um não é a do outro.
 */
export function eixoEvolucao(mandante: JogoDoEixo[], visitante: JogoDoEixo[]): EixoEvolucao {
  const porData = [...mandante, ...visitante].some(j => !j.round || j.torneio)
  const rotulo = (j?: JogoDoEixo) => (!j ? null : porData ? diaMes(j.utcDate) : `R${j.round}`)

  const pontos = Array.from({ length: Math.max(mandante.length, visitante.length) }, (_, i) => ({
    mandante: rotulo(mandante[i]),
    visitante: rotulo(visitante[i]),
  }))
  return {
    tipo: porData ? 'DATA' : 'RODADA',
    pontos,
    coincidem: pontos.every(p => p.mandante === p.visitante),
  }
}
