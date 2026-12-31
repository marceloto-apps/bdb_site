// lib/sso/token-resultados.ts — login único com resultados.bigdatabet.com.br
// Só no servidor: assina com SSO_SECRET, que nunca pode ir para o navegador.
import { createHmac } from 'node:crypto'

export const ORIGEM_RESULTADOS = 'https://resultados.bigdatabet.com.br'

/** O site de resultados aceita até 15 minutos; 5 é o recomendado. */
const VALIDADE_SEGUNDOS = 300

interface UsuarioSso {
  email?: string | null
  name?: string | null
}

/**
 * token = base64url(JSON) + "." + base64url(HMAC_SHA256(SSO_SECRET, base64url(JSON)))
 * Devolve null se faltar o segredo ou o e-mail do usuário.
 */
export function gerarTokenResultados(usuario: UsuarioSso, agora = Date.now()): string | null {
  const segredo = process.env.SSO_SECRET?.trim()
  if (!segredo || !usuario.email) return null

  const json = JSON.stringify({
    email: usuario.email,
    nome: usuario.name?.trim() || usuario.email.split('@')[0],
    exp: Math.floor(agora / 1000) + VALIDADE_SEGUNDOS,
  })
    // Acentos como \uXXXX (igual ao json do Python e do PHP): o nome chega certo
    // mesmo que o outro lado decodifique o base64 sem tratar UTF-8.
    .replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))

  const payload = Buffer.from(json).toString('base64url')
  const assinatura = createHmac('sha256', segredo).update(payload).digest('base64url')
  return `${payload}.${assinatura}`
}
