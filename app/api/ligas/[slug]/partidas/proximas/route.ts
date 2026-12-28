import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { auth } from '@/auth'
import { TEMPORADA_CORRENTE } from '@/lib/ligas/temporada-corrente'
import { recortarProximas } from '@/lib/ligas/proximas-partidas'
import { aindaPorJogar } from '@/lib/utils/horario-jogo'
import { nomeExibicao } from '@/lib/utils/team-name'

const querySchema = z.object({
  rodadas: z.coerce.number().int().min(1).max(3).default(2)
})

export async function GET(
  req: Request,
  { params }: { params: { slug: string } }
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Autenticação necessária' },
        { status: 401 }
      )
    }

    const { slug } = params
    if (!slug) {
      return NextResponse.json({ error: 'Slug da liga é obrigatório' }, { status: 400 })
    }

    const { isLeagueAccessible } = await import('@/lib/auth/free-leagues')
    const { hasVipAccess } = await import('@/lib/auth/check-access')
    const hasAccess = await hasVipAccess(session.user.id)
    if (!isLeagueAccessible(slug, hasAccess)) {
      return NextResponse.json(
        { error: 'FORBIDDEN', message: 'Acesso VIP necessário.' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)
    const queryValidation = querySchema.safeParse(Object.fromEntries(searchParams))
    
    if (!queryValidation.success) {
      return NextResponse.json({ error: 'Parâmetros inválidos', details: queryValidation.error.format() }, { status: 400 })
    }

    const { rodadas } = queryValidation.data

    // Buscar a liga para garantir que existe
    const competition = await prisma.competition.findUnique({
      where: { slug },
      include: { seasons: TEMPORADA_CORRENTE }
    })

    if (!competition) {
      return NextResponse.json({ error: 'Liga não encontrada' }, { status: 404 })
    }

    // Partidas agendadas ainda não iniciadas, em ordem cronológica. O recorte fica em lib/ligas/proximas-partidas.ts
    const agendadas = await prisma.match.findMany({
      where: {
        seasonId: { in: competition.seasons.map(s => s.id) },
        status: 'SCHEDULED',
        ...aindaPorJogar(new Date())
      },
      orderBy: { utcDate: 'asc' },
      select: {
        id: true,
        round: true,
        utcDate: true,
        kickoffTbd: true,
        homeTeam: {
          select: { id: true, name: true, shortName: true, nameReviewedAt: true, logoUrl: true }
        },
        awayTeam: {
          select: { id: true, name: true, shortName: true, nameReviewedAt: true, logoUrl: true }
        }
      }
    })

    const { agrupamento, rodadaAtual, partidas } = recortarProximas(agendadas, rodadas)

    // Retorna o resultado mapeado
    const partidasFormatadas = partidas.map(p => ({
      id: p.id,
      round: p.round?.toString() || '',
      date: p.utcDate.toISOString(),
      kickoffTbd: p.kickoffTbd,
      homeTeam: {
        id: p.homeTeam.id,
        name: p.homeTeam.name,
        shortName: p.homeTeam.shortName,
        displayName: nomeExibicao(p.homeTeam),
        logo: p.homeTeam.logoUrl
      },
      awayTeam: {
        id: p.awayTeam.id,
        name: p.awayTeam.name,
        shortName: p.awayTeam.shortName,
        displayName: nomeExibicao(p.awayTeam),
        logo: p.awayTeam.logoUrl
      }
    }))

    return NextResponse.json({
      data: {
        partidas: partidasFormatadas,
        agrupamento,
        rodadaAtual: rodadaAtual?.toString() ?? null
      }
    })

  } catch (error) {
    console.error('[API_PROXIMAS_PARTIDAS_ERROR]', error)
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 })
  }
}
