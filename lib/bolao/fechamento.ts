import { getSaoPauloDayRange } from '@/lib/utils/date-sp'

const UMA_HORA_MS = 60 * 60 * 1000

/**
 * Quando o palpite fecha: 1 hora antes do jogo. Sem hora informada, à 0h do dia do jogo (Brasília), porque ele pode
 * começar a qualquer momento do dia. A mesma conta vale na tela e na rota que grava.
 */
export function fechamentoDoPalpite(jogo: { utcDate: Date | string; kickoffTbd: boolean }): Date {
  const inicio = new Date(jogo.utcDate)
  return jogo.kickoffTbd ? getSaoPauloDayRange(inicio).startUtc : new Date(inicio.getTime() - UMA_HORA_MS)
}
