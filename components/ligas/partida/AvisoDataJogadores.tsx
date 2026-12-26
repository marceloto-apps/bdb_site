import React from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertCircle } from 'lucide-react'
import { formatDataSP } from '@/lib/utils/date-sp'
import type { AtualizacaoJogadores } from '@/types/jogadores'

/** Aviso da data do último dado de jogador (docs/Ligas_Dados_Plano.md, D3). */
export function AvisoDataJogadores({ atualizacao }: { atualizacao?: AtualizacaoJogadores | null }) {
  if (!atualizacao) return null
  const { ultimaData, jogosDepois } = atualizacao
  if (!ultimaData && jogosDepois === 0) return null

  const texto = !ultimaData
    ? 'Não há estatística por jogador destes times nesta temporada.'
    : `Estatísticas por jogador até ${formatDataSP(ultimaData)}.` +
      (jogosDepois === 1
        ? ' 1 jogo destes times depois dessa data não entra nos números abaixo.'
        : jogosDepois > 1
          ? ` ${jogosDepois} jogos destes times depois dessa data não entram nos números abaixo.`
          : '')

  return (
    <Alert className="bg-yellow-50 border-yellow-200 text-yellow-900">
      <AlertCircle className="h-4 w-4 stroke-yellow-600" />
      <AlertDescription>{texto}</AlertDescription>
    </Alert>
  )
}
