import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gerarTokenResultados } from '@/lib/sso/token-resultados'

const SEGREDO = 'segredo-de-teste'
const AGORA = 1_800_000_000_500

describe('gerarTokenResultados', () => {
  beforeEach(() => vi.stubEnv('SSO_SECRET', SEGREDO))
  afterEach(() => vi.unstubAllEnvs())

  it('assina e-mail, nome e validade de 5 minutos em segundos', () => {
    const [payload, assinatura] = gerarTokenResultados({ email: 'a@b.com', name: 'Ana' }, AGORA)!.split('.')
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
      email: 'a@b.com',
      nome: 'Ana',
      exp: 1_800_000_300,
    })
    const esperada = createHmac('sha256', SEGREDO).update(payload).digest('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(assinatura).toBe(esperada)
  })

  it('usa base64url sem "=" e mantém os acentos mesmo lido como latin1', () => {
    const token = gerarTokenResultados({ email: 'a@b.com', name: 'José Conceição' }, AGORA)!
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/)
    const json = Buffer.from(token.split('.')[0], 'base64url').toString('latin1')
    expect(JSON.parse(json).nome).toBe('José Conceição')
  })

  it('sem nome, usa o começo do e-mail', () => {
    const token = gerarTokenResultados({ email: 'maria@b.com', name: null }, AGORA)!
    expect(JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString()).nome).toBe('maria')
  })

  it('devolve null sem segredo ou sem e-mail', () => {
    expect(gerarTokenResultados({ email: null, name: 'Ana' })).toBeNull()
    vi.stubEnv('SSO_SECRET', '')
    expect(gerarTokenResultados({ email: 'a@b.com', name: 'Ana' })).toBeNull()
  })
})
