import Image from 'next/image'
import { Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { logoDaLiga } from '@/lib/ligas/logos'

interface LogoLigaProps {
  slug: string
  /** Lado em px. O arquivo tem 112 px: até 56 fica nítido em tela de alta densidade. */
  tamanho?: number
  className?: string
}

/** Logo da liga, ou o troféu quando ela não tem. Sempre ocupa o mesmo espaço. É decorativo: o nome vem ao lado. */
export function LogoLiga({ slug, tamanho = 48, className }: LogoLigaProps) {
  const logo = logoDaLiga(slug)
  const lado = { width: tamanho, height: tamanho }
  const base = 'inline-flex shrink-0 items-center justify-center overflow-hidden border border-border/60'
  const canto = tamanho >= 32 ? 'rounded-lg p-1' : 'rounded p-px'
  if (!logo) {
    return (
      <span aria-hidden="true" data-logo-liga="reserva" style={lado} className={cn(base, canto, 'bg-muted', className)}>
        <Trophy className="h-1/2 w-1/2 text-muted-foreground" />
      </span>
    )
  }
  return (
    <span aria-hidden="true" data-logo-liga={logo.fundo} style={lado} className={cn(base, canto, logo.fundo === 'claro' ? 'bg-white' : 'bg-slate-900', className)}>
      {/* Arquivo de ~4 KB: passar pelo otimizador da Vercel só gastaria cota. */}
      <Image src={logo.url} alt="" width={tamanho} height={tamanho} className="h-full w-full object-contain" unoptimized />
    </span>
  )
}
