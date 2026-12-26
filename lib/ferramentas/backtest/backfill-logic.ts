// lib/ferramentas/backtest/backfill-logic.ts
//
// Derivadas pré-jogo do backtest (`league_snapshots` e `match_team_stats`). O bdb_ingest tem um
// porte deste cálculo em `src/lib/site-stats.ts`, usado na rotina diária: mudou aqui, muda lá.

import type { Match } from "@prisma/client";
import { calcularMediasLiga } from "@/lib/analytics/medias";
import { estimarPiLiga } from "@/lib/analytics/zero-inflated";
import { calcularVarianciaGols } from "@/lib/analytics/negative-binomial";
import { estimarRhoEmpirico } from "@/lib/analytics/dixon-coles";
import type { FonteXg } from "@/lib/analytics/xg-jogo";

export interface MatchData {
  id: string;
  seasonId: string;
  competitionId?: string;
  homeTeamId: string;
  awayTeamId: string;
  status: string;
  utcDate: Date;
  fthg: number | null;
  ftag: number | null;
  stats?: {
    homeCorners: number | null;
    awayCorners: number | null;
    homeShots: number | null;
    awayShots: number | null;
    homeShotsOnTarget: number | null;
    awayShotsOnTarget: number | null;
    // xG já resolvido por `normalizarXg` (lib/analytics/xg-jogo.ts): uma fonte só por partida.
    // `fonteXg` é obrigatório para a linha crua do banco, com as duas fontes, não entrar aqui.
    homeXg: number | null;
    awayXg: number | null;
    fonteXg: FonteXg | null;
    homePassesTotal: number | null;
    homePassesAccurate: number | null;
    awayPassesTotal: number | null;
    awayPassesAccurate: number | null;
  } | null;
}

// Função auxiliar para calcular desvio padrão e coeficiente de variação
export function calcularCV(valores: number[]): number {
  if (valores.length === 0) return 0;
  const media = valores.reduce((s, v) => s + v, 0) / valores.length;
  if (media === 0) return 0;
  const variancia = valores.reduce((s, v) => s + Math.pow(v - media, 2), 0) / valores.length;
  const dp = Math.sqrt(variancia);
  return dp / media;
}

/**
 * Filtra as partidas passadas válidas para uma partida de referência, garantindo:
 * 1. Isolamento de temporada (m.seasonId === partidaReferencia.seasonId)
 * 2. Exclusão de dados futuros (m.utcDate < partidaReferencia.utcDate)
 * 3. Exclusão do próprio jogo (m.id !== partidaReferencia.id)
 * 4. Apenas jogos finalizados (m.status === 'FINISHED')
 */
export function obterPartidasPassadasValidas(
  partidaReferencia: { id: string; utcDate: Date; seasonId: string },
  todasAsPartidas: MatchData[]
): MatchData[] {
  return todasAsPartidas.filter(
    (m) =>
      m.seasonId === partidaReferencia.seasonId &&
      m.status === "FINISHED" &&
      m.id !== partidaReferencia.id &&
      m.utcDate.getTime() < partidaReferencia.utcDate.getTime()
  );
}

/**
 * Calcula as estatísticas de time pré-jogo para uma determinada janela
 */
export function calcularStatsParaTime(
  teamId: string,
  pastMatchesInSeason: MatchData[],
  windowSize: number | null
): {
  avgGoalsScored: number;
  avgGoalsConceded: number;
  cvGoals: number;
  avgCorners: number | null;
  avgShots: number | null;
  avgShotsOnTarget: number | null;
  xg: number | null;
  passAccuracy: number | null;
} | null {
  // Filtrar jogos passados do time (como home ou away)
  const teamPastMatches = pastMatchesInSeason.filter(
    (m) => m.homeTeamId === teamId || m.awayTeamId === teamId
  );

  // Selecionar os últimos N jogos do time
  const sample = windowSize
    ? teamPastMatches.slice(-windowSize)
    : teamPastMatches;

  // Mínimo de 4 partidas para computar médias confiáveis (Phase 2.5)
  if (sample.length < 4) {
    return null;
  }

  let goalsScoredSum = 0;
  let goalsConcededSum = 0;
  const goalsScoredList: number[] = [];

  let cornersSum = 0;
  let cornersCount = 0;

  let shotsSum = 0;
  let shotsCount = 0;

  let shotsOnTargetSum = 0;
  let shotsOnTargetCount = 0;

  let xgSum = 0;
  let xgCount = 0;

  let passAccuracySum = 0;
  let passAccuracyCount = 0;

  for (const m of sample) {
    const isHome = m.homeTeamId === teamId;
    const scored = isHome ? (m.fthg ?? 0) : (m.ftag ?? 0);
    const conceded = isHome ? (m.ftag ?? 0) : (m.fthg ?? 0);

    goalsScoredSum += scored;
    goalsConcededSum += conceded;
    goalsScoredList.push(scored);

    const s = m.stats;
    if (s) {
      // Corners
      const corners = isHome ? s.homeCorners : s.awayCorners;
      if (corners != null) {
        cornersSum += corners;
        cornersCount++;
      }

      // Shots
      const shots = isHome ? s.homeShots : s.awayShots;
      if (shots != null) {
        shotsSum += shots;
        shotsCount++;
      }

      // Shots on Target
      const shotsOnTarget = isHome ? s.homeShotsOnTarget : s.awayShotsOnTarget;
      if (shotsOnTarget != null) {
        shotsOnTargetSum += shotsOnTarget;
        shotsOnTargetCount++;
      }

      // xG
      const xg = isHome ? s.homeXg : s.awayXg;
      if (xg != null) {
        xgSum += xg;
        xgCount++;
      }

      // Pass Accuracy
      const passesTotal = isHome ? s.homePassesTotal : s.awayPassesTotal;
      const passesAccurate = isHome ? s.homePassesAccurate : s.awayPassesAccurate;
      if (passesTotal && passesAccurate != null) {
        passAccuracySum += passesAccurate / passesTotal;
        passAccuracyCount++;
      }
    }
  }

  return {
    avgGoalsScored: Number((goalsScoredSum / sample.length).toFixed(4)),
    avgGoalsConceded: Number((goalsConcededSum / sample.length).toFixed(4)),
    cvGoals: Number(calcularCV(goalsScoredList).toFixed(4)),
    avgCorners: cornersCount > 0 ? Number((cornersSum / cornersCount).toFixed(4)) : null,
    avgShots: shotsCount > 0 ? Number((shotsSum / shotsCount).toFixed(4)) : null,
    avgShotsOnTarget: shotsOnTargetCount > 0 ? Number((shotsOnTargetSum / shotsOnTargetCount).toFixed(4)) : null,
    xg: xgCount > 0 ? Number((xgSum / xgCount).toFixed(4)) : null,
    passAccuracy: passAccuracyCount > 0 ? Number((passAccuracySum / passAccuracyCount).toFixed(4)) : null,
  };
}

const JANELAS = [5, 10, 20, 40, null] as const; // null = temporada inteira
const MIN_JOGOS_LIGA = 20;
const r4 = (n: number) => Number(n.toFixed(4));

/** Partida da temporada com o xG já resolvido (`normalizarXg`). */
export type JogoDerivada = Match & MatchData;

/**
 * Linhas de `league_snapshots` e `match_team_stats` de uma temporada, sem gravar.
 * `jogos`: encerrados da temporada, em ordem de data. O rho é o da temporada inteira.
 */
export function derivadasDaTemporada(competitionId: string, jogos: JogoDerivada[]) {
  let rho = 0;
  try {
    rho = estimarRhoEmpirico(jogos, calcularMediasLiga(jogos));
  } catch (e) {
    console.warn(`⚠️ Erro ao estimar Dixon-Coles Rho para a temporada: ${(e as Error).message}. Usando default = 0.`);
  }

  const snapshots = [];
  const times = [];
  for (const jogo of jogos) {
    // Só o que foi jogado na mesma temporada ANTES deste jogo
    const passados = obterPartidasPassadasValidas(jogo, jogos) as JogoDerivada[];

    // Placar nulo não conta para o mínimo, como em calcularMediasLiga
    if (passados.filter((m) => m.fthg !== null && m.ftag !== null).length >= MIN_JOGOS_LIGA) {
      const medias = calcularMediasLiga(passados);
      const pi = estimarPiLiga(passados, medias);
      const variancia = calcularVarianciaGols(passados, medias);
      const comXg = passados.flatMap((m) =>
        m.stats?.homeXg != null && m.stats.awayXg != null ? [{ home: m.stats.homeXg, away: m.stats.awayXg }] : []
      );
      const mediaXg = (lado: "home" | "away") =>
        comXg.length >= MIN_JOGOS_LIGA ? r4(comXg.reduce((s, x) => s + x[lado], 0) / comXg.length) || null : null;

      snapshots.push({
        competitionId,
        seasonId: jogo.seasonId,
        matchId: jogo.id,
        utcDate: jogo.utcDate,
        muH: r4(medias.muH),
        muA: r4(medias.muA),
        varH: r4(variancia.varCasa),
        varA: r4(variancia.varFora),
        piH: r4(pi.piH),
        piA: r4(pi.piA),
        rho,
        totalJogos: passados.length,
        muH_xg: mediaXg("home"),
        muA_xg: mediaXg("away"),
      });
    }

    for (const side of ["HOME", "AWAY"] as const) {
      const teamId = side === "HOME" ? jogo.homeTeamId : jogo.awayTeamId;
      for (const window of JANELAS) {
        const stats = calcularStatsParaTime(teamId, passados, window);
        if (stats) times.push({ matchId: jogo.id, teamId, side, window, ...stats });
      }
    }
  }
  return { rho, snapshots, times };
}
