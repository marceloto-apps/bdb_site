import { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { calcularMediasLiga, construirDiagnosticoDispersao } from '@/lib/analytics'
import { normalizarXg, SELECT_XG } from '@/lib/analytics/xg-jogo'
import { estadoTemporada } from '@/lib/ligas/estado-temporada'
import { buscarProximosJogos } from '@/lib/ligas/proximos-jogos'
import { MIN_JOGOS_LIGA } from '@/lib/ligas/base-numeros'
import { escopoDaTemporada } from '@/lib/ligas/escopo-temporada'
import { TEMPORADA_CORRENTE } from '@/lib/ligas/temporada-corrente'
import { buscarTimesDaTemporada } from '@/lib/ligas/times-temporada'
import { DashboardLigaClient } from './DashboardLigaClient'
import { auth } from '@/auth'

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const liga = await prisma.competition.findUnique({
    where: { slug: params.slug },
  })
  
  if (!liga) return { title: 'Liga não encontrada' }
  
  return { title: `${liga.name} — Análise BDB` }
}

export default async function LigaDashboardPage({ params }: { params: { slug: string } }) {
  const session = await auth()
  const slug = params.slug

  if (!session?.user?.id) {
    redirect('/login')
  }

  const { isLeagueAccessible } = await import('@/lib/auth/free-leagues')
  const { hasVipAccess } = await import('@/lib/auth/check-access')
  const hasAccess = await hasVipAccess(session.user.id)

  if (!isLeagueAccessible(slug, hasAccess)) {
    redirect('/planos')
  }

  const liga = await prisma.competition.findUnique({
    where: { slug },
    include: {
      seasons: TEMPORADA_CORRENTE
    }
  })

  if (!liga) notFound()

  const activeSeason = liga.seasons[0]
  if (!activeSeason) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-2xl font-bold mb-4">Temporada não encontrada</h1>
        <p className="text-muted-foreground">Não há temporada ativa para esta liga no momento.</p>
      </div>
    )
  }

  // Partidas finalizadas da temporada atual; na Liga MX, também as do torneio anterior (base)
  const { where: temporadas, base } = await escopoDaTemporada(slug, activeSeason)
  const partidasDoBanco = await prisma.match.findMany({
    where: {
      ...temporadas,
      status: 'FINISHED',
      fthg: { not: null },
      ftag: { not: null },
    },
    include: {
      homeTeam: { select: { id: true, name: true, shortName: true } },
      awayTeam: { select: { id: true, name: true, shortName: true } },
      stats: {
        select: {
          ...SELECT_XG,
          homeCorners: true,
          awayCorners: true,
          homeYellowCards: true,
          awayYellowCards: true,
          homeRedCards: true,
          awayRedCards: true,
        }
      }
    },
    orderBy: { utcDate: 'asc' }
  })
  // xG resolvido na carga: daqui em diante cada partida tem o de uma fonte só
  const partidas = partidasDoBanco.map(p => normalizarXg(p))

  // O cabeçalho e o estado são da temporada atual, sem a base
  const daTemporada = base ? partidas.filter(p => p.seasonId !== base.seasonId) : partidas

  // Calcular médias da liga server-side
  const jogosParaCalculo = daTemporada.map(p => ({ fthg: p.fthg!, ftag: p.ftag! }))
  const mediasLiga = jogosParaCalculo.length >= MIN_JOGOS_LIGA
    ? calcularMediasLiga(jogosParaCalculo as any)
    : null

  const times = await buscarTimesDaTemporada(activeSeason)

  // Calcular rodada máxima
  const maxRodada = Math.max(...partidas.map(p => p.round ?? 0), 1)

  // Serializar partidas para client (Date -> string)
  const partidasIniciais = partidas.map(p => ({
    id: p.id,
    round: p.round,
    utcDate: p.utcDate.toISOString(),
    homeTeamId: p.homeTeamId,
    awayTeamId: p.awayTeamId,
    fthg: p.fthg!,
    ftag: p.ftag!,
    homeTeamName: p.homeTeam.name,
    awayTeamName: p.awayTeam.name,
    ...(base ? { torneio: p.seasonId === base.seasonId ? base.torneio : base.torneioAtual } : {}),
    stats: p.stats ? {
      homeXg: p.stats.homeXg ?? null,
      awayXg: p.stats.awayXg ?? null,
      fonteXg: p.stats.fonteXg,
      homeCorners: p.stats.homeCorners ?? null,
      awayCorners: p.stats.awayCorners ?? null,
      homeYellowCards: p.stats.homeYellowCards ?? null,
      awayYellowCards: p.stats.awayYellowCards ?? null,
      homeRedCards: p.stats.homeRedCards ?? null,
      awayRedCards: p.stats.awayRedCards ?? null,
    } : null
  }))

  const proximos = await buscarProximosJogos([activeSeason.id])
  const estado = estadoTemporada({
    endDate: activeSeason.endDate,
    jogosDisputados: daTemporada.length,
    proximoJogo: proximos.get(activeSeason.id) ?? null,
  })

  const ligaSerializada = {
    id: liga.id,
    name: liga.name,
    slug: liga.slug,
    country: liga.country,
    logoUrl: (liga as any).logoUrl ?? null,
    temporada: activeSeason.year
  }

  // Calcular diagnóstico de dispersão condicional de forma resiliente
  let dispersao = null
  try {
    const jogosDispersao = partidas.map(p => ({
      homeTeamId: p.homeTeamId,
      awayTeamId: p.awayTeamId,
      fthg: p.fthg!,
      ftag: p.ftag!,
      utcDate: p.utcDate,
      homeXg: p.stats?.homeXg ?? null,
      awayXg: p.stats?.awayXg ?? null,
    }))
    if (jogosDispersao.length >= MIN_JOGOS_LIGA) dispersao = construirDiagnosticoDispersao(jogosDispersao)
  } catch (err) {
    console.error('[dispersao page] Erro silencioso ao calcular diagnóstico:', err)
  }

  return (
    <div className="p-4 md:p-8">
      <DashboardLigaClient
        liga={ligaSerializada}
        estado={estado}
        times={times}
        mediasLiga={mediasLiga}
        maxRodada={maxRodada}
        totalJogos={daTemporada.length}
        base={base}
        partidasIniciais={partidasIniciais}
        dispersao={dispersao}
      />
    </div>
  )
}
