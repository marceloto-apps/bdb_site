'use client'

import { useState } from 'react'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LigaCard, type LigaCardProps } from '@/components/ligas/LigaCard'
import { agruparPorRegiao, filtrarLigas, normalizar } from '@/lib/ligas/catalogo'

export type LigaDoCatalogo = LigaCardProps & { codigoPais: string | null }

/** Recebe as ligas já na ordem da tela; a busca e o agrupamento não mexem nela. */
export function CatalogoLigas({ ligas }: { ligas: LigaDoCatalogo[] }) {
  const [busca, setBusca] = useState('')
  const encontradas = filtrarLigas(ligas, busca)
  const grupos = agruparPorRegiao(encontradas)

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              aria-label="Buscar liga ou país"
              placeholder="Buscar liga ou país..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-9 pr-11 h-11"
            />
            {busca && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setBusca('')}
                className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {encontradas.length} {encontradas.length === 1 ? 'liga' : 'ligas'}
          </p>
        </div>

        {grupos.length > 1 && (
          <nav aria-label="Regiões" className="flex flex-wrap gap-2">
            {grupos.map(({ regiao, ligas }) => (
              <a
                key={regiao}
                href={`#${ancora(regiao)}`}
                className="px-3 py-2 rounded-full border bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary transition-colors whitespace-nowrap"
              >
                {regiao} ({ligas.length})
              </a>
            ))}
          </nav>
        )}
      </div>

      {grupos.map(({ regiao, ligas }) => (
        <section key={regiao} id={ancora(regiao)} aria-label={regiao} className="space-y-4 scroll-mt-20">
          <h2 className="font-display text-xl font-bold flex items-baseline gap-2">
            {regiao}
            <span className="text-sm font-medium text-muted-foreground">{ligas.length}</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {ligas.map((liga) => (
              <LigaCard key={liga.slug} {...liga} />
            ))}
          </div>
        </section>
      ))}

      {grupos.length === 0 && (
        <div className="flex flex-col items-center p-10 text-center border border-dashed rounded-xl bg-card">
          <Search className="h-10 w-10 text-muted-foreground opacity-50" />
          <h3 className="mt-4 text-lg font-medium break-words max-w-full">Nenhuma liga encontrada para “{busca.trim()}”</h3>
          <p className="text-muted-foreground text-sm mt-1">Confira a grafia ou busque pelo nome do país.</p>
          <Button variant="outline" className="mt-4" onClick={() => setBusca('')}>Limpar busca</Button>
        </div>
      )}
    </div>
  )
}

const ancora = (regiao: string) => normalizar(regiao).replace(/\s+/g, '-')
