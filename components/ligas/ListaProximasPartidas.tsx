import Image from 'next/image'
import { Badge } from '@/components/ui/badge'
import type { PartidaFutura } from '@/lib/hooks/useProximasPartidas'
import { formatDiaSemanaSP, formatHoraSP } from '@/lib/utils/date-sp'
import { dataHoraDoJogo, HORARIO_A_CONFIRMAR } from '@/lib/utils/horario-jogo'

interface ListaProximasPartidasProps {
  partidas: PartidaFutura[]
  selecionada?: string
  onSelecionar: (partida: PartidaFutura) => void
}

/** Com rodada, cada jogo leva a dele. Em liga sem rodada, a data vira o título do grupo e o jogo mostra só a hora. */
export function ListaProximasPartidas({ partidas, selecionada, onSelecionar }: ListaProximasPartidasProps) {
  return (
    <div className="divide-y">
      {partidas.map((p, i) => {
        const dia = p.round ? null : formatDiaSemanaSP(p.date)
        const abreGrupo = dia !== null && (i === 0 || formatDiaSemanaSP(partidas[i - 1].date) !== dia)
        return (
          <div key={p.id}>
            {abreGrupo && (
              <p className="px-4 py-2 bg-muted/40 border-b text-xs font-semibold text-muted-foreground">{dia}</p>
            )}
            <button
              onClick={() => onSelecionar(p)}
              className={`w-full p-4 flex flex-col hover:bg-muted/50 transition-colors text-left ${selecionada === p.id ? 'bg-muted border-l-4 border-l-primary' : ''}`}
            >
              <div className="flex justify-between items-center gap-2 mb-2">
                {p.round && <Badge variant="outline" className="text-[10px] uppercase font-semibold whitespace-nowrap">Rodada {p.round}</Badge>}
                <span className="text-xs text-muted-foreground">
                  {p.round ? dataHoraDoJogo(p.date, p.kickoffTbd) : p.kickoffTbd ? HORARIO_A_CONFIRMAR : formatHoraSP(p.date)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <Escudo time={p.homeTeam} />
                  <span className="text-sm font-medium truncate">{p.homeTeam.displayName}</span>
                </div>
                <span className="text-[10px] font-medium text-muted-foreground px-1 uppercase">vs</span>
                <div className="flex items-center justify-end gap-2 flex-1 min-w-0">
                  <span className="text-sm font-medium truncate text-right">{p.awayTeam.displayName}</span>
                  <Escudo time={p.awayTeam} />
                </div>
              </div>
            </button>
          </div>
        )
      })}
    </div>
  )
}

function Escudo({ time }: { time: PartidaFutura['homeTeam'] }) {
  if (!time.logo) return <div className="w-5 h-5 bg-muted rounded-full shrink-0" />
  return (
    <div className="w-5 h-5 relative shrink-0">
      <Image src={time.logo} alt={time.name} fill className="object-contain" />
    </div>
  )
}
