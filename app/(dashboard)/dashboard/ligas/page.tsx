import { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { LigaCard } from '@/components/ligas/LigaCard'
import { BarChart3 } from 'lucide-react'
import { auth } from '@/auth'
import { estadoTemporada } from '@/lib/ligas/estado-temporada'
import { buscarProximosJogos } from '@/lib/ligas/proximos-jogos'
import { TEMPORADA_CORRENTE } from '@/lib/ligas/temporada-corrente'
import { isLeagueFree, isLeagueAccessible, LEAGUE_ORDER_RANK } from '@/lib/auth/free-leagues'

export const metadata: Metadata = {
  title: 'Ligas - BDB',
}

export default async function LigasPage() {
  const session = await auth()
  
  let isVip = false
  if (session?.user?.id) {
    const { hasVipAccess } = await import('@/lib/auth/check-access')
    isVip = await hasVipAccess(session.user.id)
  }

  const competicoes = await prisma.competition.findMany({
    where: {
      active: true,
      type: 'LEAGUE',
      NOT: {
        OR: [
          { slug: 'copa-do-mundo-2026' },
          { slug: 'copa-2026' },
          { externalId: 'comp_6107' }
        ]
      }
    },
    include: {
      seasons: {
        ...TEMPORADA_CORRENTE,
        include: {
          _count: {
            select: {
              matches: { where: { status: 'FINISHED', fthg: { not: null }, ftag: { not: null } } }
            }
          }
        }
      }
    },
    orderBy: { name: 'asc' }
  })

  const proximos = await buscarProximosJogos(competicoes.flatMap(comp => comp.seasons.map(s => s.id)))

  // Mapear para o formato esperado pelo LigaCard (sem ocultar as ligas trancadas)
  const ligas = competicoes
    .map(comp => {
      const season = comp.seasons[0]
      const totalJogos = season ? season._count.matches : 0
      const tier = isLeagueFree(comp.slug) ? 'FREE' : 'VIP'
      const disponivel = isLeagueAccessible(comp.slug, isVip)
      const estado = season
        ? estadoTemporada({ endDate: season.endDate, jogosDisputados: totalJogos, proximoJogo: proximos.get(season.id) ?? null })
        : null

      return {
        nome: comp.name,
        slug: comp.slug,
        pais: comp.country,
        logoUrl: (comp as any).logoUrl ?? null,
        temporada: season ? season.year : 'N/A',
        totalJogos,
        tier: tier as 'FREE' | 'VIP',
        disponivel,
        estado
      }
    })

  // Ordenar ligas: temporada encerrada por último.
  // Dentro de cada grupo: ordem por tamanho/relevância (LEAGUE_ORDER_RANK), e empate por nome alfabético.
  ligas.sort((a, b) => {
    const encerradaA = a.estado?.tipo === 'ENCERRADA'
    const encerradaB = b.estado?.tipo === 'ENCERRADA'
    if (encerradaA !== encerradaB) return encerradaA ? 1 : -1

    const rankA = LEAGUE_ORDER_RANK[a.slug] ?? 999;
    const rankB = LEAGUE_ORDER_RANK[b.slug] ?? 999;

    if (rankA !== rankB) {
      return rankA - rankB;
    }
    
    return a.nome.localeCompare(b.nome);
  });

  return (
    <div className="space-y-8 p-4 md:p-8 pt-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-display font-bold flex items-center gap-2">
          <BarChart3 className="w-8 h-8 text-primary" />
          Ligas Disponíveis
        </h1>
        <p className="text-muted-foreground text-lg">
          Selecione uma liga para análise estatística avançada e previsão de confrontos
        </p>
      </div>
      
      {ligas.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {ligas.map(liga => (
            <LigaCard key={liga.slug} {...liga} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-12 text-center border rounded-xl bg-card border-dashed">
          <BarChart3 className="h-12 w-12 mx-auto text-muted-foreground opacity-50" />
          <h3 className="mt-4 text-lg font-medium">Nenhuma liga encontrada</h3>
          <p className="text-muted-foreground mt-2 max-w-md mx-auto">
            Não há ligas ativas disponíveis no momento. Tente novamente mais tarde.
          </p>
        </div>
      )}
    </div>
  )
}
