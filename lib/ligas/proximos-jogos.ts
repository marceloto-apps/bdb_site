import { prisma } from '@/lib/prisma'
import { aindaPorJogar } from '@/lib/utils/horario-jogo'
import { inicioDaBusca } from './estado-temporada'

/** Data do próximo jogo aberto de cada temporada. Temporada sem jogo à frente fica fora do mapa. */
export async function buscarProximosJogos(seasonIds: string[], agora: Date = new Date()): Promise<Map<string, Date>> {
  if (seasonIds.length === 0) return new Map()
  const linhas = await prisma.match.groupBy({
    by: ['seasonId'],
    where: { seasonId: { in: seasonIds }, status: { in: ['SCHEDULED', 'LIVE'] }, ...aindaPorJogar(inicioDaBusca(agora)) },
    _min: { utcDate: true },
  })
  return new Map(linhas.flatMap((l) => (l._min.utcDate ? [[l.seasonId, l._min.utcDate] as const] : [])))
}
