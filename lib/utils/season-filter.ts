/**
 * Utilitários para filtrar dados pela temporada corrente.
 * 
 * O banco pode conter partidas de temporadas anteriores associadas à mesma season.
 * Essas funções garantem que apenas dados da temporada atual sejam usados
 * para análises, mantendo dados anteriores apenas para backtest.
 */

/**
 * 1º de janeiro do ano em que a temporada começa: "2027" e "27/28" dão 2027.
 * É uma trava a mais, não o corte da temporada (isso é o `seasonId`).
 */
export function getSeasonStartDate(seasonYear: string): Date {
  const ano = parseInt(seasonYear, 10)
  return new Date(Date.UTC(ano < 100 ? 2000 + ano : ano, 0, 1))
}

/**
 * Retorna um filtro Prisma `utcDate` que restringe ao ano da temporada.
 * Usar em `where` do Prisma: `utcDate: getSeasonDateFilter(season.year)`
 */
export function getSeasonDateFilter(seasonYear: string): { gte: Date } {
  return { gte: getSeasonStartDate(seasonYear) }
}

/**
 * Filtra um array de partidas (já carregado) para manter apenas
 * as da temporada indicada pelo ano.
 */
export function filterMatchesBySeason<T extends { utcDate: Date | string }>(
  matches: T[],
  seasonYear: string
): T[] {
  const start = getSeasonStartDate(seasonYear)
  return matches.filter(m => {
    const date = m.utcDate instanceof Date ? m.utcDate : new Date(m.utcDate)
    return date >= start
  })
}
