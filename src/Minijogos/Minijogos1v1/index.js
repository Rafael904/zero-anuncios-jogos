import { useState } from 'react';
import Labirinto from './Labirinto';
import Arena from './Arena';
import PegaMoeda from './PegaMoeda'; 
import CorridaKart from './Corrida de kart'; 
import Calcular from './Calcular';
import Boliche from './Boliche';
import Zumbi from './Zumbi';
import GuerraDeTinta from './GuerraDeTinta';
import jogador1 from '../../Personagens/Jogador1.png';
import jogador2 from '../../Personagens/Jogador2.png';
import jogador3 from '../../Personagens/Jogador3.png';
import jogador4 from '../../Personagens/Jogador4.png';

const SPRITES = [jogador1, jogador2, jogador3, jogador4];
const CORES = ['#18b7ff', '#ff4d4d', '#ffb020', '#a66bff']; // a mesma cor de cada jogador nos minigames

// Para incluir outro minigame desta categoria: importe-o acima e acrescente uma linha aqui.
// Todo minigame recebe { humanos, sprites, onExit, onFinish } (e as "props" extras abaixo, se houver).
const MINIGAMES = [
  {
    id: 'labirinto',
    nome: 'Labirinto',
    descricao: 'Corra até a estrela no centro antes dos rivais.',
    Jogo: Labirinto,
    props: {},
  },
  {
    id: 'arena',
    nome: 'Arena',
    descricao: 'Derrube os rivais para fora do palco.',
    Jogo: Arena,
    props: {},
  },
  {
    id: 'pegaMoeda',
    nome: 'PegaMoeda',
    descricao: 'Colete  o maior número de moeedas.',
    Jogo: PegaMoeda,
    props: {},
  },
  {
    id: 'corridaKart',
    nome: 'Corrida de kart',  
  descricao: 'Corra até a linha de chegada antes dos rivais.',
    Jogo: CorridaKart,
    props: {},
  },
  {
    id: 'calcular',
    nome: 'Calcular',
    descricao: 'Resolva os cálculos mais rápido que os rivais.',
    Jogo: Calcular,
    props: {},
  },
  {
    id: 'boliche',
    nome: 'Boliche',
    descricao: 'Derrube os pinos antes dos rivais.',
    Jogo: Boliche,
    props: {},
  },
  {
    id: 'zumbi',
    nome: 'Zumbi',
    descricao: 'Sobreviva ao zumbi e evite ser infectado.',
    Jogo: Zumbi,
    props: {},
  },
  {
    id: 'guerraDeTinta',
    nome: 'Guerra de tinta',
    descricao: 'Pinte o chão com a sua cor antes dos rivais.',
    Jogo: GuerraDeTinta,
    props: {},
  },
];

// Ex.: "2 humanos + 2 bots"
function resumo(n) {
  const humanos = `${n} ${n === 1 ? 'humano' : 'humanos'}`;
  const bots = 4 - n;
  return bots ? `${humanos} + ${bots} ${bots === 1 ? 'bot' : 'bots'}` : `${humanos} (sem bots)`;
}

export default function Minijogos1v1({ humanos: humanosDoPai, onExit, onFinish }) {
  const doPai = [1, 2, 3, 4].includes(Number(humanosDoPai)) ? Number(humanosDoPai) : 0;
  const [escolhido, setEscolhido] = useState(0); // quantidade confirmada nesta tela (0 = ainda não escolheu)
  const [marcado, setMarcado] = useState(1);     // número marcado no passo 1, antes de confirmar
  const [aberto, setAberto] = useState(null);    // id do minigame em andamento
  const [partida, setPartida] = useState(0);     // muda a cada abertura: o minigame sempre começa do zero
  const humanos = doPai || escolhido;
  const atual = MINIGAMES.find((m) => m.id === aberto);

  const abrir = (id) => {
    setPartida((n) => n + 1);
    setAberto(id);
  };

  // 3) minigame em andamento: recebe a quantidade escolhida e preenche o resto com bots
  if (atual && humanos) {
    const Jogo = atual.Jogo;
    return (
      <Jogo
        key={partida}
        {...atual.props}
        humanos={humanos}
        sprites={SPRITES}
        onExit={() => setAberto(null)}
        onFinish={(r) => { if (onFinish) onFinish({ minigame: atual.id, ...r }); }}
      />
    );
  }

  // 2) escolha do minigame (só aparece depois de escolher a quantidade de jogadores)
  if (humanos) {
    return (
      <main className="menu-screen menu-screen--games">
        <div className="menu-games__content">
        <p className="menu-kicker">Minijogos solo <span>/</span> 01</p>
        <h1 className="menu-heading">Seu próximo<br /><span>desafio.</span></h1>
          <p className="lab-ajuda">{resumo(humanos)}</p>
          {MINIGAMES.map((m) => (
            <button key={m.id} type="button" className="lab-btn" onClick={() => abrir(m.id)}>
              {m.nome}
              <small style={{ display: 'block', marginTop: 8, font: '12px/1.4 system-ui, sans-serif', opacity: 0.85 }}>
                {m.descricao}
              </small>
            </button>
          ))}
        {onExit && (
        <button className="menu-back" type="button" onClick={onExit}>
          <span aria-hidden="true">←</span> Modos de jogo
        </button>
      )}
      </div>
      <div className="menu-games__mark" aria-hidden="true">迷</div>
      </main>
    );
  }

  // 1) escolha da quantidade de jogadores humanos
  return (
    <div className="lab">
      <h1 className="lab-titulo">Minijogos 1v1</h1>
      <p className="lab-sub">Todos contra todos: <b>4 participantes</b></p>
      <div className="lab-card">
        <p className="lab-rotulo">Quantos jogadores?</p>
        <div className="lab-qtd" role="radiogroup" aria-label="Quantidade de jogadores humanos">
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={marcado === n}
              className={`lab-btn${marcado === n ? ' is-on' : ''}`}
              onClick={() => setMarcado(n)}
            >
              {n}
            </button>
          ))}
        </div>
        <ul className="lab-slots">
          {CORES.map((cor, i) => (
            <li key={cor} className="lab-slot" style={{ '--cor': cor }}>
              <strong>Jogador {i + 1}</strong>
              <span className="lab-slot__papel">{i < marcado ? 'Humano' : 'Bot'}</span>
            </li>
          ))}
        </ul>
        <p className="lab-ajuda">As vagas livres são preenchidas por bots.</p>
        <button type="button" className="lab-btn lab-btn--jogar" onClick={() => setEscolhido(marcado)}>Continuar</button>
      </div>
      {onExit && <button type="button" className="lab-link" onClick={onExit}>← Voltar</button>}
    </div>
  );
}

export { Labirinto, Arena, PegaMoeda, CorridaKart, Calcular, Boliche, Zumbi, GuerraDeTinta };
