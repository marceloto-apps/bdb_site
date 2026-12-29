# Ligas — dados que faltam e plano em etapas (bdb_site + bdb_ingest)

> Levantado em 26/12/2026, com leitura do código dos dois repositórios e consultas somente leitura ao
> banco. Uma etapa por chat. Cada etapa termina com relatório, aprovação e o prompt da seguinte.
> **Situação em 28/12/2026: as 11 etapas estão feitas (§5), com a rotina (ingest) na VPS e o site publicado em 27/12.** Depois delas, o acesso às rotas de liga (§5.15) e os logos das ligas (§5.16), publicados em 28/12. O §1 é a fotografia de antes delas.
> Contexto da ingestão: `bdb_ingest/docs/FUTODDS.md` (§7 regras, §10 etapas já feitas).

## 1. Diagnóstico

### 1.1 O que aconteceu

A TheStatsAPI parou em 15/10/2026. A FutOdds fechou a lacuna (16/10 em diante) e roda no diário desde
25/12. Pela regra "métricas diferentes não se misturam" (FUTODDS.md §7.1), parte do dado novo foi para
colunas e tabelas novas que o site ainda não lê. O banco está completo; o site é que ficou para trás.

No xG a separação é por **fonte**, não por métrica: `homeXg/awayXg` (TheStatsAPI) e
`homeXgFutodds/awayXgFutodds` são as duas xG total, com pênalti. Versões anteriores deste plano diziam que a
coluna da TheStatsAPI era xG sem pênalti; estava errado (conferência em FUTODDS.md §10.10).

### 1.2 O caso do print (Ipswich x Brentford, Premier League)

- A temporada tem as 16 rodadas, todas com placar e estatística.
- O site lê xG só de `MatchStats.homeXg/awayXg` (TheStatsAPI), preenchido até a rodada 6. Da rodada 7 em
  diante o xG está em `homeXgFutodds/awayXgFutodds`, que não existe no `schema.prisma` do site.
- `calcularMediasTimeXG` exige 4 jogos em casa e 4 fora **com xG** (`lib/analytics/medias.ts:110`).
  O Ipswich tem 3 em casa com xG; o Brentford, 3 fora. A função lança erro.
- A rota trata qualquer erro como "exige 4 jogos em casa e 4 fora" (`previsao/route.ts:359`), por isso a
  mensagem diz 7/9 e 9/7 e mesmo assim recusa.
- O gráfico "Evoluções por Partida" mostra 7 pontos porque, no contexto Casa/Fora, só entram os jogos do
  time naquele mando (7 em casa, 7 fora). Não falta jogo; falta dizer isso na tela e oferecer "todos".

### 1.3 Alcance (temporadas correntes, 88 ligas)

| Medida | Valor |
| --- | --- |
| Times cuja previsão quebra hoje pela regra do xG | 577 de 1.468, em 42 ligas |
| Ligas em que todos os times quebram | 25 (Premier, La Liga, Serie A, Bundesliga…) |
| Times que ainda quebrariam lendo também o xG da FutOdds | 153, em 14 ligas (cobertura parcial da fonte) |
| Jogos com as duas colunas de xG preenchidas | 0 (não há como comparar as escalas jogo a jogo) |
| Média de xG total por jogo, Big 5: TheStatsAPI (270 jogos) × FutOdds (450 jogos) | 3,12 × 3,04 |

### 1.4 O que falta, por dado

| Dado | Situação no banco | Efeito no site | Onde corrigir |
| --- | --- | --- | --- |
| xG depois de 15/10 | em `homeXgFutodds/awayXgFutodds` (xG total, com pênalti, como o da TheStatsAPI) | previsão quebra; médias e gráfico de xG param em 15/10; selo xG de Jogos do Dia | site (ler) + ingest (preencher a coluna nova nos jogos de ago–15/10) |
| xG nas derivadas (`league_snapshots`, `match_team_stats`) | calculadas só com `homeXg` | Laboratório e Backtest sem xG depois de 15/10 | site (`scripts/backfill-team-stats.ts`) + ingest (`src/lib/site-stats.ts`, porte do mesmo código) |
| Estatística de jogador por partida | `PlayerMatchStats` tem 0 de 5.331 jogos depois de 15/10 (decisão de não gravar, §10.7) | aba Jogadores congelada em 15/10, sem aviso | site (aviso; depois ler `player_form_snapshots`, 1,7 milhão de linhas) |
| Passes, duelos, grandes chances | nulos em 100% dos jogos novos (a fonte não tem) | nenhum: os painéis de ligas não usam | — |
| Faltas | nulas em 1.308 de 5.331 jogos novos | aba Escanteios/Cartões/Faltas parcial | ingest (conferir se a fonte tem) + site (mostrar n) |
| Placar do 1º tempo | nulo em 5.094 de 11.212 jogos anteriores a 16/10; 0 depois | gols de 1º tempo com amostra pela metade | ingest (FutOdds preenche campo nulo, §7.1 regra 2) |
| `MatchStats` ausente | 1.547 de 11.212 jogos anteriores a 16/10 | escanteios e cartões faltando nesses jogos | ingest (mesma regra) |
| Rodada | nula em 768 jogos (MLS 307 de 538, Veikkausliiga 177 de 179, USL League One 272 de 279) | filtro de rodadas sem efeito; "Próximas Partidas" descarta jogo sem rodada | ingest (estimar) + site (não exigir rodada) |
| Agenda | FutOdds até ~5,5 dias, Flashscore até 14 dias: 442 jogos futuros | "Próximas Partidas" vazia em liga em recesso ou encerrada (55 de 88); é o esperado, mas a tela não explica | site (sinalizar) |
| Hora do jogo vinda do Flashscore | 15:00 UTC quer dizer "hora não informada" (262 jogos `fs_`) | site mostra 12:00 como se fosse a hora | ingest (marcar) + site (mostrar "a confirmar") |
| Jogos parados em SCHEDULED no passado | 16 (África do Sul 7, League One 5…), todos `mt_` | ficam fora das contas e da agenda | ingest (a regra de 48 h só vale para `fo_`/`fs_`) |
| Escudos | `teams.logoUrl` nulo nos 2.051 times; competição não tem coluna de logo | nenhum escudo no site | ingest (a FutOdds tem rota de escudo) + site |
| Nome de time revisado | 266 sem revisão | nome cru da fonte | ingest (`identity:names`) |
| Virada de temporada | a rotina cria a temporada nova com 3 jogos na agenda e tira a anterior de corrente | lista de times vazia e sem previsão por ~2 meses (Brasileirão 2027 em janeiro) | site + ingest |
| Scheduler da VPS | PM2 não sobe no boot (causa da parada de 17/10) | um reinício da VPS repete a lacuna | ingest (pendente de sudo) |

Saúde da rotina em 25–26/12: todos os jobs FUTODDS, ODDSP e FLASHSCORE concluídos; um `FPT_RECONCILE`
falhou antes da correção já publicada.

### 1.5 xG por fonte, liga a liga (conferido em 26/12/2026)

A cobertura da FutOdds é binária por liga: ou quase todos os jogos têm xG, ou nenhum. Nas respostas cruas
em cache (`bdb_ingest/temp/futodds/ended-stats`), o jogo da Premier League traz `xg`; os da 3. Liga, da
Tchéquia, da Ucrânia e da National League não trazem o campo.

| Grupo | Ligas | TheStatsAPI até 15/10 | FutOdds depois | Consequência |
| --- | --- | --- | --- | --- |
| As duas fontes cobrem | 23 | ≥ 80% | ≥ 80% | série contínua |
| FutOdds cobre melhor | 31 (25 parciais + 6 que não tinham) | 0 a 79% | ≥ 80% | preencher o xG da FutOdds no passado **aumenta** a cobertura da temporada |
| FutOdds não tem xG | 31 | 16 parciais (23 a 60%), 1 alta (Primera Nacional, 83%), 14 sem | 0% | sem xG depois de 15/10; previsão só com gols |
| Temporada acabou antes de 16/10 | 3 | ≥ 88% | — | nada a fazer |

Ligas sem xG na FutOdds: 3. Liga, 2. Liga (Áustria), Besta deild, Botola Pro, Challenge League, Chipre,
Tchéquia, Irlanda 1ª Divisão, Israel, J2, K League 1 e 2, Liga Portugal 2, Malásia, Sérvia, National
League, NB I, Noruega 1ª Divisão, Bulgária, Paraguai, Primera Nacional, Eslovênia, Rússia, Scottish
Championship, Scottish League One, Superettan, Ucrânia, Uruguai, V.League 1, Veikkausliiga e Ykkösliiga.

## 2. Decisões (respondidas pelo usuário em 26/12/2026)

| # | Decisão | Resposta |
| --- | --- | --- |
| D1 | xG depois de 15/10 | As duas histórias ficam guardadas, cada uma na sua coluna, sem sobrescrever. A FutOdds segue depois de 15/10 e **uma fonte cobre a outra**: a leitura usa a TheStatsAPI onde existe e a FutOdds onde falta, e a consulta histórica por fonte continua possível. **Emendar em todas as ligas**, inclusive nas 26 em que a FutOdds fica bem mais baixa: partidas de fontes diferentes podem entrar na mesma média. **Cada partida usa uma fonte só**, a mesma para mandante e visitante, nunca as duas. |
| D2 | Time sem 4 jogos com xG | Não deveria faltar. Conferido: falta de verdade em 31 ligas (§1.5). Nelas a previsão segue só com gols, com aviso. Fica a pergunta ao suporte da FutOdds e a busca de outra fonte para essas ligas. |
| D3 | Aba Jogadores | Adiada. Agora só o aviso da data do último dado. O estudo do que a FutOdds oferece para jogador fica para depois da transição. |
| D4 | Gráfico de evolução | Aprovada: Casa/Fora como padrão, com rótulo e botão "Todos os jogos". |
| D5 | xG nas derivadas | Aprovada: mesma regra da D1, com backup. |
| D6 | Temporada nova | **Temporadas não se comunicam.** Liga recém-virada mostra só o descritivo da temporada nova até haver amostra. Exceção: torneios de turno tratados como temporadas separadas (Apertura/Clausura). Hoje é só a Liga MX (`SPLIT_SEASON_LEAGUES` no bdb_ingest); Colômbia e Paraguai já guardam o ano inteiro numa temporada só. |

**Nome para temporada finalizada:** "Temporada encerrada". Estados do cartão da liga: "Em andamento",
"Em recesso" (pausa dentro da temporada), "Temporada encerrada" e "Início em dd/mm" (temporada nova
criada, ainda sem jogo disputado).

## 3. Etapas (revistas em 26/12/2026)

O foco é recuperar a transição TheStatsAPI → FutOdds (etapas 1 a 5). "Repo" indica onde abrir o chat.

| Etapa | Repo | Entrega | Aceite | Depende de |
| --- | --- | --- | --- | --- |
| 1. Destravar a previsão — **feita** (`b23c78f`) | site | falta de xG do time não derruba o cálculo (segue com gols, com aviso); mensagem de erro com o motivo real; testes | Ipswich x Brentford projeta; os 577 times projetam; testes verdes | — |
| 2. xG da FutOdds no histórico — **feita** (`0f57774` no bdb_ingest) | ingest | preencher `home/awayXgFutodds` (FT e 1º tempo) nos jogos que já existiam, das temporadas 23/24 e 2023 em diante, a partir do cache; só a coluna da FutOdds; relatório por liga comparando as duas fontes nos jogos que passam a ter as duas | cobertura por liga antes e depois; diferença média e dispersão entre as fontes; nenhuma coluna da TheStatsAPI alterada | — |
| 3. Leitura unificada do xG — **feita** (§5.3) | site | colunas no `schema.prisma` (sem DDL); função única "xG do jogo": TheStatsAPI onde existe, FutOdds onde falta, com a origem no retorno; todos os pontos de leitura passam por ela (13 arquivos); nota na tela com fonte e data; aviso de data na aba Jogadores (D3) | xG na Premier ≥ 95% dos jogos; mesmos números em previsão, estatísticas e gráfico; consulta por fonte isolada continua possível | 1, 2 |
| 4. Completar o resto da transição — **feita** (§5.4) | ingest | 1º tempo, `MatchStats` ausente e faltas onde estavam nulos; valores de 120 min e 0-0 falsos anulados; os 16 jogos parados resolvidos; rodada fica nula (a fonte não tem, §5.4) | nulos por liga antes e depois; nada da TheStatsAPI sobrescrito | — |
| 5. Derivadas — **feita** (§5.5) | site + ingest | regra da etapa 3 (`lib/analytics/xg-jogo.ts`) em `scripts/backfill-team-stats.ts`, em `bdb_ingest/src/lib/site-stats.ts` e na carga do Laboratório; recálculo com backup | 200 linhas conferidas iguais entre os dois códigos; Laboratório com xG depois de 15/10 | 3, 4 |
| 6. Fechamento de temporada — **feita** (§5.6) | ingest + site | ingest marca a temporada encerrada em `Season.endDate`, pelo calendário completo do Flashscore; site mostra "Temporada encerrada" no cartão e na página da liga, troca "Próximas Partidas" por aviso e deixa de oferecer o selo fixo em código | as 31 ligas de ano civil já terminadas (32 com a Copa do Mundo, que não tem cartão) aparecem como encerradas; liga em recesso não | 4 (jogos parados) |
| 7. Tela do confronto — **feita** (§5.7) | site | limpar o cálculo ao trocar de confronto; gráfico com rótulo do mando, botão "Todos os jogos" e rodada no eixo (D4); texto "null" na sugestão do motor; cancelamento de requisições; estado de erro nas abas | sem números de outro confronto na tela; todos os jogos de cada time visíveis em "Todos os jogos" (17 em 26/12, depois da rodada 17) | — |
| 8. Temporada nova — **feita** (§5.8 no site, §5.9 no ingest) | site + ingest | lista de times pelos jogos da temporada, disputados ou na agenda (o "elenco" não existe: `TeamSeason` está vazia); só descritivo até haver amostra (D6); exceção Liga MX: Clausura usa o Apertura anterior como base, e vice-versa; estado "Início em dd/mm" | liga virada abre com times e agenda no primeiro dia; nenhuma conta mistura temporadas fora da exceção | 6 |
| 9. Agenda e catálogo — **parte A na produção e na VPS** (§5.10); **parte B publicada** (§5.11) | ingest + site | marca de "hora não informada" nos jogos do Flashscore; "Próximas Partidas" sem exigir rodada; busca e agrupamento no catálogo | nenhum 12:00 falso; busca funcionando | 6 |
| 10. Escudos e nomes — **parte A na produção e na VPS** (§5.12); **parte B publicada** (§5.13) | ingest + site | escudos da FutOdds em `teams.logoUrl`; logo de competição; revisão dos 266 nomes; selo FREE/VIP por uma fonte só | escudos nas telas de liga e Jogos do Dia | — |
| 11. VPS — **feita, na VPS desde 28/12/2026** (§5.14) | ingest | PM2 no boot; alerta quando a coleta parar, com a VPS no ar ou não | reinício de teste sem perda; aviso recebido com o processo parado e com a VPS fora do ar | — |

Fora deste plano, para depois: estudo do que a FutOdds oferece para jogador (D3) e fonte de xG para as 31
ligas sem cobertura (D2).

As etapas 1, 2, 4, 7, 10 e 11 não dependem umas das outras.

## 4. Prompts para abrir cada chat

Cada prompt diz em qual pasta o chat deve ser aberto: `c:\Users\MASTER\OneDrive\Projetos\Gits\bdb_site` ou `c:\Users\MASTER\OneDrive\Projetos\Gits\bdb_ingest`. Ao fim de cada
etapa, depois de aprovada, o chat entrega o prompt da etapa seguinte, já com a pasta indicada.

- **Etapa 1 — abrir na pasta `bdb_site`:** "Leia docs/Ligas_Dados_Plano.md. Execute a etapa 1: em `/api/ligas/[slug]/previsao`, time sem 4 jogos com xG por mando deve projetar só com gols, com aviso, e o `catch` deve informar o motivo real. Reproduza com Ipswich x Brentford na Premier League, escreva os testes e me mostre o antes e depois."
- **Etapa 2 — abrir na pasta `bdb_ingest`:** "Leia ../bdb_site/docs/Ligas_Dados_Plano.md (§1.5 e decisão D1) e docs/FUTODDS.md §7 e §10.4. Execute a etapa 2: preencher `homeXgFutodds/awayXgFutodds` e as de 1º tempo nos jogos já existentes desde 23/24 e 2023, a partir do cache, só nessas colunas, em simulação antes de gravar, e gerar o relatório de comparação com `homeXg` por liga."
- **Etapa 3 — abrir na pasta `bdb_site`:** "Leia docs/Ligas_Dados_Plano.md e o relatório da etapa 2. Execute a etapa 3: leitura unificada do xG por uma função única, conforme a decisão D1, e o aviso de data na aba Jogadores."
- **Etapa 4 — abrir na pasta `bdb_ingest`:** "Execute a etapa 4 de ../bdb_site/docs/Ligas_Dados_Plano.md: completar 1º tempo, `MatchStats`, faltas e rodada onde estão nulos e resolver os 16 jogos parados, sem sobrescrever a TheStatsAPI."
- **Etapa 5 — abrir na pasta `bdb_site`; a segunda parte, na `bdb_ingest`:** "Execute a etapa 5 de docs/Ligas_Dados_Plano.md: aplicar a regra de xG da etapa 3 em `scripts/backfill-team-stats.ts` e no porte `bdb_ingest/src/lib/site-stats.ts`, e recalcular com backup."
- **Etapa 6 — abrir na pasta `bdb_ingest`; a segunda parte, na `bdb_site`:** "Execute a etapa 6 de docs/Ligas_Dados_Plano.md: fechamento de temporada. Comece propondo o critério de encerramento e a coluna na `Season`; depois o selo 'Temporada encerrada' no site."
- **Etapa 7 — pasta `bdb_site`; etapa 8 — `bdb_site`, depois `bdb_ingest`; etapa 9 — `bdb_ingest`, depois `bdb_site`; etapa 10 — `bdb_ingest`, depois `bdb_site`; etapa 11 — `bdb_ingest`:** "Execute a etapa N de docs/Ligas_Dados_Plano.md" (no bdb_ingest o caminho é ../bdb_site/docs/Ligas_Dados_Plano.md).

## 5. O que foi feito

### 5.1 Etapa 1 (26/12/2026, `b23c78f`)

Time ou liga sem xG suficiente projeta só com gols, com aviso; o erro informa o motivo real.

### 5.2 Etapa 2 (26/12/2026, `0f57774` no bdb_ingest)

40.978 jogos receberam o xG da FutOdds. Com xG de alguma fonte: 65% → 79% dos 83.140 encerrados desde 23/24.
Comparação das fontes por liga: `bdb_ingest/docs/FUTODDS_XG.md`.

### 5.3 Etapa 3 (26/12/2026)

**Regra, em `lib/analytics/xg-jogo.ts`** (`xgDoJogo`; `normalizarXg` aplica na carga):

- TheStatsAPI se mediu; senão FutOdds. A fonte escolhida vale para os dois lados e para os tempos.
- 0 e 0 da TheStatsAPI é "não medido". Zero de um lado só é valor. Um lado nulo não serve.
- 0-0 nos dois tempos com total positivo (2.783 jogos da TheStatsAPI): os tempos é que não foram medidos.
- Prorrogação (`Match.ethg` não nulo): o jogo inteiro soma os 120 min. TheStatsAPI: 1º + 2º tempo quando foram medidos;
  senão, o jogo inteiro mesmo assim. FutOdds: o jogo inteiro não é usado, só o 1º tempo.
- 2º tempo da FutOdds = jogo inteiro − 1º tempo (a fonte não tem a coluna).
- `fonte: 'THESTATSAPI' | 'FUTODDS'` lê uma fonte isolada.

As 4 colunas da FutOdds e `ethg/etag` entraram no `schema.prisma` sem migração: quem cria a coluna é o bdb_ingest.

| Temporadas correntes (88 ligas) | Antes | Depois |
| --- | ---: | ---: |
| Jogos com xG na tela (de 16.480) | 6.962 | 12.066 |
| Times que projetam com xG (de 1.498) | 556 | 1.095 |
| Dos 577 times do §1.3 | 0 | 466 |
| Premier League 26/27 (de 161) | 56 | 156 (97%) |

Os 111 que faltam estão em 11 ligas, quase todos onde a FutOdds não publica xG (National League 24, 3. Liga 20,
Tchéquia e Ucrânia 16 cada, Chipre 14). Na K League 1, 6 times deixaram de projetar com xG: só atingiam o mínimo
porque o 0 e 0 contava.

**Médias que mudaram por causa do 0 e 0** (mandante × visitante, temporada corrente; o "depois" inclui a FutOdds):

| Liga | Jogos 0 e 0 | Antes | Depois |
| --- | ---: | --- | --- |
| Liga Profesional (Argentina) | 240 | 0,59 × 0,45 | 1,24 × 0,96 |
| K League 1 | 38 | 0,79 × 0,69 | 1,37 × 1,19 |
| Irlanda 1ª Divisão | 43 | 0,91 × 0,64 | 1,57 × 1,10 |
| División Profesional (Bolívia) | 21 | 1,13 × 0,80 | 1,59 × 1,11 |
| Premier League do Canadá | 16 | 1,33 × 0,96 | 1,63 × 1,34 |
| Superliga (China) | 26 | 1,38 × 0,96 | 1,68 × 1,22 |
| USL Championship | 51 | 1,16 × 0,80 | 1,43 × 1,04 |
| LigaPro (Equador) | 20 | 1,11 × 0,80 | 1,30 × 0,94 |

Allsvenskan (19), Primera División Apertura (6), Primera A (3), Brasileirão B (1) e Superettan (1) mudaram menos de 0,07.

O Backtest e o Laboratório só passaram a seguir esta regra na etapa 5 (§5.5).

**Decidido pelo usuário em 26/12/2026, depois do relatório:**

- Prorrogação na TheStatsAPI: 104 jogos têm xG medido e, nos 48 em que os dois tempos também foram, o jogo inteiro
  passa da soma deles em 31. Nesses 48 vale a soma dos tempos; nos outros 56 fica o xG do jogo inteiro.
- xG por tempo: em 10.507 jogos a TheStatsAPI tem só o jogo inteiro e a FutOdds tem o 1º tempo. Vale a regra de uma
  fonte por partida: o xG de 1º e 2º tempo fica vazio neles.

### 5.4 Etapa 4 (26/12/2026, bdb_ingest)

Detalhe em `bdb_ingest/docs/FUTODDS.md` §10.11; tabela por liga em `bdb_ingest/docs/FUTODDS_COMPLETAR.md`.

| Campo (jogos encerrados) | Nulos nas correntes | Nulos desde 23/24 e 2023 |
| --- | ---: | ---: |
| Placar do 1º tempo | 5.156 → 10 | 16.511 → 34 |
| `MatchStats` ausente | 1.634 → 111 | 3.081 → 526 |
| Faltas, em jogo com `MatchStats` | 1.815 → 2.546 | 12.749 → 14.357 |

- **Faltas sobem** porque as linhas novas entram sem faltas onde a FutOdds não as publica e porque 250 jogos com 0-0 falso voltaram a
  nulo. O site precisa mostrar o n.
- **Correção ao plano:** dos jogos sem `MatchStats`, 2.583 estavam fora do cache porque nunca tinham sido pedidos à API, não por falta
  de dado. Foram baixados, e 2.553 linhas entraram.
- **Rodada:** nenhuma das 768 foi gravada. A fonte não tem, as "conhecidas" dessas ligas são falsas (MLS 2024 com rodada 0) e a
  estimativa partindo do zero acerta 43,5%. A tela tem de funcionar sem rodada (etapa 9).
- **Prorrogação:** 438 valores de 120 min anulados em 28 jogos (o plano falava em 14).
- **Jogos parados:** 14 adiados sem data nova passaram a `POSTPONED`; 2 repetidos removidos com backup.
- **Rotina corrigida na VPS** em 26/12/2026 (`66b58a9`): não grava mais 120 min nem 0-0 falso.

**Para a etapa 5:**

- 276 temporadas a recalcular, com o motivo: `bdb_ingest/docs/FUTODDS-temporadas-recalcular.csv`.
- As derivadas usam chutes totais, e a FutOdds conta menos que a TheStatsAPI em ligas menores (Uruguai 2026: 16,9 × 24,2 por jogo;
  K League 1 2026: 16,1 × 23,4). Chutes no alvo, escanteios e cartões são próximos. Decidido na §5.5: fica como está.

### 5.5 Etapa 5 (26/12/2026)

**Correção ao plano:** só o Backtest lê `league_snapshots` e `match_team_stats`. O Laboratório lê `MatchStats` direto, no job
`laboratorio-build` do bdb_ingest, que roda todo dia às 09:30. A regra de xG foi aplicada nos dois caminhos.

| 276 temporadas | Antes | Depois |
| --- | ---: | ---: |
| `league_snapshots` | 54.238 | 65.673 |
| — com xG da liga | 37.040 | 59.239 |
| `match_team_stats` | 510.230 | 618.680 |
| — com xG do time | 387.375 | 562.193 |

As linhas a mais são quase todas de 45 temporadas da lista que nunca tinham tido derivadas. Outras 12 temporadas com 20 jogos ou
mais, fora da lista, continuam sem.

Médias de xG da liga no último jogo (mandante × visitante, temporada corrente):

| Liga | Antes | Depois |
| --- | --- | --- |
| Premier League | 1,56 × 1,43 | 1,68 × 1,34 |
| Liga Profesional (Argentina) | 0,59 × 0,45 | 1,25 × 0,97 |
| K League 1 | 0,79 × 0,69 | 1,37 × 1,19 |
| Irlanda 1ª Divisão | 0,91 × 0,64 | 1,57 × 1,10 |

- **Backtest depois de 15/10:** nas 54 ligas correntes em que a FutOdds publica xG, 37.113 de 37.115 linhas de time têm xG.
- **Código:** `lib/ferramentas/backtest/backfill-logic.ts` ganhou `derivadasDaTemporada` (o cálculo saiu do script e agora tem teste) e só
  aceita partida que passou por `normalizarXg`. Mudou lá, muda em `bdb_ingest/src/lib/site-stats.ts` e `src/lib/xg-jogo.ts`.
- **Conferência:** os dois códigos deram o mesmo resultado em 799.997 linhas simuladas e em 200 jogos já gravados na produção, com 0 e 0,
  só FutOdds e prorrogação (fora o rho, que na rotina é o da temporada até a data). Nenhuma linha duplicada; nenhuma temporada fora da
  lista mudou.
- **Voltar atrás:** backup e comando em `bdb_ingest/docs/FUTODDS.md` §10.12.

**Chutes totais — decidido pelo usuário em 26/12/2026: ficam como estão.** Partidas das duas fontes entram na mesma média.

- Nenhuma tela nem cálculo do site lê `match_team_stats.avgShots`; o Backtest usa só gols e xG.
- Quem sente é o Laboratório: chutes a favor e contra, % de chutes no alvo e conversão.
- Nas médias da temporada, 22% das linhas misturam as fontes. Em relação à média só da TheStatsAPI, o desvio mediano é de −1,5% e
  passa de −13% em um décimo delas.
- Em 20 das 70 ligas correntes com as duas fontes, a FutOdds conta pelo menos 15% menos por jogo (Ucrânia, África do Sul, China,
  Uruguai e Rússia têm as maiores diferenças).
- Corrigir por fator de liga foi descartado: o fator varia entre temporadas (0,06 na mediana, 0,14 ou mais em um décimo das ligas).
- Um aviso no Laboratório não está em nenhuma etapa.

### 5.6 Etapa 6 (26/12/2026)

**Correção ao plano:** o Flashscore publica a temporada inteira, e ela já está em `bdbs_fixture`; os 14 dias são o corte da rotina de
agenda. Isso separa recesso (24 a 200 jogos futuros no calendário) de encerramento (nenhum). A etapa 8 pode usar o mesmo calendário.

- **Marca:** `Season.endDate`, com a data do último jogo encerrado no banco; sem mudança de schema. Critério, medidas e comandos em
  `bdb_ingest/docs/FUTODDS.md` §10.13. `isCurrent` não muda.
- **Desfaz sozinha** quando aparece jogo da mesma temporada na agenda, no calendário ou já encerrado.

| Temporadas correntes em 26/12/2026 (89) | Antes | Depois |
| --- | ---: | ---: |
| Marcadas como encerradas | 0 | 30 (29 ligas e a Copa do Mundo) |
| Terminadas, esperando o prazo | — | 2 (Eliteserien e Bolívia) |
| Em recesso | — | 23 |
| Em andamento | — | 33 |
| Não iniciada (Liga MX Clausura 2027) | — | 1 |

**No site:**

- `lib/ligas/estado-temporada.ts` é o único lugar que decide o estado; `lib/ligas/proximos-jogos.ts` busca o próximo jogo aberto.
  Usados no cartão e na página da liga (`SeloTemporada`). `finishedSlugs` saiu do código.
- Jogo aberto na agenda vale mais que a marca: o site volta a "Em andamento" sem esperar a rotina.
- Encerrada: "Próximas Partidas" dá lugar ao aviso (`AvisoSemAgenda`), com a data do último jogo. Recesso: "Não há jogo agendado por
  ora". Estatísticas, projeções e escolha de confronto continuam iguais.
- "Finalizada" no mapa de valor, no Backtest e no bolão fala de partida, não de temporada: nada a mudar.

**Publicação:** rotina na VPS desde 26/12/2026 (`7e9f619`). Site em produção desde 26/12/2026: a `main` recebeu o branch (`d8f18bd`), com as etapas 1, 3, 5 e 6.

**Fica para depois:**

- Eliteserien e Bolívia aparecem "Em recesso" até a rotina marcá-las.
- Ykkösliiga: faltam no banco os 2 jogos da repescagem (22 e 25/10/2026); a data mostrada é 17/10.
- As temporadas antigas (não correntes) não foram marcadas; nenhuma tela lê.
- Liga em andamento cujos jogos não têm rodada segue com a lista vazia (etapa 9).

### 5.7 Etapa 7 (26/12/2026, bdb_site; publicada em 27/12/2026, 20:06 UTC)

| | Antes | Depois |
| --- | --- | --- |
| Trocar de confronto | previsão, estatísticas e jogadores do anterior ficavam até o novo cálculo; o botão travava em "Calculando" | tudo é limpo na hora, o botão volta a valer |
| Resposta atrasada | sobrescrevia a do confronto novo | cancelada e, se chegar, ignorada |
| Falha de estatísticas | "Carregando estatísticas..." para sempre | erro na aba, com "Tentar de novo" |
| Falha de jogadores | "não disponíveis para este confronto" | erro na aba, com "Tentar de novo" |
| Falha da previsão (5xx ou 404) | "Nenhum histórico disponível", sem nenhuma aba | erro na aba Principal; as outras abas seguem |
| Ipswich x Brentford no gráfico | 8 pontos de cada, sem explicação, eixo 1 a 8 | 8 em Casa/Fora, com rótulo, e 17 em "Todos os jogos", com a rodada no eixo |
| "null" na sugestão do motor | 72 das 88 ligas | nenhuma |

- **Uma busca viva por vez:** `lib/hooks/useBuscaCancelavel.ts` e `lib/ligas/busca-confronto.ts`. Vale também dentro do mesmo confronto
  (trocar o mando ou o modelo duas vezes seguidas). As odds de mercado tinham o mesmo defeito e entravam no valor esperado do confronto
  novo: corrigido em `PainelOddsMercado`.
- **Mando do gráfico:** é o mesmo das abas de estatística ("Contexto: Casa/Fora" e "Geral"). Trocar num lugar troca no outro, porque só o
  servidor sabe aplicar o corte por faixa de odds nos dois casos.
- **Eixo** (`lib/ligas/evolucao.ts`): o ponto n é o n-ésimo jogo de cada time. Se os dois estão em rodadas diferentes, cada um tem o seu
  rótulo, na cor dele; se coincidem em todos os pontos, há um só. Basta um jogo sem rodada, ou com a rodada 0 da MLS, para o eixo inteiro
  usar a data. Isso atinge, além de MLS, Veikkausliiga e USL League One, alguns times da USL Championship, do Canadá, da Noruega 1ª Divisão
  e da Bolívia.
- **"null":** o xG não tem veredito de dispersão, por ser contínuo, e `gerarSugestaoFinal` o comparava com o dos gols e escrevia o valor. A
  observação saiu.

**Fica para depois:**

- Cartões no gráfico: 215 de 16.490 jogos têm `MatchStats` sem cartão, e o gráfico mostra 0.
- Histórico de odds: trocar de casa rápido demais ainda pode mostrar a curva da casa anterior, do mesmo confronto.
- A rota de previsão ainda responde "Nenhum histórico disponível" em qualquer erro interno; a tela deixou de usar esse texto.

**Pendências das etapas 5 e 6, conferidas em 26/12/2026, 22:20 UTC:**

- Etapa 5: o job de 27/12, 09:30, ainda não tinha rodado. O de 26/12 terminou sem erro.
- Etapa 6: o calendário do Flashscore continua parado em 25/12, 12:01 UTC, e por isso Eliteserien e Bolívia seguem sem `endDate`. As 30
  marcas continuam, e nenhuma dessas temporadas tem jogo novo.

### 5.8 Etapa 8, parte A (26/12/2026, bdb_site; publicada em 27/12/2026, 20:06 UTC)

**Causa:** a página e a rota `times` montavam a lista só com jogos encerrados, e a previsão lia só a própria temporada.

| Liga MX – Clausura 2027 | Antes | Depois |
| --- | --- | --- |
| Times na lista | 0 | 12, os da agenda (os outros 6 dependem da parte B) |
| Estado e próximas partidas | "Início em 08/01", 6 jogos | iguais |
| Atlante x Querétaro | sem projeção ("só 0 jogos finalizados") | projeta com os 167 jogos do Apertura 2026: λ 1,19 × 1,38 (Poisson, média simples) |
| Estatísticas (casa/fora), gráfico, jogadores | 0/0, vazio, 0 | 8/8, 167 jogos na página, 16 do mandante |

- **Times:** `lib/ligas/times-temporada.ts`, usada pela página, por `times` e por `info`. Vale jogo disputado, na agenda ou adiado; cancelado
  não. `info` contava `TeamSeason`: 0 times em 88 ligas e 27 no Brasileirão, que tem 20.
- **De quais temporadas saem os números:** `lib/ligas/escopo-temporada.ts`, usada por previsão, estatísticas, jogadores, mapa de valor e
  página. Só a corrente; na Liga MX, também o torneio anterior, achado pela data dos jogos. Mais de 120 dias entre os dois: falta um torneio no
  banco, e não há base.
- **Temporada nova sem amostra:** abre com times, agenda e estado. O aviso diz que a projeção começa com 20 jogos e que os da temporada
  anterior não entram.
- **Liga MX, tela:** aviso fixo com o torneio de origem, a quantidade de jogos e a data do último. O cabeçalho, o estado e a lista de times são só do
  torneio novo. O gráfico usa a data no eixo, porque as rodadas dos dois torneios se repetem; o filtro de rodadas vale para os dois.

**Quando a base sai — regra adotada:** soma-se ao torneio novo, do primeiro jogo até ele ser encerrado (`Season.endDate`). Medido nos 6 torneios
com anterior no banco, com λ por média simples e o decay do modo AUTO; erro é a log-loss do 1x2 (menor é melhor):

| Jogos do torneio novo | Só a base | Base + novo | Só o novo |
| --- | ---: | ---: | ---: |
| Até todos os times terem 4 jogos por mando (490 jogos) | 1,029 | **1,019** | não projeta |
| Depois disso (507 jogos) | 1,040 | **1,037** | 1,058 |

**Alternativa descartada:** largar a base quando todos os times têm 4 jogos por mando, o que acontece depois de 74 a 92 dos 170 jogos. Seria mais
fiel à D6, mas erra mais: 0,022 ± 0,008 no 1x2. Para trocar, a condição fica em `buscarBase`.

**Mistura de temporadas, conferida conta a conta:**

| Lugar | Situação |
| --- | --- |
| Confronto da previsão | **misturava**: pegava o jogo aberto entre os dois times em qualquer competição. O Apertura 2026 usava o jogo do Clausura de 08/01. Corrigido |
| `partidas/proximas` | lia todas as temporadas correntes, as outras rotas só uma. Agora todas usam `lib/ligas/temporada-corrente.ts`: com duas, a criada por último. Hoje nenhuma liga tem duas |
| `getSeasonDateFilter` | "26/27" virava o ano 1926 e não filtrava nada; agora é 01/01/2026. Nenhum jogo do banco cai fora do corte |
| Backtest | já separa por temporada (`derivadasDaTemporada`) |
| Jogos do Dia | só lista jogos, sem médias |
| Laboratório | as janelas de 5, 10 e 20 jogos atravessam temporadas por definição do catálogo (`bdb_ingest/src/lib/laboratorio/janelas.ts`); a janela "temporada" não. Não alterado |

**Conferência:** `tests/ligas/temporada-nova.test.ts` roda as rotas e a página contra o MySQL local. Com 0, 3 e 14 rodadas do Brasileirão 2027
simulado, tudo sai igual com ou sem a temporada 2026 no banco; quebrando o corte de propósito em quatro pontos, ele acusa. Na produção, só
leitura: Premier League, Championship e Brasileirão com página e rotas iguais antes e depois, fora o total de times da `info`.

**Fica para depois:**

- Os 6 times do Clausura que não estão na agenda (Chivas, Monterrey, Pachuca, Puebla, Tijuana e Toluca): resolvido na parte B (§5.9).
- Jogador do Clausura: a estatística por partida parou em 11/10/2026 (D3); a aba avisa a data.
- As 6 partidas do Clausura aparecem às 12:00, que é "hora não informada": etapa 9.

**Pendências das etapas 5 e 6, conferidas em 26/12/2026, 22:50 UTC:** o job do Laboratório de 27/12, 09:30, ainda não tinha rodado. O calendário
do Flashscore continua parado em 25/12, 12:01 UTC; Eliteserien e Bolívia seguem sem `endDate`. As 30 marcas continuam, sem jogo novo.

### 5.9 Etapa 8, parte B (26/12/2026, bdb_ingest; na VPS desde 27/12/2026, 19:37 UTC)

Detalhe em `bdb_ingest/docs/FUTODDS.md` §10.14. O site não muda: a lista de times continua saindo dos jogos.

| | Antes | Depois |
| --- | --- | --- |
| Clausura 2027 em 26/12 (simulação) | 6 jogos, 12 times | 9 jogos, 18 times |
| MLS 2027 no dia 07/02 (simulação) | 9 jogos, 18 times | 28 jogos, 30 times |
| Anterior ainda com jogo quando a nova nasce | duas correntes, sem volta | a anterior segue; a nova assume quando ela acaba |

- **Lista de times:** a temporada que ainda não começou lê o calendário até a estreia do último time, no máximo 30 dias. `TeamSeason` foi
  descartada: os 6 times faltavam por um dia de horizonte, e a tabela pediria gravação, limpeza e leitura próprias.
- **Virada:** não há janela sem temporada corrente. A janela com duas existia no código, mas não ocorreu em nenhuma das 235 viradas do histórico.
- **O Clausura se completaria sozinho** na rodada das 13:20 (Brasília) de 27/12, quando 10/01 entra nos 14 dias. O ganho é para as próximas ligas.
- **Fica para a etapa 9:** 14 times promovidos sem vínculo deixam a lista incompleta em 8 ligas de 2027. Dois já estão no cadastro. A primeira liga é a
  Colômbia, que nasce em 09/01.

### 5.10 Etapa 9, parte A (26/12/2026, bdb_ingest; na produção e na VPS desde 27/12/2026)

Detalhe em `bdb_ingest/docs/FUTODDS.md` §10.15.

| | Antes | Depois |
| --- | --- | --- |
| Jogos futuros às 12:00 de Brasília (361) | sem distinção no banco | 345 com `matches.kickoffTbd`; os 16 com hora da FutOdds, sem a marca |
| Quando a hora chega | a nota de auditoria continuava | a agenda tira a marca, inclusive se a hora for mesmo 12:00 |
| Times promovidos de 2027 sem vínculo | 14, em 8 ligas | nenhum: 10 voltam da poda, 3 só vinculam, 1 é novo |

- **Causa do 12:00:** o Flashscore só mostra a hora a menos de 7 dias do jogo, e o scraper preenche o resto com 12:00 de Brasília.
- **Contrato para o site (parte B):** `kickoffTbd` verdadeiro quer dizer que só o dia vale, e é o dia de Brasília. A coluna precisa existir na produção
  antes de entrar no `schema.prisma` do site.
- **Limerick** (Irlanda, 1ª Divisão) é o Treaty United, que muda de nome em 2027. O nome exibido continua "Treaty United" até a etapa 10.
- **Feito em 27/12/2026:** a coluna e os 14 times. A Colômbia nasce em 09/01/2027 e estreia em 23/01. O deploy na VPS (19:37 UTC, `feb7d0b`)
  gravou 373 marcas de "horário a confirmar". O site publicado às 20:06 UTC as mostra.

**Pendências, conferidas em 26/12/2026, 23:28 UTC:** o Clausura segue com 6 jogos, porque a rodada das 13:20 e o job do Laboratório são de 27/12. O calendário
do Flashscore continua parado em 25/12, 12:01 UTC; Eliteserien e Bolívia seguem sem `endDate`.

### 5.11 Etapa 9, parte B (26/12/2026, bdb_site; publicada em 27/12/2026, 20:06 UTC)

**Ordem obrigatória:** a coluna `matches.kickoffTbd` precisa existir na produção antes de publicar este branch (**criada em 27/12/2026**). O Prisma pede a coluna em toda leitura de
partida, e sem ela as telas de liga dão erro. Isso vale também para as etapas 7 e 8, publicadas junto, no mesmo branch.

| Ponto | Antes | Depois |
| --- | --- | --- |
| Próximas Partidas (seletor de confronto) | "29/01, 12:00", no fuso do aparelho | "29/01, horário a confirmar", sempre em Brasília |
| Painel de odds | "29/01, 12:00", no fuso do aparelho | igual ao seletor |
| Jogos do Dia | "12:00", e o jogo sumia ao meio-dia | "Horário a confirmar", o dia inteiro, depois dos jogos com hora |
| Cartão e página da liga | "Em recesso" a partir das 15:00, se fosse o único jogo aberto | segue em andamento até o fim do dia |
| Bolão | "12:00" e palpite até as 11:00 | "horário a confirmar" e palpite até a 0h do dia do jogo, na tela e na rota |
| Próximas Partidas em liga sem rodada | lista vazia | agrupada por data, em dias inteiros, até somar 20 jogos |
| Catálogo | 88 cartões seguidos, sem busca | busca por liga e país e cinco regiões com atalhos |

- **Regra da hora** em `lib/utils/horario-jogo.ts`: `dataHoraDoJogo` escreve e `aindaPorJogar` filtra. Jogo real às 12:00 de Brasília (sem a marca) mostra a
  hora e sai da lista quando começa. Quando a rotina tira a marca, a hora aparece sem mudar nada no site.
- **Bolão** (`lib/bolao/fechamento.ts`): sem hora, o jogo pode começar a qualquer momento do dia, por isso o palpite fecha antes. Hoje nenhum bolão tem jogo futuro.
- **Próximas Partidas** (`lib/ligas/proximas-partidas.ts`): se a liga tem algum jogo futuro com rodada, vale a regra de antes, e o jogo sem rodada continua fora.
  Em 26/12 as 34 ligas com agenda têm rodada em todos os jogos; o caso sem rodada foi provado só com dados de teste.
- **Agrupamento por região** (`lib/ligas/catalogo.ts`): América do Sul, Europa, América do Norte e Central, Ásia e Oceania, África. Por país seriam 56 grupos,
  32 deles com uma liga só; por estado da temporada, a liga mudaria de lugar na virada. A ordem anterior vale dentro de cada região, com as encerradas no fim.
  País novo cai em "Outras ligas" até o código entrar na lista.
- **Selo do cartão:** "Temporada encerrada" saía cortado em telas de 1366 px; agora quebra a linha.
- **Sem mudança:** backtest e gráfico de evolução só mostram jogo encerrado, e o fechamento tira a marca. A projeção usa a data só para o peso dos jogos.

**Conferência:** 617 testes, tipos e build. Telas abertas no navegador em 1366 px e 360 px, com o aparelho no fuso de Tóquio e as 88 ligas reais num banco local.

### 5.12 Etapa 10, parte A (26/12/2026, bdb_ingest; escudos e nomes na produção desde 27/12/2026)

Detalhe em `bdb_ingest/docs/FUTODDS.md` §10.16.

| | Antes | Depois de gravar |
| --- | --- | --- |
| Times correntes com escudo (1.492) | 0 | 1.472 (98,7%): 1.420 só com a FutOdds, o resto com o 365Scores |
| Ligas com todos os escudos (89) | 0 | 76 |
| Time novo | nunca ganhava escudo | ganha pela agenda, quando entra nos jogos da FutOdds |
| Nomes correntes sem revisão | 4 | 0, e "Treaty United" passa a "Limerick" |

- **Contrato para o site (parte B):** `teams.logoUrl` é um endereço de `res.cloudinary.com` ou nulo. Nunca é o escudo genérico. A imagem tem 50 px
  (até 200 px se vier do 365Scores): exibir até 48 px. Sempre haverá time sem escudo, então a reserva é obrigatória.
- **Os 266 nomes** eram 62: os outros 204 são lápides de merge, sem jogo. Os 58 que não são correntes estão numa planilha para decisão.
- **Logo de competição:** a FutOdds não tem; o 365Scores tem 86 de 89, com cerca de 10 invisíveis em fundo claro. Sem coluna nova.
- **Selo FREE/VIP:** no banco, as 2 competições VIP são a Superliga da Dinamarca e a Ekstraklasa. Fica para a parte B.
- **Decidido em 27/12/2026:** cópia no Cloudinary, 365Scores como complemento, "Limerick" e nenhuma coluna de logo de competição.
- **Feito em 27/12/2026:** 1.788 times com escudo (1.472 dos 1.492 correntes, 76 de 89 ligas completas), todos os endereços conferidos.
- **Nomes, gravados em 27/12/2026:** 74 times revisados, 16 com nome novo (Treaty United → Limerick entre eles). Não resta time ativo sem revisão.
- **Time novo:** a VPS tem as credenciais do Cloudinary desde 27/12/2026, e ele ganha escudo pela agenda.

### 5.13 Etapa 10, parte B (27/12/2026, bdb_site; publicada em 27/12/2026, 20:06 UTC)

| | Antes | Depois |
| --- | --- | --- |
| Seletor de times e resumo do confronto | só o nome | escudo e nome; no celular, o botão do seletor mostra só o nome, para não cortá-lo |
| Jogos do Dia, Próximas Partidas e bolão | cada tela com o seu código de imagem; endereço quebrado deixava um buraco em Jogos do Dia e Próximas Partidas | o mesmo componente em todas; sem imagem ou com endereço quebrado, as iniciais do time |
| Jogadores | sem escudo | escudo no cabeçalho de cada time |
| Bolão a 360 px | nome comprido empurrava o time para fora do cartão | escudo acima do nome, nada fora do cartão |
| Cartão da liga | troféu | troféu: sem coluna de logo de competição (decisão de 27/12/2026; logo em arquivo desde a §5.16) |
| Selo FREE/VIP | lido do código, com o banco dizendo outra coisa (87 FREE e 2 VIP) | lido do código, numa função só (`seloDaLiga`), com teste |

- **Componente:** `components/times/Escudo.tsx`. Fundo branco, para os escudos escuros aparecerem no tema escuro. Time sem imagem
  nas duas fontes aparece com as iniciais.
- **Selo: fonte é o código** (`FREE_LEAGUE_SLUGS`, em `lib/auth/free-leagues.ts`), a mesma lista que decide o acesso. São 3 ligas FREE: Brasileirão A,
  Brasileirão B e División Profesional. `Competition.tier` não vale: usá-la abriria 87 ligas quando a liberação temporária acabar. Nenhum acesso mudou.
- **Cobertura, gravada em 27/12/2026:** 76 de 89 ligas completas. Faltam 20 times em 13 ligas: NPL New South Wales 5, NPL Victoria 3, Super League
  da Malásia 2 e 1 em cada uma destas: Bolívia, China, Bélgica (1ª e 2ª), Irlanda (2ª), Peru, Chipre, Emirados, Vietnã e Brasileirão B (Athletic).
- **Conferência:** 627 testes, tipos e build; telas abertas em 1366 e 360 px, num banco local com cópia de jogos reais e as imagens das fontes.
- **Achado, corrigido em 28/12/2026 (§5.15):** `partidas/proximas`, `odds-mercado` e `odds-mercado/historico` não conferiam o acesso à liga.
- **Publicação:** em 27/12/2026, 20:06 UTC, a `main` recebeu o branch (`87ef417`), com as etapas 7 a 10. Versão anterior, para voltar pela Vercel: `d8f18bd`.
  Páginas públicas e bloqueio de login conferidos no ar; as telas com login, pendentes de conferência.

### 5.14 Etapa 11 (27 e 28/12/2026, bdb_ingest; na VPS desde 28/12/2026)

Detalhe em `bdb_ingest/docs/FUTODDS.md` §10.17. O site não muda.

| | Antes | Agora |
| --- | --- | --- |
| Reinício da VPS | a coleta não volta | volta sozinha, e insiste se a rede ou o banco demorarem |
| Job cortado pelo reinício | podia travar as rodadas seguintes por até 2 h | é fechado na subida |
| Coleta parada | nenhum aviso (17/10 a 25/12/2026) | aviso no Telegram em ~15 min se o processo ou a VPS parar, e em até 80 min se ele estiver no ar sem concluir jobs |
| Volta | nenhum aviso | um aviso, com a duração da parada |

- **Alerta:** um serviço externo que recebe um sinal a cada 5 min (autorizado em 27/12/2026).
- **Conferência:** 464 testes, tipos e build.
- **Teste do alerta (28/12/2026):** com a coleta parada de propósito, o aviso chegou ~15 min depois do último sinal; na volta, chegou o segundo aviso, com a duração.
- **Reinício de teste (28/12/2026):** a coleta voltou sozinha em 1 min, com os 9 horários, nenhum job preso e a rodada seguinte concluída. Nenhuma rodada perdida.
- **Não ensaiado:** o aviso com a VPS desligada por mais de 15 min. Para o monitor é o mesmo caso da coleta parada: falta de sinal.
- **Fora, por decisão do usuário:** restringir as permissões do arquivo de configuração.

### 5.15 Acesso às rotas de liga (28/12/2026, bdb_site; publicado)

`partidas/proximas`, `odds-mercado` e `odds-mercado/historico` passam a usar a mesma regra das outras sete rotas de `/api/ligas/[slug]`.

| Com a liberação temporária desligada | Antes | Depois |
| --- | --- | --- |
| Liga FREE, usuário sem plano | dados | dados |
| Liga VIP, com acesso (VIP Básico, VIP Pro ou vitalício) | dados | dados |
| Liga VIP, sem acesso | **dados** | 403, "Acesso VIP necessário." |

- **Hoje nada muda para o usuário:** `TEMPORARY_ALL_LEAGUES_FREE` continua ligado, e com ele toda liga abre para quem tem login.
- **Sem login:** o middleware já barrava as três; agora a própria rota também responde 401.
- **Outras rotas:** nenhuma outra tem a falha. As sete restantes de liga, a página da liga e Jogos do Dia já conferem; backtest e Laboratório exigem o
  VIP Pro ou o acesso vitalício. `backtest/options` só pede login, mas devolve apenas nomes de liga, temporadas e datas.
- **Mensagem:** a lista de Próximas Partidas mostraria o código "FORBIDDEN"; agora mostra o texto da rota.
- **Testes:** `tests/ligas/acesso-rotas.test.ts`, 59 casos, com a liberação ligada e desligada. Uma rota nova na pasta entra na conferência sozinha.
- **Conferência:** 685 de 686 testes, tipos e build. O que falha é `temporada-nova.test.ts` ("com 14 rodadas disputadas"), e falha igual sem esta mudança: jogos com a
  mesma data e hora saem do banco em ordem variável, porque a página da liga ordena só por data. Não corrigido.
- **Achado, não corrigido:** em erro interno, `odds-mercado` devolve ao navegador o detalhe técnico do erro (`stack`).
- **Publicação:** commit `2a6d0f8` na `main`, no ar em 28/12/2026 às 23:30 UTC.
- **Conferido no ar pelo usuário em 28/12/2026:** lista de ligas, Premier League (com Próximas Partidas e Odds / Profit), Liga MX, UAE Pro League,
  Brasileirão A e celular. **Pendente:** Jogos do Dia, em 29/12.

### 5.16 Logos das ligas (28/12/2026, bdb_site; publicado)

Pedido do usuário em 28/12/2026. Muda a decisão de 27/12 de não ter logo de liga, mas continua sem coluna no banco.

| | Antes | Depois |
| --- | --- | --- |
| Cartão da liga, no catálogo | troféu em todas | logo nas 89 |
| Cabeçalho da página da liga | nada | logo |
| Jogos do Dia | troféu | logo pequeno, ao lado do nome da liga |

- **Onde ficam:** arquivos do site, em `public/images/ligas/<slug>.png` (89 arquivos, 400 KB, 112 px). A lista está em `lib/ligas/logos.ts` e a exibição em
  `components/ligas/LogoLiga.tsx`. Liga nova sem arquivo mostra o troféu. O teste falha se a lista e a pasta divergirem.
- **Fundo:** claro, menos em 10 logos brancos, que aparecem em fundo escuro.
- **Fontes:** 365Scores em 78. API-Football em 7: as duas NPL (sem vínculo no 365Scores; é o logo da federação estadual), 1. Lig da Turquia
  (o 365Scores traz o da Süper Lig), Premier League, HNL, K League 2 e Super League da Malásia. Enviadas pelo usuário, 4: Liga Nike, UAE Pro League,
  NB I e OBOS-Ligaen, cujos logos das duas fontes eram antigos ou ilegíveis.
- **NB I:** a marca é a do patrocinador porque é esse o nome da liga nesta temporada (confirmado pelo usuário em 28/12/2026).
- **Trocar um logo** é substituir o arquivo.
- **Publicação:** commit `9685ef4` na `main`, em 28/12/2026.
- **Conferência:** as 89 imagens vistas uma a uma nos dois tamanhos; 690 de 691 testes (a falha é a da §5.15), tipos e build.
