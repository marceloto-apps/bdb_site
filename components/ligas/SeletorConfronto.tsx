'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Swords, Loader2, Calendar } from 'lucide-react'
import { Escudo } from '@/components/times/Escudo'
import { AvisoSemAgenda } from '@/components/ligas/AvisoSemAgenda'
import { ListaProximasPartidas } from '@/components/ligas/ListaProximasPartidas'
import { useProximasPartidas, type PartidaFutura } from '@/lib/hooks/useProximasPartidas'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'
import type { TimeOption } from '@/types/liga'

export interface SeletorConfrontoProps {
  slug: string
  estado: EstadoTemporada
  times: TimeOption[]
  onConfrontoDefinido: (mandanteId: string, visitanteId: string, fixtureId?: string) => void
  onCalcular: () => void
  isCalculando: boolean
}

export function SeletorConfronto({
  slug,
  estado,
  times,
  onConfrontoDefinido,
  onCalcular,
  isCalculando
}: SeletorConfrontoProps) {
  const encerrada = estado.tipo === 'ENCERRADA'
  // Slug vazio não busca: temporada encerrada não tem próxima partida.
  const { partidas, loading, error } = useProximasPartidas(encerrada ? '' : slug, 2)
  
  const [mandanteId, setMandanteId] = useState<string | null>(null)
  const [visitanteId, setVisitanteId] = useState<string | null>(null)
  const [fixtureId, setFixtureId] = useState<string | undefined>(undefined)

  const handleSelectMandante = (id: string) => {
    setMandanteId(id)
    setFixtureId(undefined) // Limpa fixtureId pois é seleção manual
    if (visitanteId) {
      onConfrontoDefinido(id, visitanteId, undefined)
    }
  }

  const handleSelectVisitante = (id: string) => {
    setVisitanteId(id)
    setFixtureId(undefined) // Limpa fixtureId pois é seleção manual
    if (mandanteId) {
      onConfrontoDefinido(mandanteId, id, undefined)
    }
  }

  const handleCliqueFutura = (partida: PartidaFutura) => {
    setMandanteId(partida.homeTeam.id)
    setVisitanteId(partida.awayTeam.id)
    setFixtureId(partida.id)
    onConfrontoDefinido(partida.homeTeam.id, partida.awayTeam.id, partida.id)
  }

  const podeCalcular = mandanteId !== null && visitanteId !== null

  const timesOptionsCasa = times.filter(t => t.id !== visitanteId)
  const timesOptionsVisitante = times.filter(t => t.id !== mandanteId)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4">
      {/* Coluna Esquerda: Próximas Partidas */}
      <Card className="flex flex-col shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            {encerrada ? 'Temporada encerrada' : 'Próximas Partidas'}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 flex-1 overflow-y-auto max-h-[260px]">
          {encerrada ? (
            <AvisoSemAgenda estado={estado} />
          ) : loading ? (
            <div className="p-4 space-y-4">
              {[1, 2, 3].map(i => (
                <Skeleton key={i} className="h-16 w-full rounded-md" />
              ))}
            </div>
          ) : error ? (
            <div className="p-6 text-center text-sm text-destructive">{error}</div>
          ) : partidas.length === 0 ? (
            <AvisoSemAgenda estado={estado} />
          ) : (
            <ListaProximasPartidas partidas={partidas} selecionada={fixtureId} onSelecionar={handleCliqueFutura} />
          )}
        </CardContent>
      </Card>

      {/* Coluna Direita: Escolha Manual */}
      <Card className="flex flex-col shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Swords className="w-4 h-4" />
            Escolha de Confronto
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 flex-1 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {/* Selects */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="space-y-1.5 min-w-0">
                <label className="text-xs font-medium text-muted-foreground">Mandante</label>
                <Select value={mandanteId || undefined} onValueChange={handleSelectMandante}>
                  <SelectTrigger className="w-full max-sm:[&_[data-escudo]]:hidden">
                    <SelectValue placeholder="Selecione o mandante" />
                  </SelectTrigger>
                  <SelectContent>
                    {timesOptionsCasa.map(t => (
                      <ItemTime key={t.id} time={t} />
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-center shrink-0 w-8 h-8 rounded-full bg-muted mt-5">
                <span className="text-xs font-semibold text-muted-foreground">VS</span>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="text-xs font-medium text-muted-foreground">Visitante</label>
                <Select value={visitanteId || undefined} onValueChange={handleSelectVisitante}>
                  <SelectTrigger className="w-full max-sm:[&_[data-escudo]]:hidden">
                    <SelectValue placeholder="Selecione o visitante" />
                  </SelectTrigger>
                  <SelectContent>
                    {timesOptionsVisitante.map(t => (
                      <ItemTime key={t.id} time={t} />
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Resumo */}
            {podeCalcular && (
              <div className="bg-muted/30 rounded-lg p-4 border border-dashed flex flex-col items-center justify-center gap-3">
                <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
                  <TimeDoResumo time={times.find(t => t.id === mandanteId)} />
                  <span className="text-muted-foreground font-light text-sm">x</span>
                  <TimeDoResumo time={times.find(t => t.id === visitanteId)} />
                </div>
              </div>
            )}
          </div>

          <Button 
            size="lg" 
            className="w-full mt-auto"
            disabled={!podeCalcular || isCalculando}
            onClick={onCalcular}
          >
            {isCalculando ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Calculando Previsão...
              </>
            ) : (
              'Calcular Previsão'
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

/** `textValue` deixa a busca pelo teclado só com o nome, sem as iniciais da reserva. */
function ItemTime({ time }: { time: TimeOption }) {
  return (
    <SelectItem value={time.id} textValue={time.name}>
      <span className="flex min-w-0 items-center gap-2">
        <Escudo url={time.logoUrl} nome={time.name} tamanho={20} />
        <span className="truncate">{time.name}</span>
      </span>
    </SelectItem>
  )
}

function TimeDoResumo({ time }: { time: TimeOption | undefined }) {
  if (!time) return <span />
  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5">
      <Escudo url={time.logoUrl} nome={time.name} tamanho={40} />
      <span className="font-semibold break-words max-w-full">{time.name}</span>
    </span>
  )
}
