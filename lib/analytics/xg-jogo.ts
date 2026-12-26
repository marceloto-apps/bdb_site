// lib/analytics/xg-jogo.ts
//
// Leitura única do xG de uma partida. As duas fontes ficam guardadas em colunas separadas de
// MatchStats e cada partida usa UMA delas inteira (mandante, visitante e tempos): a TheStatsAPI
// onde foi medido, a FutOdds onde falta. As duas são xG total, com pênalti. Partidas de fontes
// diferentes podem entrar na mesma média (docs/Ligas_Dados_Plano.md §2, D1).

import { formatDataSP, getSaoPauloDateString } from '@/lib/utils/date-sp'

export type FonteXg = 'THESTATSAPI' | 'FUTODDS'

/** Colunas de xG de MatchStats. Todas obrigatórias: com prorrogação, o jogo inteiro sai dos tempos. */
export interface LinhaXg {
  homeXg: number | null
  awayXg: number | null
  homeXgFutodds: number | null
  awayXgFutodds: number | null
  homeXgFirstHalf: number | null
  awayXgFirstHalf: number | null
  homeXgSecondHalf: number | null
  awayXgSecondHalf: number | null
  homeXgFutoddsFirstHalf: number | null
  awayXgFutoddsFirstHalf: number | null
}

/** Para o `select` de stats de quem não carrega a linha inteira. */
export const SELECT_XG = {
  homeXg: true,
  awayXg: true,
  homeXgFutodds: true,
  awayXgFutodds: true,
  homeXgFirstHalf: true,
  awayXgFirstHalf: true,
  homeXgSecondHalf: true,
  awayXgSecondHalf: true,
  homeXgFutoddsFirstHalf: true,
  awayXgFutoddsFirstHalf: true,
} as const satisfies Record<keyof LinhaXg, true>

export interface ParXg {
  home: number
  away: number
}

export interface XgDoJogo {
  /** Mandante e visitante no jogo inteiro; null quando a fonte não mediu. */
  home: number | null
  away: number | null
  primeiroTempo: ParXg | null
  segundoTempo: ParXg | null
  /** De onde vieram TODOS os valores acima; null quando nenhuma fonte mediu. */
  fonte: FonteXg | null
}

const SEM_XG: XgDoJogo = { home: null, away: null, primeiroTempo: null, segundoTempo: null, fonte: null }

/** Um lado só não serve. Zero de um lado só é valor; 0 e 0 quer dizer "não medido". */
function parMedido(home: number | null | undefined, away: number | null | undefined): ParXg | null {
  return home != null && away != null && home + away > 0 ? { home, away } : null
}

const arredondar = (v: number) => Number(v.toFixed(4))

function xgTheStatsApi(s: LinhaXg, teveProrrogacao: boolean): XgDoJogo {
  const jogo = parMedido(s.homeXg, s.awayXg)
  if (!jogo) return SEM_XG
  const par = (h?: number | null, a?: number | null): ParXg | null => (h != null && a != null ? { home: h, away: a } : null)
  const t1 = par(s.homeXgFirstHalf, s.awayXgFirstHalf)
  const t2 = par(s.homeXgSecondHalf, s.awayXgSecondHalf)
  // Há jogos com xG no total e 0-0 nos dois tempos: os tempos é que não foram medidos.
  // Um tempo 0-0 com o outro positivo é valor válido.
  const temposMedidos = (t1 ? t1.home + t1.away : 0) + (t2 ? t2.home + t2.away : 0) > 0
  if (teveProrrogacao && temposMedidos && t1 && t2) {
    // O jogo inteiro também soma os 120 minutos: vale 1º + 2º tempo. Sem os tempos, fica o jogo inteiro.
    return {
      home: arredondar(t1.home + t2.home),
      away: arredondar(t1.away + t2.away),
      primeiroTempo: t1,
      segundoTempo: t2,
      fonte: 'THESTATSAPI',
    }
  }
  return {
    ...jogo,
    primeiroTempo: temposMedidos ? t1 : null,
    segundoTempo: temposMedidos ? t2 : null,
    fonte: 'THESTATSAPI',
  }
}

function xgFutOdds(s: LinhaXg, teveProrrogacao: boolean): XgDoJogo {
  // Com prorrogação, o jogo inteiro da FutOdds soma os 120 minutos: só o 1º tempo serve.
  const jogo = teveProrrogacao ? null : parMedido(s.homeXgFutodds, s.awayXgFutodds)
  const t1 = parMedido(s.homeXgFutoddsFirstHalf, s.awayXgFutoddsFirstHalf)
  if (!jogo && !t1) return SEM_XG
  // A fonte não tem coluna de 2º tempo: é o jogo inteiro menos o 1º.
  const resto = (total: number, parte: number) => Math.max(0, arredondar(total - parte))
  return {
    home: jogo?.home ?? null,
    away: jogo?.away ?? null,
    primeiroTempo: t1,
    segundoTempo: jogo && t1 ? { home: resto(jogo.home, t1.home), away: resto(jogo.away, t1.away) } : null,
    fonte: 'FUTODDS',
  }
}

export interface OpcoesXg {
  /** Match.ethg: não nulo = teve prorrogação. Obrigatório para ninguém esquecer de carregar. */
  ethg: number | null | undefined
  /** Lê só esta fonte, sem cair para a outra (consulta histórica por fonte). */
  fonte?: FonteXg
}

/** xG de uma partida, de uma fonte só. Sem `fonte`: TheStatsAPI se mediu, senão FutOdds. */
export function xgDoJogo(stats: LinhaXg | null | undefined, { ethg, fonte }: OpcoesXg): XgDoJogo {
  if (!stats) return SEM_XG
  if (fonte !== 'FUTODDS') {
    const tsa = xgTheStatsApi(stats, ethg != null)
    if (tsa.fonte || fonte === 'THESTATSAPI') return tsa
  }
  return xgFutOdds(stats, ethg != null)
}

/** Stats já resolvidas: os nomes de sempre, com o valor da fonte escolhida e a origem. */
export interface XgNormalizado {
  homeXg: number | null
  awayXg: number | null
  homeXgFirstHalf: number | null
  awayXgFirstHalf: number | null
  homeXgSecondHalf: number | null
  awayXgSecondHalf: number | null
  fonteXg: FonteXg | null
}

interface JogoComLinhaXg {
  ethg: number | null
  stats: LinhaXg | null
}

export type ComXgNormalizado<J extends JogoComLinhaXg> = Omit<J, 'stats'> & {
  stats: (Omit<NonNullable<J['stats']>, keyof LinhaXg> & XgNormalizado) | null
}

/**
 * Resolve o xG na carga: devolve a partida com `stats.homeXg/awayXg` (e tempos) da fonte escolhida
 * e `stats.fonteXg`. As colunas da FutOdds saem do objeto, para nenhum cálculo adiante ler as duas.
 */
export function normalizarXg<J extends JogoComLinhaXg>(jogo: J, fonte?: FonteXg): ComXgNormalizado<J> {
  if (!jogo.stats) return { ...jogo, stats: null }
  const resto: Partial<LinhaXg> = { ...jogo.stats }
  delete resto.homeXgFutodds
  delete resto.awayXgFutodds
  delete resto.homeXgFutoddsFirstHalf
  delete resto.awayXgFutoddsFirstHalf
  const xg = xgDoJogo(jogo.stats, { ethg: jogo.ethg, fonte })
  return {
    ...jogo,
    stats: {
      ...resto,
      homeXg: xg.home,
      awayXg: xg.away,
      homeXgFirstHalf: xg.primeiroTempo?.home ?? null,
      awayXgFirstHalf: xg.primeiroTempo?.away ?? null,
      homeXgSecondHalf: xg.segundoTempo?.home ?? null,
      awayXgSecondHalf: xg.segundoTempo?.away ?? null,
      fonteXg: xg.fonte,
    },
  } as unknown as ComXgNormalizado<J>
}

interface JogoParaNota {
  utcDate: Date | string
  stats?: { homeXg: number | null; fonteXg?: FonteXg | null } | null
}

/**
 * Nota da tela quando a amostra junta as duas fontes; null quando só há uma (ou nenhuma).
 * A FutOdds também tapa buracos antes da última data da TheStatsAPI: a nota diz quantos.
 */
export function notaFontesXg(jogos: JogoParaNota[], rotulo = 'xG'): string | null {
  const datas = (fonte: FonteXg) =>
    jogos
      .filter((j) => j.stats?.homeXg != null && j.stats.fonteXg === fonte)
      .map((j) => new Date(j.utcDate))
      .sort((a, b) => a.getTime() - b.getTime())
  const tsa = datas('THESTATSAPI')
  const fut = datas('FUTODDS')
  if (tsa.length === 0 || fut.length === 0) return null

  const ultima = tsa[tsa.length - 1]
  const diaUltima = getSaoPauloDateString(ultima)
  const depois = fut.filter((d) => getSaoPauloDateString(d) > diaUltima).length
  const antes = fut.length - depois
  const lacunas = `${antes} ${antes === 1 ? 'jogo' : 'jogos'} sem medição na TheStatsAPI`

  if (depois === 0) {
    const [de, ate] = [formatDataSP(fut[0]), formatDataSP(fut[fut.length - 1])]
    return `${rotulo}: TheStatsAPI, com FutOdds em ${lacunas} (${de === ate ? de : `${de} a ${ate}`}).`
  }
  return `${rotulo}: TheStatsAPI até ${formatDataSP(ultima)}, FutOdds depois${antes > 0 ? ` e em ${lacunas} antes disso` : ''}.`
}
