/**
 * Estado da temporada de uma liga: o único lugar que decide o que o cartão e a página dizem.
 *
 * `Season.endDate` preenchido = encerrada. Quem grava é a rotina do bdb_ingest (docs/FUTODDS.md §10.13), com a data
 * do último jogo; aqui não se tenta adivinhar o fim. Jogo na agenda vale mais que a marca: uma final marcada depois
 * dela aparece na hora, sem esperar a rotina.
 */

export type EstadoTemporada =
  | { tipo: 'EM_ANDAMENTO'; rotulo: string }
  | { tipo: 'EM_RECESSO'; rotulo: string }
  /** `ultimoJogo` em dd/mm/aaaa. */
  | { tipo: 'ENCERRADA'; rotulo: string; ultimoJogo: string }
  | { tipo: 'A_INICIAR'; rotulo: string }

export interface DadosEstadoTemporada {
  endDate: Date | null
  jogosDisputados: number
  /** Primeiro jogo aberto a partir de `inicioDaBusca` (lib/ligas/proximos-jogos.ts); null = nenhum. */
  proximoJogo: Date | null
}

/** Jogo que começou há menos que isto ainda está em campo: a liga não entra em recesso no meio dele. */
const JOGO_EM_CAMPO_MS = 3 * 60 * 60 * 1000
export const inicioDaBusca = (agora: Date): Date => new Date(agora.getTime() - JOGO_EM_CAMPO_MS)

const data = (d: Date, ano: boolean) =>
  d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', ...(ano ? { year: 'numeric' as const } : {}), timeZone: 'America/Sao_Paulo' })

export function estadoTemporada({ endDate, jogosDisputados, proximoJogo }: DadosEstadoTemporada): EstadoTemporada {
  if (proximoJogo) {
    return jogosDisputados === 0
      ? { tipo: 'A_INICIAR', rotulo: `Início em ${data(proximoJogo, false)}` }
      : { tipo: 'EM_ANDAMENTO', rotulo: 'Em andamento' }
  }
  if (endDate) return { tipo: 'ENCERRADA', rotulo: 'Temporada encerrada', ultimoJogo: data(endDate, true) }
  return { tipo: 'EM_RECESSO', rotulo: 'Em recesso' }
}
