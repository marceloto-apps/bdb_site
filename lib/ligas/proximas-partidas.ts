import { getSaoPauloDateString } from '@/lib/utils/date-sp'

interface JogoAgendado {
  round: number | null
  utcDate: Date
  kickoffTbd: boolean
}

/** Uma rodada costuma ter perto de 10 jogos: é o tamanho da lista quando ela vai por data. */
const JOGOS_POR_RODADA = 10

/**
 * Recorte de "Próximas Partidas", a partir dos jogos por jogar em ordem cronológica.
 *
 * Liga com rodada: as N primeiras rodadas na ordem em que aparecem. O critério é a data, não o número: adiado fica
 * preso em rodada antiga, e pelas menores rodadas a corrente nunca apareceria. Jogo sem rodada fica de fora.
 * Liga sem nenhuma rodada: os primeiros dias (de Brasília), sempre inteiros, até somar o equivalente a N rodadas.
 * No mesmo dia, o jogo sem hora vai por último.
 */
export function recortarProximas<T extends JogoAgendado>(jogos: T[], rodadas: number) {
  const numeros = Array.from(new Set(jogos.flatMap((j) => (j.round === null ? [] : [j.round])))).slice(0, rodadas)
  if (numeros.length > 0) {
    return { agrupamento: 'RODADA' as const, rodadaAtual: numeros[0], partidas: jogos.filter((j) => j.round !== null && numeros.includes(j.round)) }
  }

  const porDia = new Map<string, T[]>()
  for (const j of jogos) {
    const dia = getSaoPauloDateString(j.utcDate)
    porDia.set(dia, [...(porDia.get(dia) ?? []), j])
  }
  const partidas: T[] = []
  for (const doDia of Array.from(porDia.values())) {
    if (partidas.length >= rodadas * JOGOS_POR_RODADA) break
    partidas.push(...doDia.filter((j) => !j.kickoffTbd), ...doDia.filter((j) => j.kickoffTbd))
  }
  return { agrupamento: 'DATA' as const, rodadaAtual: null, partidas }
}
