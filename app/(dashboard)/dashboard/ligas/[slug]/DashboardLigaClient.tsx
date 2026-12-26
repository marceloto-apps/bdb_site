'use client'

import React, { useState, useMemo } from 'react'
import { useLeagueFilters } from '@/lib/hooks/useLeagueFilters'
import { useBuscaCancelavel } from '@/lib/hooks/useBuscaCancelavel'
import { buscarDados, FalhaBusca, textoDaFalha } from '@/lib/ligas/busca-confronto'
import { SeletorConfronto } from '@/components/ligas/SeletorConfronto'
import { SeloTemporada } from '@/components/ligas/SeloTemporada'
import { AvisoBaseNumeros } from '@/components/ligas/AvisoBaseNumeros'
import type { EstadoTemporada } from '@/lib/ligas/estado-temporada'
import type { BaseTorneio } from '@/lib/ligas/base-numeros'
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
import { ErroBusca } from '@/components/ligas/ErroBusca'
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
  torneio?: string
}

interface EstatisticasState {
  homeStats: any
  awayStats: any
  notaXg?: string | null
  amostra?: AmostraConfronto
}

interface DashboardLigaClientProps {
  liga: { id: string; name: string; slug: string; country: string | null; logoUrl: string | null; temporada: string }
  estado: EstadoTemporada
  times: TimeOption[]
  mediasLiga: { muH: number; muA: number; varH: number; varA: number; totalJogos: number } | null
  maxRodada: number
  /** Jogos encerrados da temporada, sem os do torneio anterior */
  totalJogos: number
  base?: BaseTorneio | null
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
  base = null,
  partidasIniciais,
  dispersao
}: DashboardLigaClientProps) {
  const filters = useLeagueFilters(maxRodada)
  const { filtros, modelo, setModelo, setLambdaMethod, queryParams, resetFiltros, ...setters } = filters

  const [previsao, setPrevisao] = useState<PrevisaoState | null>(null)
  const [mapaValor, setMapaValor] = useState<MapaValorResponse | null>(null)
  const [oddsMercado, setOddsMercado] = useState<OddsMercado | null>(null)
  const [estatisticas, setEstatisticas] = useState<EstatisticasState | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [erroPrevisao, setErroPrevisao] = useState<string | null>(null)
  const [erroEstatisticas, setErroEstatisticas] = useState<string | null>(null)
  const [erroJogadores, setErroJogadores] = useState<string | null>(null)
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [activeTab, setActiveTab] = useState('resumo')
  const [mandoContext, setMandoContext] = useState<'CASA_VISITANTE' | 'GERAL'>('CASA_VISITANTE')
  const [profitOddsType, setProfitOddsType] = useState<'opening' | 'closing'>('closing')
  const [jogadores, setJogadores] = useState<any | null>(null)
  const [isCalculatingJogadores, setIsCalculatingJogadores] = useState(false)

  const buscaPrevisao = useBuscaCancelavel()
  const buscaEstatisticas = useBuscaCancelavel()
  const buscaJogadores = useBuscaCancelavel()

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

  /** Nada do confronto anterior fica na tela, nem chega depois: as buscas no ar são canceladas. */
  const limparConfronto = () => {
    buscaPrevisao.cancelar()
    buscaEstatisticas.cancelar()
    buscaJogadores.cancelar()
    setPrevisao(null)
    setEstatisticas(null)
    setJogadores(null)
    setOddsMercado(null)
    setErroPrevisao(null)
    setErroEstatisticas(null)
    setErroJogadores(null)
    setIsCalculating(false)
    setIsCalculatingJogadores(false)
  }

  const fetchJogadores = async (homeId: string, awayId: string, refConfronto?: PrevisaoState['confronto']) => {
    const signal = buscaJogadores.iniciar()
    setIsCalculatingJogadores(true)
    setErroJogadores(null)
    try {
      const params = new URLSearchParams()
      params.set('temporada', liga.temporada)
      params.set('time', `${homeId},${awayId}`)
      params.set('dataPartida', refConfronto?.utcDate ?? new Date().toISOString())

      const dados = await buscarDados<any>(`/api/ligas/${liga.slug}/jogadores?${params}`, signal)
      if (!signal.aborted) setJogadores(dados)
    } catch (err) {
      if (signal.aborted) return
      console.error('Erro ao buscar jogadores', err)
      setJogadores(null)
      setErroJogadores(textoDaFalha(err))
    } finally {
      if (!signal.aborted) setIsCalculatingJogadores(false)
    }
  }

  // Da liga, não do confronto: não entra no cancelamento, e a falha dele não é falha da previsão
  const fetchMapaValor = async () => {
    try {
      const res = await fetch(`/api/ligas/${liga.slug}/mapa-valor`)
      const json = await res.json()
      if (res.ok) setMapaValor(json.data)
    } catch (err) {
      console.error('Erro ao buscar mapa de valor', err)
    }
  }

  const fetchPrevisao = async (paramsObj: Record<string, string>) => {
    const signal = buscaPrevisao.iniciar()
    setIsCalculating(true)
    setErroPrevisao(null)
    let confronto: PrevisaoState['confronto']
    try {
      const dados = await buscarDados<PrevisaoState>(`/api/ligas/${liga.slug}/previsao?${new URLSearchParams(paramsObj)}`, signal)
      if (signal.aborted) return
      setPrevisao(dados)
      confronto = dados.confronto
      if (!mapaValor) fetchMapaValor()
    } catch (err) {
      if (signal.aborted) return
      console.error('Erro ao calcular previsão', err)
      setErroPrevisao(textoDaFalha(err))
      // Pedido recusado mantém o cálculo que está na tela, que é deste mesmo confronto
      if (!(err instanceof FalhaBusca && err.recusada)) setPrevisao(null)
    } finally {
      if (!signal.aborted) setIsCalculating(false)
    }

    // Vem depois só pela data do confronto; sem ela (previsão falhou) vale a de hoje
    if (paramsObj.homeTeamId && paramsObj.awayTeamId) {
      fetchJogadores(paramsObj.homeTeamId, paramsObj.awayTeamId, confronto)
    }
  }

  const fetchEstatisticas = async (paramsObj: Record<string, string>, contextStr: 'CASA_VISITANTE' | 'GERAL', oddsTypeStr?: 'opening' | 'closing') => {
    const signal = buscaEstatisticas.iniciar()
    setErroEstatisticas(null)
    try {
      const params = new URLSearchParams(paramsObj)
      params.set('mandoContext', contextStr)
      params.set('profitOddsType', oddsTypeStr || profitOddsType)
      const dados = await buscarDados<EstatisticasState>(`/api/ligas/${liga.slug}/estatisticas?${params}`, signal)
      if (!signal.aborted) setEstatisticas(dados)
    } catch (err) {
      if (signal.aborted) return
      console.error('Erro ao buscar estatísticas', err)
      setEstatisticas(null)
      setErroEstatisticas(textoDaFalha(err))
    }
  }

  // O mesmo mando vale para o gráfico de evolução e para as abas de estatística
  const trocarMando = (contexto: 'CASA_VISITANTE' | 'GERAL') => {
    setMandoContext(contexto)
    fetchEstatisticas(queryParams, contexto)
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

  /** Conteúdo das abas que dependem de /estatisticas: dados, erro com nova tentativa ou carregando. */
  const abaEstatisticas = (conteudo: (e: EstatisticasState) => React.ReactNode) =>
    estatisticas ? conteudo(estatisticas)
      : erroEstatisticas ? (
        <ErroBusca oQue="as estatísticas" motivo={erroEstatisticas} onTentarDeNovo={() => fetchEstatisticas(queryParams, mandoContext)} />
      ) : (
        <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas...</div>
      )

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

      <AvisoBaseNumeros estado={estado} temporada={liga.temporada} totalJogos={totalJogos} base={base} />

      {/* Seletor de Confronto */}
      <SeletorConfronto
        slug={liga.slug}
        estado={estado}
        times={times}
        onConfrontoDefinido={(mandanteId, visitanteId) => {
          handleFiltrosChange({ homeTeamId: mandanteId, awayTeamId: visitanteId })
          resetFiltros()
          limparConfronto()
          setFiltrosAbertos(false)
        }}
        onCalcular={handleCalcularInicial}
        isCalculando={isCalculating}
      />


      {/* Pedido recusado: o cálculo anterior deste confronto segue na tela */}
      {erroPrevisao && previsao && (
        <Alert variant="destructive" className="animate-in fade-in duration-300">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{erroPrevisao}</AlertDescription>
        </Alert>
      )}

      {/* Conteúdo */}
      {previsao || isCalculating || erroPrevisao ? (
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
            availableOddsCasa={previsao?.oddsFaixasDisponiveisCasa}
            availableOddsVisitante={previsao?.oddsFaixasDisponiveisVisitante}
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
                    onClick={() => trocarMando('CASA_VISITANTE')}
                    className="text-xs"
                  >
                    Contexto: Casa/Fora
                  </Button>
                  <Button 
                    variant={mandoContext === 'GERAL' ? 'default' : 'outline'} 
                    size="sm"
                    onClick={() => trocarMando('GERAL')}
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

            {activeTab === 'jogadores' && previsao?.amostra?.filtrosAtivos && (
              <p className="mb-4 text-xs text-muted-foreground animate-in fade-in">
                Os Filtros Avançados não se aplicam às estatísticas de jogadores.
              </p>
            )}

            <TabsContent value="resumo" className="outline-none space-y-6">
          {!previsao ? (
            erroPrevisao ? (
              <ErroBusca oQue="a previsão" motivo={erroPrevisao} onTentarDeNovo={() => fetchPrevisao(queryParams)} />
            ) : (
              <div className="text-center p-8 text-muted-foreground animate-pulse">Calculando previsão...</div>
            )
          ) : (<>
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
              mando={mandoContext}
              onMandoChange={trocarMando}
              semCorteDeOdds={!amostraEvolucao && Boolean(queryParams.oddsCasaFaixas || queryParams.oddsVisFaixas)}
            />
          </div>
          </>)}
            </TabsContent>

            <TabsContent value="odds" className="outline-none mt-6">
              {abaEstatisticas(e => <TabOddsProfit homeStats={e.homeStats} awayStats={e.awayStats} oddsType={profitOddsType} />)}
            </TabsContent>

            <TabsContent value="gols" className="outline-none mt-6">
              {abaEstatisticas(e => <TabGolsXg homeStats={e.homeStats} awayStats={e.awayStats} notaXg={e.notaXg} />)}
            </TabsContent>

            <TabsContent value="escanteios" className="outline-none mt-6">
              {abaEstatisticas(e => <TabEscanteiosCartoes homeStats={e.homeStats} awayStats={e.awayStats} />)}
            </TabsContent>

            <TabsContent value="overunder" className="outline-none mt-6">
              {abaEstatisticas(e => <TabOverUnder homeStats={e.homeStats} awayStats={e.awayStats} />)}
            </TabsContent>

            <TabsContent value="jogadores" className="outline-none mt-6">
               {isCalculating || isCalculatingJogadores ? (
                 <div className="text-center p-8 text-muted-foreground animate-pulse">Carregando estatísticas dos jogadores...</div>
               ) : erroJogadores ? (
                 <ErroBusca
                   oQue="os jogadores"
                   motivo={erroJogadores}
                   onTentarDeNovo={() => fetchJogadores(filtros.homeTeamId!, filtros.awayTeamId!, previsao?.confronto)}
                 />
               ) : jogadores ? (
                 <TabJogadores homeStats={jogadores.home} awayStats={jogadores.away} coverage={jogadores.coverage} atualizacao={jogadores.atualizacao} />
               ) : (
                 <div className="text-center p-8 text-muted-foreground">Estatísticas dos jogadores não disponíveis para este confronto.</div>
               )}
            </TabsContent>
          </Tabs>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed rounded-lg bg-muted/20">
          <h3 className="text-lg font-semibold mb-2">
            {nomeTimeCasa && nomeTimeVisitante ? `${nomeTimeCasa} x ${nomeTimeVisitante}` : 'Confronto não definido'}
          </h3>
          <p className="text-muted-foreground max-w-md">
            {nomeTimeCasa && nomeTimeVisitante ? 'Clique' : 'Selecione o mandante e o visitante no painel acima e clique'} em
            &quot;Calcular Previsão&quot; para visualizar os dados.
          </p>
        </div>
      )}
    </div>
  )
}
