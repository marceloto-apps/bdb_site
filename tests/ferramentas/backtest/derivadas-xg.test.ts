// tests/ferramentas/backtest/derivadas-xg.test.ts
// As derivadas (league_snapshots e match_team_stats) usam a leitura única do xG (lib/analytics/xg-jogo.ts).
import { describe, it, expect } from "vitest";
import { normalizarXg, type LinhaXg } from "@/lib/analytics/xg-jogo";
import { derivadasDaTemporada, type JogoDerivada } from "@/lib/ferramentas/backtest/backfill-logic";

const SEM_XG: LinhaXg = {
  homeXg: null, awayXg: null, homeXgFutodds: null, awayXgFutodds: null,
  homeXgFirstHalf: null, awayXgFirstHalf: null, homeXgSecondHalf: null, awayXgSecondHalf: null,
  homeXgFutoddsFirstHalf: null, awayXgFutoddsFirstHalf: null,
};
const OUTRAS = {
  homeCorners: 5, awayCorners: 4, homeShots: 12, awayShots: 9, homeShotsOnTarget: 4, awayShotsOnTarget: 3,
  homePassesTotal: null, homePassesAccurate: null, awayPassesTotal: null, awayPassesAccurate: null,
};

/** 21 jogos: A em casa contra 21 times; o último é o jogo avaliado, os 20 anteriores são a amostra. */
function temporada(xgDoJogo: (i: number) => { xg?: Partial<LinhaXg>; ethg?: number }) {
  const jogos = Array.from({ length: 21 }, (_, i) => {
    const { xg, ethg } = xgDoJogo(i);
    return normalizarXg({
      id: `m${i}`, seasonId: "S", competitionId: "C", homeTeamId: "A", awayTeamId: `T${i}`, status: "FINISHED",
      utcDate: new Date(Date.UTC(2026, 7, 1 + i)), fthg: 1, ftag: 1, ethg: ethg ?? null,
      stats: { ...OUTRAS, ...SEM_XG, ...xg },
    });
  }) as unknown as JogoDerivada[];
  const { snapshots, times } = derivadasDaTemporada("C", jogos);
  return {
    liga: snapshots.find((s) => s.matchId === "m20")!,
    time: times.find((t) => t.matchId === "m20" && t.side === "HOME" && t.window === null)!,
    ultimos5: times.find((t) => t.matchId === "m20" && t.side === "HOME" && t.window === 5)!,
  };
}

const TSA = { homeXg: 2, awayXg: 1 };
const FUT = { homeXgFutodds: 1, awayXgFutodds: 0.5 };

describe("xG das derivadas", () => {
  it("0 e 0 da TheStatsAPI fica fora da média; sem outra fonte, a liga perde o mínimo de 20", () => {
    const { liga, time } = temporada((i) => ({ xg: i < 10 ? { homeXg: 0, awayXg: 0 } : TSA }));
    expect(time.xg).toBe(2);
    expect([liga.muH_xg, liga.muA_xg]).toEqual([null, null]);
    expect(liga.totalJogos).toBe(20);
  });

  it("0 e 0 da TheStatsAPI dá lugar à FutOdds", () => {
    const { liga, time } = temporada((i) => ({ xg: i < 10 ? { homeXg: 0, awayXg: 0, ...FUT } : TSA }));
    expect([liga.muH_xg, liga.muA_xg]).toEqual([1.5, 0.75]);
    expect(time.xg).toBe(1.5);
  });

  it("zero de um lado só é valor", () => {
    const { liga, time } = temporada(() => ({ xg: { homeXg: 0, awayXg: 1 } }));
    expect(time.xg).toBe(0);
    expect(liga.muA_xg).toBe(1);
  });

  it("jogo só com FutOdds entra; com as duas, vale a TheStatsAPI", () => {
    const { liga, time, ultimos5 } = temporada((i) => ({ xg: i < 10 ? { ...TSA, ...FUT } : FUT }));
    expect([liga.muH_xg, liga.muA_xg]).toEqual([1.5, 0.75]);
    expect(time.xg).toBe(1.5);
    expect(ultimos5.xg).toBe(1);
  });

  it("um lado nulo não serve e não é completado pela outra fonte", () => {
    const { liga, time } = temporada((i) => ({
      xg: i === 0 ? { homeXg: 9, awayXg: null } : i === 1 ? { homeXg: 9, awayXg: null, ...FUT } : TSA,
    }));
    expect(liga.muH_xg).toBeNull(); // 19 jogos com xG
    expect(time.xg).toBe(Number(((1 + 18 * 2) / 19).toFixed(4)));
  });

  it("prorrogação na TheStatsAPI: soma dos tempos; sem os tempos, o jogo inteiro", () => {
    const tempos = { homeXgFirstHalf: 0.5, awayXgFirstHalf: 0.5, homeXgSecondHalf: 1, awayXgSecondHalf: 0.5 };
    const comTempos = temporada(() => ({ ethg: 2, xg: { homeXg: 3, awayXg: 2, ...tempos } }));
    expect([comTempos.liga.muH_xg, comTempos.liga.muA_xg]).toEqual([1.5, 1]);
    const semTempos = temporada(() => ({ ethg: 2, xg: { homeXg: 3, awayXg: 2 } }));
    expect(semTempos.time.xg).toBe(3);
  });

  it("prorrogação na FutOdds: o jogo inteiro não é usado", () => {
    const { liga, time } = temporada((i) => ({
      ethg: i === 0 ? 2 : undefined,
      xg: i === 0 ? { homeXgFutodds: 9, awayXgFutodds: 9, homeXgFutoddsFirstHalf: 1, awayXgFutoddsFirstHalf: 1 } : FUT,
    }));
    expect(time.xg).toBe(1);
    expect(liga.muH_xg).toBeNull(); // 19 jogos com xG
  });
});
