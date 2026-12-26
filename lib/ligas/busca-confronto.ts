/** Busca que não trouxe dados. `status` nulo: não houve resposta do servidor. */
export class FalhaBusca extends Error {
  constructor(message: string, readonly status: number | null) {
    super(message)
    this.name = 'FalhaBusca'
  }

  /** O servidor entendeu e recusou o pedido (ex.: λ de mercado sem odds): repetir igual não resolve. */
  get recusada(): boolean {
    return this.status !== null && this.status >= 400 && this.status < 500 && this.status !== 404
  }
}

/**
 * Lê `data` de uma rota da liga ou lança `FalhaBusca` com texto para a tela. Quem chama confere
 * `signal.aborted` antes de usar o resultado OU o erro: os dois podem ser de um pedido já trocado.
 */
export async function buscarDados<T>(url: string, signal: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { signal })
  } catch {
    throw new FalhaBusca('Sem conexão com o servidor. Confira a internet e tente de novo.', null)
  }
  // Um 5xx da plataforma (timeout, etc.) pode não vir em JSON
  const json = await res.json().catch(() => null)
  if (res.ok && json?.data) return json.data as T

  const explicacao = res.status >= 400 && res.status < 500 ? json?.message : null
  throw new FalhaBusca(explicacao || 'O servidor não conseguiu responder. Tente de novo em instantes.', res.status)
}

export function textoDaFalha(err: unknown): string {
  return err instanceof FalhaBusca ? err.message : 'Erro inesperado ao ler a resposta.'
}
