// scripts/backfill-team-stats.ts
// Rodar com: npx tsx scripts/backfill-team-stats.ts [--seasons-file <arquivo com um seasonId por linha>]
//
// ATENÇÃO: grava com createMany(skipDuplicates) — só INSERE o que falta, nunca atualiza. Para
// recalcular uma temporada, apague antes os league_snapshots e match_team_stats dela (o bdb_ingest
// faz isso com backup: `npm run futodds:reset-derived`). Sem --seasons-file, roda todas.

import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { normalizarXg } from "../lib/analytics/xg-jogo";
import { derivadasDaTemporada } from "../lib/ferramentas/backtest/backfill-logic";

const prisma = new PrismaClient();

async function main() {
  console.log("🚀 Iniciando processamento de backfill para MatchTeamStats e LeagueSnapshot...");

  // Buscar todas as competições e temporadas ativas
  const fileIdx = process.argv.indexOf("--seasons-file");
  const onlySeasons = fileIdx >= 0
    ? readFileSync(process.argv[fileIdx + 1], "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    : null;

  const seasons = await prisma.season.findMany({
    where: onlySeasons ? { id: { in: onlySeasons } } : undefined,
    include: {
      competition: true,
    },
  });

  console.log(`Lendo ${seasons.length} temporadas no total.`);

  for (const season of seasons) {
    const { competition } = season;
    console.log(`\n--------------------------------------------`);
    console.log(`📦 Processando: ${competition.name} (${season.year})`);

    // Buscar todas as partidas finalizadas dessa temporada
    const partidas = await prisma.match.findMany({
      where: {
        seasonId: season.id,
        status: "FINISHED",
      },
      include: {
        stats: true,
      },
      orderBy: {
        utcDate: "asc",
      },
    });

    // Uma fonte de xG por partida: TheStatsAPI onde mediu, FutOdds onde falta
    const matches = partidas.map((m) => normalizarXg(m));

    if (matches.length < 20) {
      console.log(`⚠️ Ignorado: Liga/Temporada com apenas ${matches.length} partidas concluídas (mínimo de 20 para modelagem).`);
      continue;
    }

    console.log(`Matches finalizados na temporada: ${matches.length}`);

    const { rho, snapshots: leagueSnapshotsData, times: teamStatsData } = derivadasDaTemporada(season.competitionId, matches);
    console.log(`🎯 Dixon-Coles Rho Global estimado: ${rho}`);

    // --- Inserir os Snapshots e Estatísticas de Times no Banco de forma Idempotente ---
    if (leagueSnapshotsData.length > 0) {
      console.log(`💾 Inserindo ${leagueSnapshotsData.length} snapshots de liga...`);
      await prisma.leagueSnapshot.createMany({
        data: leagueSnapshotsData,
        skipDuplicates: true,
      });
    }

    if (teamStatsData.length > 0) {
      console.log(`💾 Inserindo ${teamStatsData.length} registros de estatísticas de time...`);
      await prisma.matchTeamStats.createMany({
        data: teamStatsData,
        skipDuplicates: true,
      });
    }

    console.log(`✅ Concluído com sucesso para a temporada.`);
  }

  console.log("\n🏁 FINALIZADO: Todo o backfill foi concluído!");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error("❌ Erro fatal executando backfill:", e);
  process.exit(1);
});
