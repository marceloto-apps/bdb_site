import type { LambdaMethod, LambdasCalculados, LambdaComposicao, MediasTimeXG, ForcasTimeXG, MediasLigaXG } from '@/lib/analytics/types'
import type { MediasTime, ForcasTime } from '@/lib/analytics/forca-time'
import type { MediasLigaCalculadas } from '@/lib/analytics/medias'
import type { ResumoAmostra, ContextoMando } from '@/lib/analytics/amostra'

export interface TimeOption {
  id: string
  name: string
  shortName: string | null
  logoUrl: string | null
}

export interface FiltrosLiga {
  homeTeamId: string | null
  awayTeamId: string | null
  roundFrom: number | null
  roundTo: number | null
  months: number[]
  oddsCasa: FaixaOddsSelection[]
  oddsVisitante: FaixaOddsSelection[]
}

export interface FaixaOddsSelection {
  label: string
  min: number
  max: number
  selected: boolean
}

export type ModeloEstatistico = 'POISSON' | 'ZIP' | 'NB' | 'DIXON_COLES'
export type ModoModelo = 'AUTO' | ModeloEstatistico

export const FAIXAS_ODDS_PADRAO: FaixaOddsSelection[] = [
  { label: '1.21-1.40', min: 1.21, max: 1.40, selected: true },
  { label: '1.41-1.70', min: 1.41, max: 1.70, selected: true },
  { label: '1.71-2.00', min: 1.71, max: 2.00, selected: true },
  { label: '2.01-2.30', min: 2.01, max: 2.30, selected: true },
  { label: '2.31-2.70', min: 2.31, max: 2.70, selected: true },
  { label: '2.71-3.50', min: 2.71, max: 3.50, selected: true },
  { label: '3.51-5.00', min: 3.51, max: 5.00, selected: true },
  { label: '5.01-9.00', min: 5.01, max: 9.00, selected: true },
  { label: '9.01-16.00', min: 9.01, max: 16.00, selected: true },
]

export const MESES_PT: Record<number, string> = {
  1: 'JAN', 2: 'FEV', 3: 'MAR', 4: 'ABR', 5: 'MAI', 6: 'JUN',
  7: 'JUL', 8: 'AGO', 9: 'SET', 10: 'OUT', 11: 'NOV', 12: 'DEZ',
}

// Removing simplified interfaces since we import from lib/analytics/types

export interface MercadosModel {
  casa: { prob: number; oddJusta: number }
  empate: { prob: number; oddJusta: number }
  visitante: { prob: number; oddJusta: number }
  btts: { sim: number; nao: number }
  overUnder: {
    '0.5': { over: number; under: number }
    '1.5': { over: number; under: number }
    '2.5': { over: number; under: number }
    '3.5': { over: number; under: number }
    '4.5': { over: number; under: number }
  }
  handicaps: { linha: number; casa: number; visitante: number }[]
}

export interface PrevisaoResponse {
  previsaoDisponivel?: true
  modelo: ModeloEstatistico
  medias: {
    home: MediasTime
    away: MediasTime
    liga: MediasLigaCalculadas & { totalJogos: number }
  }
  forcas: {
    home: ForcasTime
    away: ForcasTime
  }
  lambdas: { home: number, away: number }
  matrizPlacares: number[][]
  mercados: MercadosModel
  evPorMercado: Record<string, number> | null
  nbWarning: 'FALLBACK_PARCIAL_HOME' | 'FALLBACK_PARCIAL_AWAY' | 'FALLBACK_TOTAL' | null
  rhoClamped: boolean
  rhoEstimado: number
  warnings: string[]
  
  lambdaMethodAtivo: LambdaMethod
  lambdaFallback: boolean
  todosLambdas: LambdasCalculados
  composicao: LambdaComposicao
  xgDisponivel: boolean
  xgJogosDisponiveis: number
  /** Por que a projeção saiu só com gols; null quando o xG entrou no cálculo */
  avisoXg?: string | null
  /** Fonte e data de cada trecho do xG da liga; null quando só há uma fonte */
  notaXg?: string | null
  mediasHomeXG?: MediasTimeXG | null
  mediasAwayXG?: MediasTimeXG | null
  forcasHomeXG?: ForcasTimeXG | null
  forcasAwayXG?: ForcasTimeXG | null
  ligaMediasXG?: MediasLigaXG | null
  oddsFaixasDisponiveisCasa: boolean[]
  oddsFaixasDisponiveisVisitante: boolean[]
  amostra?: AmostraConfronto
  /** Próximo jogo entre os dois, se houver na agenda */
  confronto?: { id: string; round: number | null; utcDate: string } | null

  modeloSelecionado?: ModeloEstatistico
  rankingModelos?: ModeloRanking[]
  vereditoDispersao?: VeredictoDispersao
  selecaoAutomatica?: boolean
  sinaisTriagem?: {
    zip: 'FORTE' | 'LEVE' | 'AUSENTE' | 'INDETERMINADO'
    dc: 'INDICADO' | 'AUSENTE' | 'INDETERMINADO'
    detalhesDispersao?: {
      indice: number
      faixaInf: number
      faixaSup: number
    }
  }
}

// Jogos que entraram no cálculo depois dos Filtros Avançados (ver lib/analytics/amostra.ts)
export interface AmostraConfronto {
  filtrosAtivos: boolean
  contexto?: ContextoMando
  home: ResumoAmostra
  away: ResumoAmostra
}

export interface ModeloRanking {
  modelo: ModeloEstatistico
  aic: number
  logLikelihood: number
  parametros: number
  confianca: 'ALTA' | 'MEDIA' | 'BAIXA' | null
}

/**
 * Amostra que não sustenta o modelo (time com < 4 jogos num mando, liga com < 20 jogos, filtros
 * apertados demais): a API responde 200 só com a parte descritiva, e a tela avisa no lugar da
 * projeção em vez de esconder estatísticas, odds e jogadores.
 */
export type PrevisaoIndisponivel = Pick<
  PrevisaoResponse,
  | 'medias' | 'forcas' | 'xgDisponivel' | 'xgJogosDisponiveis' | 'notaXg'
  | 'mediasHomeXG' | 'mediasAwayXG' | 'forcasHomeXG' | 'forcasAwayXG' | 'ligaMediasXG'
  | 'oddsFaixasDisponiveisCasa' | 'oddsFaixasDisponiveisVisitante' | 'amostra' | 'confronto'
> & {
  previsaoDisponivel: false
  motivoIndisponivel: string
  modelo: ModoModelo
}

export type PrevisaoState = PrevisaoResponse | PrevisaoIndisponivel

export interface MapaValorFaixa {
  faixa: { label: string; min: number; max: number }
  totalApostas: number
  acertos: number
  roi: number
  lucroPerda: number
}

export interface MapaValorResponse {
  casa: MapaValorFaixa[]
  empate: MapaValorFaixa[]
  visitante: MapaValorFaixa[]
  bttsSim: MapaValorFaixa[]
  bttsNao: MapaValorFaixa[]
  over25: MapaValorFaixa[]
  under25: MapaValorFaixa[]
}

export type VeredictoDispersao = 'OVER' | 'UNDER' | 'NEUTRO'
export type DistribuicaoSugerida = 'POISSON' | 'NB' | 'COM_POISSON'

export interface DispersaoMetricaResponse {
  metrica: 'GOLS' | 'XG'
  amostra: number
  agregado: {
    indice: number
    faixaInf: number
    faixaSup: number
    veredito?: VeredictoDispersao | null
    tipo?: 'VMR' | 'CV'
  }
  condicional: {
    indice: number
    faixaInf: number
    faixaSup: number
    veredito?: VeredictoDispersao | null
    distribuicaoSugerida: DistribuicaoSugerida
    tipo?: 'VMR' | 'CV'
  }
  inflacaoPercentual: number
  alertaAmostra: string | null
}

export interface DispersaoLigaResponse {
  gols: DispersaoMetricaResponse
  xg: DispersaoMetricaResponse | null
  sugestaoFinal: {
    distribuicao: DistribuicaoSugerida
    confianca: 'ALTA' | 'MEDIA' | 'BAIXA'
    explicacao: string
  }
}

