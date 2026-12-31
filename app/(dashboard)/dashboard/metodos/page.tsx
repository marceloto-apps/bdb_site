import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { EmConstrucao } from '@/components/dashboard/em-construcao'
import { MetodosFrame } from '@/components/metodos/MetodosFrame'
import { gerarTokenResultados, ORIGEM_RESULTADOS } from '@/lib/sso/token-resultados'

export const metadata: Metadata = { title: 'Métodos - BDB' }
// O token vale 5 minutos: gerar a cada carregamento, nunca em cache.
export const dynamic = 'force-dynamic'

export default async function MetodosPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const token = gerarTokenResultados(session.user)
  if (!token) {
    console.error('[Métodos] Token de SSO não gerado: falta SSO_SECRET ou o e-mail do usuário')
    return <EmConstrucao titulo="Métodos" />
  }

  return <MetodosFrame origem={ORIGEM_RESULTADOS} token={token} />
}
