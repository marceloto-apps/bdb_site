'use client'

import { useCallback, useState } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'

interface EscudoProps {
  url: string | null | undefined
  nome: string
  /** Lado em px. O arquivo tem 50 px: acima de 48 perde nitidez. */
  tamanho?: number
  className?: string
}

/** "São Paulo" → SP; "Flamengo" → FL. */
export function iniciaisDoTime(nome: string): string {
  const palavras = nome.split(/[\s\-/.]+/).filter(Boolean)
  return (palavras.length > 1 ? palavras[0][0] + palavras[1][0] : nome.slice(0, 2)).toUpperCase()
}

/**
 * Escudo do time, ou as iniciais quando não há imagem ou ela não carrega. Sempre ocupa o mesmo espaço.
 * O fundo é claro porque há escudo preto e o site é escuro. É decorativo: o nome do time vem ao lado.
 */
export function Escudo({ url, nome, tamanho = 24, className }: EscudoProps) {
  // Guarda qual endereço falhou: se o time mudar, a imagem nova é tentada.
  const [falhou, setFalhou] = useState<string | null>(null)
  // A imagem pode falhar antes de o React assumir a página, e aí o onError não dispara.
  const conferir = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFalhou(url ?? null)
  }, [url])

  const lado = { width: tamanho, height: tamanho }
  if (!url || falhou === url) {
    return (
      <span
        aria-hidden="true"
        data-escudo="reserva"
        style={{ ...lado, fontSize: Math.max(8, Math.round(tamanho * 0.38)) }}
        className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full border border-border/60 bg-muted font-bold leading-none text-muted-foreground', className)}
      >
        {iniciaisDoTime(nome)}
      </span>
    )
  }
  return (
    <span aria-hidden="true" data-escudo="imagem" style={lado} className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-white p-[2px]', className)}>
      <Image
        ref={conferir}
        src={url}
        alt=""
        width={tamanho}
        height={tamanho}
        className="h-full w-full object-contain"
        onError={() => setFalhou(url)}
        // Arquivo de ~3 KB: passar pelo otimizador da Vercel só gastaria cota.
        unoptimized
      />
    </span>
  )
}
