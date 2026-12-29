/**
 * Logo de cada liga, em `public/images/ligas/<slug>.png` (112 × 112 px, fundo transparente).
 * São arquivos do site, e não uma coluna no banco: são poucos e quase nunca mudam.
 * O valor é o fundo em que o logo aparece: os brancos somem no claro. Origem e pendências no plano das ligas (§5.16).
 */
export type FundoLogo = 'claro' | 'escuro'

const ESCUROS = [
  'besta-deild-karla', 'challenger-pro-league', 'danish-1st-division', 'danish-superliga', 'eredivisie', 'fifa-world-cup',
  'scottish-championship', 'scottish-league-one', 'scottish-premiership', 'veikkausliiga',
]

const CLAROS = [
  '2-bundesliga', '2-liga-austria', '3-liga', 'a-league', 'allsvenskan', 'austrian-bundesliga', 'botola-pro', 'brasileirao-serie-a',
  'brasileirao-serie-b', 'bundesliga', 'canadian-premier-league', 'cfa-super-league', 'challenge-league', 'championship', 'chilean-primera-division',
  'cypriot-first-division', 'czech-first-league', 'division-profesional', 'eerste-divisie', 'egyptian-premier-league', 'ekstraklasa', 'eliteserien',
  'hnl', 'ireland-1st-division', 'ireland-premier-division', 'israeli-premier-league', 'j1-league', 'j2-league', 'k-league-1', 'k-league-2',
  'la-liga', 'laliga-2', 'league-one', 'league-two', 'liga-mx-apertura', 'liga-mx-clausura', 'liga-portugal-2', 'liga-portugal', 'liga-profesional',
  'ligapro-serie-a', 'ligue-1', 'ligue-2', 'malaysia-super-league', 'mls', 'mozzart-bet-superliga', 'national-league', 'nb-i', 'nike-liga',
  'norwegian-1st-division', 'npl-new-south-wales', 'npl-victoria', 'nwsl', 'parva-liga', 'peruvian-liga-1', 'premier-league', 'primera-a-apertura',
  'primera-division-apertura', 'primera-nacional', 'pro-league', 'prvaliga', 'romanian-super-liga', 'russian-premier-league', 'saudi-pro-league',
  'serie-a', 'serie-b', 'south-african-premier-division', 'stars-league', 'stoiximan-super-league', 'superettan', 'swiss-super-league',
  'trendyol-super-lig', 'turkey-1-lig', 'uae-pro-league', 'ukrainian-premier-league', 'uruguayan-primera-division', 'usl-championship',
  'usl-league-one', 'v-league-1', 'ykkosliiga',
]

export const LOGOS_LIGAS: ReadonlyMap<string, FundoLogo> = new Map([
  ...CLAROS.map((slug) => [slug, 'claro'] as const),
  ...ESCUROS.map((slug) => [slug, 'escuro'] as const),
])

export function logoDaLiga(slug: string): { url: string; fundo: FundoLogo } | null {
  const fundo = LOGOS_LIGAS.get(slug)
  return fundo ? { url: `/images/ligas/${slug}.png`, fundo } : null
}
