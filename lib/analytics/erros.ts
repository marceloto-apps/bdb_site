/**
 * Amostra abaixo do mínimo que o cálculo exige. `base` diz do que faltou jogo, para quem chama
 * decidir: sem GOLS não há projeção; sem XG a projeção segue só com gols.
 */
export class AmostraInsuficienteError extends Error {
  constructor(public readonly base: 'GOLS' | 'XG', message: string) {
    super(message)
    this.name = 'AmostraInsuficienteError'
  }
}
