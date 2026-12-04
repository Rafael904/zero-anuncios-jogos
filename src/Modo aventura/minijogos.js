/**
 * CATÁLOGO DE MINIJOGOS DO MODO AVENTURA
 *
 * Usa os minijogos que já existem em /Minijogos/Minijogos1v1 (os de /MinijogosDupla não entram).
 * Todo minijogo recebe { humanos, sprites, onFinish } e devolve { ranking: [...] } ao terminar;
 * o Modo Aventura não passa "onExit", então os botões de sair/revanche deles não aparecem.
 *
 * categoria 'moedas' = minijogos de moedas (usados na casa amarela VS: valem as moedas coletadas).
 * Para incluir outro minijogo: importe-o, acrescente uma linha aqui e o id em
 * IDS_DE_MINIJOGOS_PADRAO (e em IDS_DE_MINIJOGOS_MOEDAS, se for de moedas) no arquivo regras.js.
 */
import Arena from '../Minijogos/Minijogos1v1/Arena';
import BatalhaMoedas from '../Minijogos/Minijogos1v1/Batalha moedas';
import Boliche from '../Minijogos/Minijogos1v1/Boliche';
import Calcular from '../Minijogos/Minijogos1v1/Calcular';
import CorridaKart from '../Minijogos/Minijogos1v1/Corrida de kart';
import Labirinto from '../Minijogos/Minijogos1v1/Labirinto';
import PegaMoeda from '../Minijogos/Minijogos1v1/PegaMoeda';
import Zumbi from '../Minijogos/Minijogos1v1/Zumbi';

export const MINIJOGOS = {
  arena: { id: 'arena', nome: 'Arena', descricao: 'Derrube os rivais para fora do palco.', Jogo: Arena },
  boliche: { id: 'boliche', nome: 'Boliche', descricao: 'Derrube os pinos antes dos rivais.', Jogo: Boliche },
  calcular: { id: 'calcular', nome: 'Calcular', descricao: 'Resolva os cálculos mais rápido que os rivais.', Jogo: Calcular },
  corridaKart: { id: 'corridaKart', nome: 'Corrida de kart', descricao: 'Corra até a linha de chegada antes dos rivais.', Jogo: CorridaKart },
  labirinto: { id: 'labirinto', nome: 'Labirinto', descricao: 'Corra até a estrela no centro antes dos rivais.', Jogo: Labirinto },
  pegaMoeda: { id: 'pegaMoeda', nome: 'PegaMoeda', descricao: 'Colete o maior número de moedas.', Jogo: PegaMoeda, moedas: true },
  batalhaMoedas: { id: 'batalhaMoedas', nome: 'Batalha moedas', descricao: 'Reflexo: aperte primeiro quando o painel parar e pegue as moedas. Cuidado com a bomba!', Jogo: BatalhaMoedas, moedas: true },
  zumbi: { id: 'zumbi', nome: 'Zumbi', descricao: 'Sobreviva aos ataques dos zumbis.', Jogo: Zumbi, moedas: true },
};
