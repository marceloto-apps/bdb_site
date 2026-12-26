import { Badge } from '@/components/ui/badge'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'

const CORES: Record<EstadoTemporada['tipo'], string> = {
  EM_ANDAMENTO: 'bg-green-500/10 hover:bg-green-500/10 text-green-500 border-green-500/30',
  EM_RECESSO: 'bg-yellow-500/10 hover:bg-yellow-500/10 text-yellow-600 border-yellow-500/30',
  ENCERRADA: 'bg-red-500/10 hover:bg-red-500/10 text-red-400 border-red-500/30',
  A_INICIAR: 'bg-blue-500/10 hover:bg-blue-500/10 text-blue-400 border-blue-500/30',
}

export function SeloTemporada({ estado }: { estado: EstadoTemporada }) {
  return (
    <Badge variant="outline" className={`${CORES[estado.tipo]} text-[10px] uppercase font-semibold tracking-wider py-0.5 px-2 whitespace-nowrap`}>
      {estado.rotulo}
    </Badge>
  )
}
