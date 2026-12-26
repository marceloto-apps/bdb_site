/**
 * Recorte de `seasons` para achar a temporada corrente de uma liga: o mesmo em toda página e rota.
 *
 * Na virada, a rotina do bdb_ingest pode deixar a anterior corrente enquanto ela tiver jogo aberto. Com duas, vale a
 * criada por último; sem a ordem, cada consulta poderia pegar uma, e a agenda de uma sairia com os números da outra.
 */
export const TEMPORADA_CORRENTE = {
  where: { isCurrent: true },
  orderBy: { createdAt: 'desc' },
  take: 1,
} as const
