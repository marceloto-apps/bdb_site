import { prisma } from '@/lib/prisma'
import { getSeasonDateFilter } from '@/lib/utils/season-filter'

export interface TimeDaTemporada {
  id: string
  name: string
  shortName: string | null
  logoUrl: string | null
}

const SELECT_TIME = { id: true, name: true, shortName: true, logoUrl: true } as const

/**
 * Times da temporada: os que têm jogo nela, disputado, na agenda ou adiado. Só o cancelado não conta.
 * Não usa `TeamSeason`, vazia em quase todas as temporadas e com times a mais no Brasileirão.
 */
export async function buscarTimesDaTemporada(season: { id: string; year: string }): Promise<TimeDaTemporada[]> {
  const jogos = await prisma.match.findMany({
    where: { seasonId: season.id, status: { not: 'CANCELLED' }, utcDate: getSeasonDateFilter(season.year) },
    select: { homeTeam: { select: SELECT_TIME }, awayTeam: { select: SELECT_TIME } },
  })
  const times = new Map(jogos.flatMap((j) => [j.homeTeam, j.awayTeam]).map((t) => [t.id, t]))
  return Array.from(times.values()).sort((a, b) => a.name.localeCompare(b.name))
}
