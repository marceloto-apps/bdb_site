import { formatHoraSP, FUSO_SP, getSaoPauloDayRange } from './date-sp'

/**
 * Data e hora de um jogo na tela. `Match.kickoffTbd` diz que a fonte só informou o dia: `utcDate` traz então uma hora
 * de enchimento (12:00 de Brasília), que não pode aparecer nem decidir se o jogo já começou.
 */
export const HORARIO_A_CONFIRMAR = 'horário a confirmar'

const diaMes = (data: Date) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_SP, day: '2-digit', month: '2-digit' }).format(data)

/** "29/01, 16:00" ou "29/01, horário a confirmar", sempre em Brasília: no fuso do aparelho o dia sem hora podia mudar. */
export function dataHoraDoJogo(utcDate: Date | string, kickoffTbd: boolean): string {
  const data = new Date(utcDate)
  return `${diaMes(data)}, ${kickoffTbd ? HORARIO_A_CONFIRMAR : formatHoraSP(data)}`
}

/** Recorte do Prisma para jogo que ainda não começou. O sem hora vale até o fim do dia dele. */
export function aindaPorJogar(agora: Date) {
  return {
    utcDate: { gte: getSaoPauloDayRange(agora).startUtc },
    OR: [{ kickoffTbd: true }, { utcDate: { gte: agora } }],
  }
}
