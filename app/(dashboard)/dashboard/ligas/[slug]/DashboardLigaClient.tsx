'use client'

import React, { useState, useMemo } from 'react'
import { useLeagueFilters } from '@/lib/hooks/useLeagueFilters'
import { SeletorConfronto } from '@/components/ligas/SeletorConfronto'
import { SeloTemporada } from '@/components/ligas/SeloTemporada'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'
import Image from 'next/image'
import { SeletorModelo } from '@/components/ligas/SeletorModelo'
import { SeletorLambda } from '@/components/ligas/SeletorLambda'
import { PainelMedias } from '@/components/ligas/PainelMedias'
import { PainelMatrizPlacares } from '@/components/ligas/PainelMatrizPlacares'
import { PainelProjecaoHandicaps } from '@/components/ligas/PainelProjecaoHandicaps'
import { PainelMercados } from '@/components/ligas/PainelMercados'
import { PainelOddsMercado } from '@/components/ligas/PainelOddsMercado'
import { PainelEvolucao } from '@/components/ligas/PainelEvolucao'
import { PainelMapaValor } from '@/components/ligas/PainelMapaValor'
import { BannerModeloWarning } from '@/components/ligas/BannerModeloWarning'
import { FiltrosAvancados } from '@/components/ligas/FiltrosAvancados'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import Link from 'next/link'
import { TimeOption, ModoModelo, PrevisaoState, MapaValorResponse, DispersaoLigaResponse, AmostraConfronto } from '@/types/liga'
import { ContadorAmostra } from '@/components/ligas/ContadorAmostra'
import { AvisoPrevisaoIndisponivel } from '@/components/ligas/AvisoPrevisaoIndisponivel'
import { TabOddsProfit } from '@/components/ligas/partida/TabOddsProfit'
import { TabGolsXg } from '@/components/ligas/partida/TabGolsXg'
import { TabEscanteiosCartoes } from '@/components/ligas/partida/TabEscanteiosCartoes'
import { TabOverUnder } from '@/components/ligas/partida/TabOverUnder'
import { TabJogadores } from '@/components/ligas/partida/TabJogadores'
import type { LambdaMethod } from '@/lib/analytics/types'
import { OddsMercado } from '@/lib/validations/odds-mercado'

interface PartidaSerializada {
  id: string
  round: number | null
  utcDate: string
  homeTeamId: string
  awayTeamId: string
  fthg: number
  ftag: number
  homeTeamName: string
  awayTeamName: string
}

interface DashboardLigaClientProps {
  liga: { id: string; name: string; slug: string; country: string | null; logoUrl: string | null; temporada: string }
  estado: EstadoTemporada
  times: TimeOption[]
  mediasLiga: { muH: number; muA: number; varH: number; varA: number; totalJogos: number } | null
  maxRodada: number
  totalJogos: number
  partidasIniciais: PartidaSerializada[]
  dispersao?: DispersaoLigaResponse | null
}

export function DashboardLigaClient({
  liga,
  estado,
  times,
  mediasLiga,
  maxRodada,
  totalJogos,
  partidasIniciais,
  dispersao
}: DashboardLigaClientProps) {
  const filters = useLeagueFilters(maxRodada)
  const { filtros, modelo, setModelo, setLambdaMethod, queryParams, resetFiltros, ...setters } = filters

  const [previsao, setPrevisao] = useState<PrevisaoState | null>(null)
  const [mapaValor, setMapaValor] = useState<MapaValorResponse | null>(null)
  const [oddsMercado, setOddsMercado] = useState<OddsMercado | null>(null)
  const [estatisticas, setEstatisticas] = useState<{ homeStats: any, awayStats: any, notaXg?: string | null, amostra?: AmostraConfronto } | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [semHistorico, setSemHistorico] = useState(false)
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [activeTab, setActiveTab] = useState('resumo')
  const [mandoContext, setMandoContext] = useState<'CASA_VISITANTE' | 'GERAL'>('CASA_VISITANTE')
  const [profitOddsType, setProfitOddsType] = useState<'opening' | 'closing'>('closing')
  const [jogadores, setJogadores] = useState<any | null>(null)
  const [isCalculatingJogadores, setIsCalculatingJogadores] = useState(false)

  // `previsao` sempre traz a parte descritiva; `projecao` só existe quando o modelo rodou
  const projecao = previsao && previsao.previsaoDisponivel !== false ? previsao : null
  const motivoSemProjecao = previsao && previsao.previsaoDisponivel === false ? previsao.motivoIndisponivel : undefined

  const nomeTimeCasa = useMemo(() => times.find(t => t.id === filtros.homeTeamId)?.name ?? '', [times, filtros.homeTeamId])
  const nomeTimeVisitante = useMemo(() => times.find(t => t.id === filtros.awayTeamId)?.name ?? '', [times, filtros.awayTeamId])

  // Amostra APLICADA (a do último "Recalcular"), para o gráfico de Evolução mostrar exatamente
  // os jogos que entraram no cálculo — inclusive o corte por odds, que o cliente não tem como
  // refazer. Se ela não for deste confronto/contexto, vale o filtro local de rodadas e meses.
  const amostraEvolucao = useMemo(() => {
    const candidatas = [estatisticas?.amostra, previsao?.amostra]
    return candidatas.find(a =>
      a &&
      (a.contexto ?? 'CASA_VISITANTE') === mandoContext &&
      a.home.teamId === filtros.homeTeamId &&
      a.away.teamId === filtros.awayTeamId
    ) ?? null
  }, [estatisticas, previsao, mandoContext, filtros.homeTeamId, filtros.awayTeamId])

  const partidasParaEvolucaoHome = useMemo(() => {
    if (!filtros.homeTeamId) return []
    if (amostraEvolucao) {
      const ids = new Set(amostraEvolucao.home.matchIds)
      return partidasIniciais.filter(p => ids.has(p.id))
    }
    let matches = partidasIniciais.filter(p => p.homeTeamId === filtros.homeTeamId || p.awayTeamId === filtros.homeTeamId)
    
    // Filtro de Mando (CASA_VISITANTE = apenas jogos em casa)
    if (mandoContext === 'CASA_VISITANTE') {
      matches = matches.filter(p => p.homeTeamId === filtros.homeTeamId)
    }
    
    // Filtro de Rodadas
    if (filtros.roundFrom) matches = matches.filter(p => p.round !== null && p.round >= filtros.roundFrom!)
    if (filtros.roundTo) matches = matches.filter(p => p.round !== null && p.round <= filtros.roundTo!)
    
    // Filtro de Meses
    if (filtros.months && filtros.months.length > 0) {
      matches = matches.filter(p => {
        const month = new Date(p.utcDate).getMonth() + 1
        return filtros.months.includes(month)
      })
    }
    
    return matches
  }, [partidasIniciais, amostraEvolucao, filtros.homeTeamId, mandoContext, filtros.roundFrom, filtros.roundTo, filtros.months])

  const partidasParaEvolucaoAway = useMemo(() => {
    if (!filtros.awayTeamId) return []
    if (amostraEvolucao) {
      const ids = new Set(amostraEvolucao.away.matchIds)
      return partidasIniciais.filter(p => ids.has(p.id))
    }
    let matches = partidasIniciais.filter(p => p.homeTeamId === filtros.awayTeamId || p.awayTeamId === filtros.awayTeamId)
    
    // Filtro de Mando (CASA_VISITANTE = apenas jogos fora de casa)
    if (mandoContext === 'CASA_VISITANTE') {
      matches = matches.filter(p => p.awayTeamId === filtros.awayTeamId)
    }
    
    // Filtro de Rodadas
    if (filtros.roundFrom) matches = matches.filter(p => p.round !== null && p.round >= filtros.roundFrom!)
    if (filtros.roundTo) matches = matches.filter(p => p.round !== null && p.round <= filtros.roundTo!)
    
    // Filtro de Meses
    if (filtros.months && filtros.months.length > 0) {
      matches = matches.filter(p => {
        const month = new Date(p.utcDate).getMonth() + 1
        return filtros.months.includes(month)
      })
    }
    
    return matches
  }, [partidasIniciais, amostraEvolucao, filtros.awayTeamId, mandoContext, filtros.roundFrom, filtros.roundTo, filtros.months])

  const handleFiltrosChange = (updates: Partial<typeof filtros>) => {
    if (updates.homeTeamId !== undefined) setters.setHomeTeamId(updates.homeTeamId)
    if (updates.awayTeamId !== undefined) setters.setAwayTeamId(updates.awayTeamId)
    if (updates.roundFrom !== undefined || updates.roundTo !== undefined) {
      setters.setRoundRange(
        updates.roundFrom !== undefined ? updates.roundFrom : filtros.roundFrom,
        updates.roundTo !== undefined ? updates.roundTo : filtros.roundTo
      )
    }
    if (updates.months !== undefined) setters.setMonths(updates.months)
    if (updates.oddsCasa !== undefined) setters.setOddsCasa(updates.oddsCasa)
    if (updates.oddsVisitante !== undefined) setters.setOddsVisitante(updates.oddsVisitante)
  }

  const fetchJogadores = async (homeId: string, awayId: string, refConfronto: any) => {
    setIsCalculatingJogadores(true)
    try {
      const params = new URLSearchParams()
      params.set('temporada', liga.temporada)
      params.set('time', `${homeId},${awayId}`)
      
      if (refConfronto?.utcDate) {
        params.set('dataPartida', refConfronto.utcDate)
      } else if (refConfronto?.round) {
        params.set('rodada', refConfronto.round.toString())
      } else {
        params.set('dataPartida', new Date().toISOString())
      }

      const res = await fetch(`/api/ligas/${liga.slug}/jogadores?${params}`)
      if (res.ok) {
        const json = await res.json()
        setJogadores(json.data)
      } else {
        console.error('Erro ao buscar estatísticas dos jogadores')
        setJogadores(null)
      }
    } catch (err) {
      console.error('Erro de conexão ao buscar jogadores', err)
      setJogadores(null)
    } finally {
      setIsCalculatingJogadores(false)
    }
  }

  const fetchPrevisao = async (paramsObj: Record<string, string>) => {
    setIsCalculating(true)
    setError(null)
    setSemHistorico(false)
    try {
      const params = new URLSearchParams(paramsObj)
      const res = await fetch(`/api/ligas/${liga.slug}/previsao?${params}`)
      // Um 5xx da plataforma (timeout, etc.) pode não vir em JSON
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.data) {
        if (res.status >= 500 || res.status === 404 || !json) {
          // Falha ao montar o confronto: não há o que mostrar. Limpa o cálculo anterior para
          // não deixar números de outro confronto na tela e avisa no lugar do conteúdo.
          setPrevisao(null)
          setSemHistorico(true)
        } else {
          setError(json.message || json.error || 'Erro desconhecido')
        }
        return
      }
      setPrevisao(json.data)

      // Buscar aba de jogadores automaticamente
      if (paramsObj.homeTeamId && paramsObj.awayTeamId) {
        fetchJogadores(paramsObj.homeTeamId, paramsObj.awayTeamId, json.data.confronto)
      }

      if (!mapaValor) {
        const resMapa = await fetch(`/api/ligas/${liga.slug}/mapa-valor`)
        const jsonMapa = await resMapa.json()
        if (resMapa.ok) {
          setMapaValor(jsonMapa.data)
        }
      }
    } catch {
      setError('Erro de conexão ao calcular previsão')
    } finally {
      setIsCalculating(false)
    }
  }

  const fetchEstatisticas = async (paramsObj: Record<string, string>, contextStr: 'CASA_VISITANTE' | 'GERAL', oddsTypeStr?: 'opening' | 'closing') => {
    try {
      const params = new URLSearchParams(paramsObj)
      params.set('mandoContext', contextStr)
      params.set('profitOddsType', oddsTypeStr || profitOddsType)
      const resEst = await fetch(`/api/ligas/${liga.slug}/estatisticas?${params}`)
      if (resEst.ok) {
        const jsonEst = await resEst.json()
        setEstatisticas(jsonEst.data)
      }
    } catch (err) {
      console.error('Erro ao buscar estatísticas', err)
    }
  }

  const handleCalcularComFiltros = () => {
    setFiltrosAbertos(false)
    fetchPrevisao(queryParams)
    fetchEstatisticas(queryParams, mandoContext)
  }

  const handleCalcularInicial = () => {
    resetFiltros()
    setFiltrosAbertos(false)
    // Recalcular ignorando filtros avançados
    const cleanParams: Record<string, string> = {}
    if (filtros.homeTeamId) cleanParams.homeTeamId = filtros.homeTeamId
    if (filtros.awayTeamId) cleanParams.awayTeamId = filtros.awayTeamId
    cleanParams.modelo = 'AUTO'
    cleanParams.lambdaMethod = 'MEDIA_SIMPLES'
    fetchPrevisao(cleanParams)
    fetchEstatisticas(cleanParams, mandoContext)
  }

  const handleLimparFiltros = () => {
    resetFiltros()
    setError(null)
    // Recalcular com filtros limpos (apenas times + modelo + lambda)
    const cleanParams: Record<string, string> = {}
    if (filtros.homeTeamId) cleanParams.homeTeamId = filtros.homeTeamId
    if (filtros.awayTeamId) cleanParams.awayTeamId = filtros.awayTeamId
    cleanParams.modelo = modelo
    cleanParams.lambdaMethod = filters.lambdaMethod
    fetchPrevisao(cleanParams)
    fetchEstatisticas(cleanParams, mandoContext)
  }

  const handleModeloChange = (novoModelo: ModoModelo) => {
    setModelo(novoModelo)
    if (previsao) {
      const newParams = { ...queryParams, modelo: novoModelo }
      fetchPrevisao(newParams)
    }
  }

  const handleLambdaChange = (novoLambda: LambdaMethod) => {
    setLambdaMethod(novoLambda)
    if (previsao) {
      const newParams = { ...queryParams, lambdaMethod: novoLambda }
      fetchPrevisao(newParams)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header da liga */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild className="shrink-0 rounded-full w-10 h-10">
          <Link href="/dashboard/ligas" aria-label="Voltar para Ligas">
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </Link>
        </Button>

        {liga.logoUrl && (
          <div className="w-12 h-12 bg-white rounded-md flex items-center justify-center overflow-hidden border relative">
            <Image src={liga.logoUrl} alt={liga.name} fill className="object-cover" />
          </div>
        )}
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-display font-bold">{liga.name}</h1>
            <SeloTemporada estado={estado} />
          </div>
          <p className="text-muted-foreground text-sm">
            Temporada {liga.temporada} · {totalJogos} jogos
            {mediasLiga && ` · μH = ${mediasLiga.muH.toFixed(2)} · μA = ${mediasLiga.muA.toFixed(2)}`}
          </p>
        </div>
      </div>

      {/* Seletor de Confronto */}
      <SeletorConfronto
        slug={liga.slug}
        estado={estado}
        times={times}
        onConfrontoDefinido={(mandanteId, visitanteId) => {
          handleFiltrosChange({ homeTeamId: mandanteId, awayTeamId: visitanteId })
          resetFiltros()
          setSemHistorico(false)
          setFiltrosAbertos(false)
        }}
        onCalcular={handleCalcularInicial}
        isCalculando={isCalculating}
      />


      {/* Mensagem de erro global */}
      {error && (
        <Alert variant="destructive" className="animate-in fade-in duration-300">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Conteúdo */}
      {previsao ? (
        <div className="space-y-6 animate-in fade-in duration-500">
          {projecao && (
            <BannerModeloWarning 
              nbWarning={projecao.nbWarning}
              rhoClamped={projecao.rhoClamped}
              modeloSelecionado={projecao.modeloSelecionado || projecao.modelo}
              avisoXg={projecao.avisoXg}
            />
          )}

          <FiltrosAvancados
            filtros={filtros}
            maxRodada={maxRodada}
            onFiltrosChange={handleFiltrosChange}
            onAplicar={handleCalcularComFiltros}
            onLimpar={handleLimparFiltros}
            isCalculando={isCalculating}
            isOpen={filtrosAbertos}
            onOpenChange={setFiltrosAbertos}
            availableOddsCasa={previsao.oddsFaixasDisponiveisCasa}
            availableOddsVisitante={previsao.oddsFaixasDisponiveisVisitante}
          />

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="w-full sm:w-auto grid grid-cols-2 md:grid-cols-6 mb-4 h-auto">
              <TabsTrigger value="resumo" className="py-2 whitespace-normal h-full">Principal / Projeção</TabsTrigger>
              <TabsTrigger value="odds" className="py-2 whitespace-normal h-full">Odds / Profit</TabsTrigger>
              <TabsTrigger value="gols" className="py-2 whitespace-normal h-full">Gols / xG / Fin.</TabsTrigger>
              <TabsTrigger value="escanteios" className="py-2 whitespace-normal h-full">Escant. / Cartões / Faltas</TabsTrigger>
              <TabsTrigger value="overunder" className="py-2 whitespace-normal h-full">Over / Under</TabsTrigger>
              <TabsTrigger value="jogadores" className="py-2 whitespace-normal h-full">Jogadores</TabsTrigger>
            </TabsList>

            {activeTab !== 'resumo' && activeTab !== 'jogadores' && (
              <div className="flex flex-wrap justify-between items-center mb-4 gap-2 animate-in fade-in">
                <div className="flex gap-2">
                  <Button 
                    variant={mandoContext === 'CASA_VISITANTE' ? 'default' : 'outline'} 
                    size="sm" 
                    onClick={() => {
                      setMandoContext('CASA_VISITANTE')
                      fetchEstatisticas(queryParams, 'CASA_VISITANTE', profitOddsType)
                    }}
                    className="text-xs"
                  >
                    Contexto: Casa/Fora
                  </Button>
                  <Button 
                    variant={mandoContext === 'GERAL' ? 'default' : 'outline'} 
                    size="sm"
                    onClick={() => {
                      setMandoContext('GERAL')
                      fetchEstatisticas(queryParams, 'GERAL', profitOddsType)
                    }}
                    className="text-xs"
                  >
                    Contexto: Geral
                  </Button>
                </div>

                {activeTab === 'odds' && (
                  <div className="flex gap-2">
                    <Button 
                      variant={profitOddsType === 'closing' ? 'default' : 'outline'} 
                      size="sm" 
                      onClick={() => {
                        setProfitOddsType('closing')
                        fetchEstatisticas(queryParams, mandoContext, 'closing')
                      }}
                      className="text-xs"
                    >
                      Odds: Fechamento
                    </Button>
                    <Button 
                      variant={profitOddsType === 'opening' ? 'default' : 'outline'} 
                      size="sm"
                      onClick={() => {
                        setProfitOddsType('opening')
                        fetchEstatisticas(queryParams, mandoContext, 'opening')
                      }}
                      className="text-xs"
                    >
                      Odds: Abertura
                    </Button>
                  </div>
                )}
              </div>
            )}

            {activeTab !== 'resumo' && activeTab !== 'jogadores' && estatisticas?.amostra && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 mb-4 text-sm font-semibold animate-in fade-in">
                <span className="flex gap-1.5">
                  <span className="font-normal text-muted-foreground">{nomeTimeCasa}:</span>
                  <ContadorAmostra
                    resumo={estatisticas.amostra.home}
                    rotulo={estatisticas.amostra.contexto === 'GERAL' ? 'jogos' : 'jogos em casa'}
                  />
                </span>
                <span className="flex gap-1.5">
                  <span className="font-normal text-muted-foreground">{nomeTimeVisitante}:</span>
                  <ContadorAmostra
                    resumo={estatisticas.amostra.away}
                    rotulo={estatisticas.amostra.contexto === 'GERAL' ? 'jogos' : 'jogos fora'}
                  />
                </span>
              </div>
            )}

            {activeTab === 'jogadores' && previsao.amostra?.filtrosAtivos && (
              <p className="mb-4 text-xs text-muted-foreground animate-in fade-in">
                Os Filtros Avançados não se aplicam às estatísticas de jogadores.
              </p>
            )}

            <TabsContent value="resumo" className="outline-none space-y-6">
              <PainelMedias
            medias={previsao.medias}
            forcas={previsao.forcas}
            homeTeamName={nomeTimeCasa}
            awayTeamName={nomeTimeVisitante}
            mediasHomeXG={previsao.mediasHomeXG}
            mediasAwayXG={previsao.mediasAwayXG}
            forcasHomeXG={previsao.forcasHomeXG}
            forcasAwayXG={previsao.forcasAwayXG}
            ligaMediasXG={previsao.ligaMediasXG}
            xgDisponivel={previsao.xgDisponivel}
            notaXg={previsao.notaXg}
            dispersao={dispersao}
            amostra={previsao.amostra}
            projecaoIndisponivel={!projecao}
          />

          {projecao ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              {/* Modelos — ESQUERDA */}
              <div>
                <SeletorModelo
                  modo={modelo}
                  onChange={handleModeloChange}
                  warnings={projecao.warnings}
                  modeloSelecionado={projecao.modeloSelecionado}
                  vereditoDispersao={projecao.vereditoDispersao}
                  sinaisTriagem={projecao.sinaisTriagem}
                />
              </div>

              {/* Lambdas — DIREITA */}
              <div>
                <SeletorLambda
                  todosLambdas={projecao.todosLambdas}
                  composicao={projecao.composicao}
                  lambdaAtivo={projecao.lambdaMethodAtivo}
                  xgDisponivel={projecao.xgDisponivel}
                  onChange={handleLambdaChange}
                />
              </div>
            </div>
          ) : (
            <AvisoPrevisaoIndisponivel titulo="Modelos e λ" motivo={motivoSemProjecao} />
          )}

          {/* SEÇÃO 3: MERCADOS E VALOR */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5">
              <PainelOddsMercado
                slug={liga.slug}
                homeTeamId={filtros.homeTeamId}
                awayTeamId={filtros.awayTeamId}
                onOddsChange={setOddsMercado}
              />
            </div>
            <div className="lg:col-span-7">
              {projecao ? (
                <PainelMercados
                  mercados={projecao.mercados}
                  evPorMercado={projecao.evPorMercado}
                  homeTeamName={nomeTimeCasa}
                  awayTeamName={nomeTimeVisitante}
                  oddsMercado={oddsMercado}
                />
              ) : (
                <AvisoPrevisaoIndisponivel titulo="Probabilidades e valor esperado" />
              )}
            </div>
          </div>

          {mapaValor && (
            <div className="w-full">
              <PainelMapaValor mapaValor={mapaValor} />
            </div>
          )}

          {/* SEÇÃO 4: VISUALIZAÇÕES MATRIZ E HANDICAPS */}
          {projecao ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7">
                <PainelMatrizPlacares
                  matrizPlacares={projecao.matrizPlacares}
                  homeTeamName={nomeTimeCasa}
                  awayTeamName={nomeTimeVisitante}
                  modelo={projecao.modelo}
                />
              </div>
              <div className="lg:col-span-5">
                <PainelProjecaoHandicaps matrizPlacares={projecao.matrizPlacares} />
              </div>
            </div>
          ) : (
            <AvisoPrevisaoIndisponivel titulo="Matriz de placares e handicaps" />
          )}

          {/* SEÇÃO 5: EVOLUÇÃO DE GOLS */}
          <div className="w-full">
            <PainelEvolucao
              partidasHome={partidasParaEvolucaoHome}
              partidasAway={partidasParaEvolucaoAway}
              homeTeamId={filtros.homeTeamId!}
              awayTeamId={filtros.awayTeamId!}
              homeTeamName={nomeTimeCasa}
              awayTeamName={nomeTimeVisitante}
            />
          </div>
            </TabsContent>

            <TabsContent value="odds" className="outline-none mt-6">
              {estatisticas ? <TabOddsProfit homeStats={estatisticas.homeStats} awayStats={estatisticas.awayStats} oddsType={profitOddsType} /> : <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas...</div>}
            </TabsContent>

            <TabsContent value="gols" className="outline-none mt-6">
              {estatisticas ? <TabGolsXg homeStats={estatisticas.homeStats} awayStats={estatisticas.awayStats} notaXg={estatisticas.notaXg} /> : <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas...</div>}
            </TabsContent>

            <TabsContent value="escanteios" className="outline-none mt-6">
              {estatisticas ? <TabEscanteiosCartoes homeStats={estatisticas.homeStats} awayStats={estatisticas.awayStats} /> : <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas...</div>}
            </TabsContent>

            <TabsContent value="overunder" className="outline-none mt-6">
              {estatisticas ? <TabOverUnder homeStats={estatisticas.homeStats} awayStats={estatisticas.awayStats} /> : <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas...</div>}
            </TabsContent>

            <TabsContent value="jogadores" className="outline-none mt-6">
               {isCalculating || isCalculatingJogadores ? (
                 <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas dos jogadores...</div>
               ) : jogadores ? (
                 <TabJogadores homeStats={jogadores.home} awayStats={jogadores.away} coverage={jogadores.coverage} atualizacao={jogadores.atualizacao} />
               ) : (
                 <div className="text-center p-8 text-muted-foreground">Estatísticas dos jogadores não disponíveis para este confronto.</div>
               )}
            </TabsContent>
          </Tabs>
        </div>
      ) : semHistorico ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed rounded-lg bg-muted/20 animate-in fade-in">
          <AlertCircle className="w-6 h-6 text-yellow-500 mb-3" />
          <h3 className="text-lg font-semibold mb-2">Nenhum histórico disponível</h3>
          <p className="text-muted-foreground max-w-md">
            Não encontramos histórico de jogos para analisar {nomeTimeCasa && nomeTimeVisitante ? `${nomeTimeCasa} x ${nomeTimeVisitante}` : 'este confronto'} nesta
            temporada. Tente outro confronto ou volte mais tarde, quando houver jogos registrados.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed rounded-lg bg-muted/20">
          <h3 className="text-lg font-semibold mb-2">Confronto não definido</h3>
          <p className="text-muted-foreground max-w-md">
            Selecione o mandante e o visitante no painel acima e clique em &quot;Calcular Previsão&quot; para visualizar os dados.
          </p>
        </div>
      )}
    </div>
  )
}
