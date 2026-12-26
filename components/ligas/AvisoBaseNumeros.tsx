import { Info } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'
import { MIN_JOGOS_LIGA, motivoPoucosJogos, type BaseTorneio } from '@/lib/ligas/base-numeros'

interface AvisoBaseNumerosProps {
  estado: EstadoTemporada
  temporada: string
  /** Jogos encerrados na temporada, sem os do torneio anterior */
  totalJogos: number
  base: BaseTorneio | null
}

/** De onde vêm os números da liga, quando não é só da temporada corrente com amostra suficiente. */
export function AvisoBaseNumeros({ estado, temporada, totalJogos, base }: AvisoBaseNumerosProps) {
  const semAmostra = !base && totalJogos < MIN_JOGOS_LIGA && estado.tipo !== 'ENCERRADA'
  if (!base && !semAmostra) return null

  return (
    <Alert className="bg-blue-50 border-blue-200 text-blue-900">
      <Info className="h-4 w-4 stroke-blue-600" />
      <AlertTitle className="text-blue-800">
        {base ? `Números com base no ${base.torneio}` : 'Só números descritivos por enquanto'}
      </AlertTitle>
      <AlertDescription>
        {base ? (
          <>
            {totalJogos === 0
              ? `O ${base.torneioAtual} ainda não tem jogo encerrado: previsão, estatísticas, jogadores e gráfico usam só os ${base.jogos} jogos do ${base.torneio}, até ${base.ultimoJogo}.`
              : `Previsão, estatísticas, jogadores e gráfico somam ${totalJogos} ${totalJogos === 1 ? 'jogo' : 'jogos'} do ${base.torneioAtual} aos ${base.jogos} do ${base.torneio}, até ${base.ultimoJogo}.`}
            {' '}O filtro de rodadas vale para os dois torneios.
          </>
        ) : motivoPoucosJogos(totalJogos, temporada)}
      </AlertDescription>
    </Alert>
  )
}
