'use client'

import { useEffect, useRef, useState } from 'react'

const ALTURA_MINIMA = 900

interface MetodosFrameProps {
  origem: string
  token: string
}

/** Site de resultados embutido; ele avisa a própria altura por postMessage. */
export function MetodosFrame({ origem, token }: MetodosFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [altura, setAltura] = useState(ALTURA_MINIMA)
  // Só recebe valor depois que o listener existe (para não perder a primeira altura) e
  // não muda mais: um token novo num refresh da página não recarrega o iframe.
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    function aoReceber(e: MessageEvent) {
      if (e.origin !== origem || e.source !== frameRef.current?.contentWindow) return
      const { bdAltura, bdTopo } = e.data ?? {}
      if (Number.isFinite(bdAltura)) setAltura(Math.max(ALTURA_MINIMA, bdAltura))
      if (bdTopo) frameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    window.addEventListener('message', aoReceber)
    setSrc((atual) => atual ?? `${origem}/?sso=${encodeURIComponent(token)}`)
    return () => window.removeEventListener('message', aoReceber)
  }, [origem, token])

  if (!src) return <div style={{ minHeight: ALTURA_MINIMA }} />

  return (
    <iframe
      ref={frameRef}
      src={src}
      title="Resultados dos métodos Big Data"
      allow="clipboard-write"
      className="block w-full scroll-mt-20 border-0"
      style={{ height: altura }}
    />
  )
}
