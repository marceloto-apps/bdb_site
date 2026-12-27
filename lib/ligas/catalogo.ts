/** Agrupamento e busca do catálogo de ligas. */

const REGIOES = {
  'América do Sul': 'AR BO BR CL CO EC PE PY UY VE',
  Europa: 'AT BE BG CH CY CZ DE DK EN ES FI FR GR HR HU IE IL IS IT NL NO PL PT RO RS RU SCT SE SI SK TR UA',
  'América do Norte e Central': 'CA CR GT HN MX PA SV US',
  'Ásia e Oceania': 'AE AU CN ID IN IR JP KR MY NZ QA SA SG TH UZ VN',
  África: 'CI CM DZ EG GH KE MA NG SN TN ZA',
}

/** Na ordem em que aparecem na tela. Israel, Turquia, Rússia e Chipre jogam pela UEFA. */
export type Regiao = keyof typeof REGIOES | typeof OUTRAS
/** País fora da lista: a liga nova aparece, no fim, até alguém incluir o código acima. */
export const OUTRAS = 'Outras ligas'

const REGIAO_POR_PAIS = new Map(
  Object.entries(REGIOES).flatMap(([regiao, codigos]) => codigos.split(' ').map((codigo) => [codigo, regiao as Regiao] as const)),
)
export const regiaoDoPais = (codigo: string | null): Regiao => REGIAO_POR_PAIS.get(codigo ?? '') ?? OUTRAS

/** Mantém a ordem recebida dentro de cada grupo. Grupo sem liga não sai. */
export function agruparPorRegiao<T extends { codigoPais: string | null }>(ligas: T[]): { regiao: Regiao; ligas: T[] }[] {
  return ([...Object.keys(REGIOES), OUTRAS] as Regiao[])
    .map((regiao) => ({ regiao, ligas: ligas.filter((l) => regiaoDoPais(l.codigoPais) === regiao) }))
    .filter((grupo) => grupo.ligas.length > 0)
}

/** Sem acento e em minúscula. */
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Toda palavra digitada precisa estar no nome da liga ou do país, em qualquer ordem: "serie b italia" acha uma só.
 * Letra solta vale como palavra inteira ("serie a" não traz a Serie B da Itália); se assim nada aparece, vale como
 * começo de palavra, para a lista não sumir no meio da digitação ("estados u").
 */
export function filtrarLigas<T extends { nome: string; pais: string | null }>(ligas: T[], busca: string): T[] {
  const digitadas = normalizar(busca).split(/\s+/).filter(Boolean)
  const achar = (letraCabe: (palavra: string, letra: string) => boolean) =>
    ligas.filter((l) => {
      const alvo = normalizar(`${l.nome} ${l.pais ?? ''}`)
      const palavras = alvo.split(/[^a-z0-9]+/)
      return digitadas.every((d) => (d.length > 1 ? alvo.includes(d) : palavras.some((p) => letraCabe(p, d))))
    })
  const exatas = achar((palavra, letra) => palavra === letra)
  return exatas.length > 0 ? exatas : achar((palavra, letra) => palavra.startsWith(letra))
}
