'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'

/**
 * Garante uma busca viva por vez: `iniciar` cancela a anterior e devolve o sinal da nova;
 * `cancelar` derruba a que estiver no ar. Sair da tela também cancela.
 */
export function useBuscaCancelavel() {
  const atual = useRef<AbortController | null>(null)

  const cancelar = useCallback(() => {
    atual.current?.abort()
    atual.current = null
  }, [])

  const iniciar = useCallback((): AbortSignal => {
    atual.current?.abort()
    atual.current = new AbortController()
    return atual.current.signal
  }, [])

  useEffect(() => cancelar, [cancelar])

  return useMemo(() => ({ iniciar, cancelar }), [iniciar, cancelar])
}
