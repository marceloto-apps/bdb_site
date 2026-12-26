import { prisma } from '@/lib/prisma'
import { formatDataSP } from '@/lib/utils/date-sp'
import { getSeasonDateFilter } from '@/lib/utils/season-filter'
import type { BaseTorneio } from './base-numeros'

/**
 * De quais temporadas saem os números de uma liga: o único lugar que decide isso. Previsão, estatísticas, jogadores,
 * mapa de valor e a página (gráfico e dispersão) filtram os jogos por `where`.
 *
 * Regra geral (docs/Ligas_Dados_Plano.md, D6): só a temporada corrente. Temporadas não se comunicam.
 *
 * Exceção: a Liga MX, que o banco separa em dois torneios de meio ano. Cada um soma a si o imediatamente anterior, do
 * primeiro jogo até ser encerrado (`Season.endDate`). Largar a base no meio, quando todos os times já têm 4 jogos por
 * mando, piora a previsão (medido em 6 torneios, §5.8). `SPLIT_SEASON_LEAGUES` é o equivalente no bdb_ingest.
 */
const TORNEIOS: Record<string, { nome: string; anterior: string }> = {
  'liga-mx-clausura': { nome: 'Clausura', anterior: 'liga-mx-apertura' },
  'liga-mx-apertura': { nome: 'Apertura', anterior: 'liga-mx-clausura' },
}

/** Entre um torneio e o seguinte passam de 4 a 8 semanas. Mais que isto, falta um torneio no banco: não há base. */
const INTERVALO_MAXIMO_MS = 120 * 24 * 60 * 60 * 1000

export interface EscopoTemporada {
  where: { seasonId: string | { in: string[] }; utcDate: { gte: Date } }
  base: BaseTorneio | null
}

interface TemporadaDoEscopo {
  id: string
  year: string
  endDate: Date | null
}

export async function escopoDaTemporada(slug: string, season: TemporadaDoEscopo): Promise<EscopoTemporada> {
  const base = await buscarBase(slug, season)
  if (!base) return { where: { seasonId: season.id, utcDate: getSeasonDateFilter(season.year) }, base: null }
  return {
    // A base é sempre a mais antiga: a data de início dela serve para as duas
    where: { seasonId: { in: [season.id, base.dados.seasonId] }, utcDate: getSeasonDateFilter(base.year) },
    base: base.dados,
  }
}

async function buscarBase(slug: string, season: TemporadaDoEscopo): Promise<{ dados: BaseTorneio; year: string } | null> {
  const torneio = TORNEIOS[slug]
  if (!torneio || season.endDate) return null

  const { _min } = await prisma.match.aggregate({
    where: { seasonId: season.id, status: { not: 'CANCELLED' } },
    _min: { utcDate: true },
  })
  const inicio = _min.utcDate ?? new Date()

  // Pela data, não pelo rótulo: "24/25", "2025" e "25/26" são torneios seguidos
  const encerrado = { status: 'FINISHED', fthg: { not: null }, ftag: { not: null } } as const
  const ultimo = await prisma.match.findFirst({
    where: { ...encerrado, season: { competition: { slug: torneio.anterior } }, utcDate: { lt: inicio } },
    orderBy: { utcDate: 'desc' },
    select: { seasonId: true, utcDate: true, season: { select: { year: true } } },
  })
  if (!ultimo || inicio.getTime() - ultimo.utcDate.getTime() > INTERVALO_MAXIMO_MS) return null

  return {
    year: ultimo.season.year,
    dados: {
      seasonId: ultimo.seasonId,
      torneio: `${TORNEIOS[torneio.anterior].nome} ${ultimo.season.year}`,
      torneioAtual: `${torneio.nome} ${season.year}`,
      jogos: await prisma.match.count({ where: { ...encerrado, seasonId: ultimo.seasonId } }),
      ultimoJogo: formatDataSP(ultimo.utcDate),
    },
  }
}
