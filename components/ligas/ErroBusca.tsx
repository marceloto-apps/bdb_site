import React from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface ErroBuscaProps {
  /** O que não carregou: "a previsão", "as estatísticas"… */
  oQue: string
  motivo: string
  onTentarDeNovo: () => void
}

/** Ocupa o lugar do conteúdo de uma aba quando a busca dela falha. */
export function ErroBusca({ oQue, motivo, onTentarDeNovo }: ErroBuscaProps) {
  return (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Não foi possível carregar {oQue}</AlertTitle>
      <AlertDescription>
        <p>{motivo}</p>
        <Button variant="outline" size="sm" className="mt-3 gap-2 text-foreground" onClick={onTentarDeNovo}>
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar de novo
        </Button>
      </AlertDescription>
    </Alert>
  )
}
