import React from 'react'

/** De qual fonte vem cada trecho do xG. Só aparece quando a amostra junta as duas. */
export function NotaFonteXg({ nota }: { nota?: string | null }) {
  if (!nota) return null
  return <p className="text-xs text-muted-foreground">{nota}</p>
}
