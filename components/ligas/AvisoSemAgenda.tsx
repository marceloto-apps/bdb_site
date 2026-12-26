import { Calendar, Flag } from 'lucide-react'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'

/** O que aparece no lugar da lista quando não há próxima partida para mostrar. */
export function AvisoSemAgenda({ estado }: { estado: EstadoTemporada }) {
  const encerrada = estado.tipo === 'ENCERRADA'
  const Icone = encerrada ? Flag : Calendar
  const titulo = encerrada
    ? 'A temporada terminou.'
    : estado.tipo === 'EM_RECESSO'
      ? 'Não há jogo agendado por ora.'
      : 'Nenhuma partida agendada encontrada.'
  return (
    <div className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center justify-center h-full">
      <Icone className="w-8 h-8 mb-3 opacity-20" />
      <p>{titulo}</p>
      {encerrada && <p className="mt-1">Último jogo registrado: {estado.ultimoJogo}.</p>}
      <p className="text-xs mt-1">
        {encerrada
          ? 'As estatísticas e projeções dela continuam disponíveis na escolha de confronto.'
          : 'Utilize a escolha de confronto.'}
      </p>
    </div>
  )
}
