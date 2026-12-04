/**
 * MODO AVENTURA — ponto de entrada.
 *
 *   import ModoAventura from './Modo aventura';
 *   <ModoAventura sprites={sprites} onExit={() => voltarAoMenu()} />
 *
 * Fluxo: configuração (jogadores humanos + turnos) → partida (minijogo inicial, turnos no mapa da
 * floresta, minijogos entre os turnos) → tela final. As regras seguem o manual do jogo.
 *
 * Arquivos:  mapa.js (tabuleiro) · regras.js (valores do manual) · motor.js (a partida) ·
 *            bots.js (IA) · minijogos.js (ligação com /Minijogos) · Partida.js e componentes.js (telas)
 */
import { useState } from 'react';
import './style.css';
import Partida from './Partida';
import { CORES } from './componentes';
import { MAX_JOGADORES, TURNOS_MIN, TURNOS_MAX, TURNOS_PADRAO } from './regras';

const ATALHOS_DE_TURNOS = [5, 10, 15, 20];

function Configuracao({ sprites, onIniciar, onExit }) {
  const [humanos, setHumanos] = useState(1);
  const [turnos, setTurnos] = useState(TURNOS_PADRAO);
  const bots = MAX_JOGADORES - humanos;
  const mudarTurnos = (n) => setTurnos(Math.max(TURNOS_MIN, Math.min(TURNOS_MAX, n)));
  const somarTurnos = (d) => setTurnos((t) => Math.max(TURNOS_MIN, Math.min(TURNOS_MAX, t + d)));

  return (
    <main className="menu-screen menu-screen--selection av-config">
      <div className="menu-selection__content">
        <p className="menu-kicker">Modo aventura <span>/</span> Floresta</p>
        <h1 className="menu-heading">Monte sua<br /><span>aventura.</span></h1>
        <p className="menu-description">Cada jogador começa com 5 moedas. Vence quem terminar com mais troféus.</p>

        <div className="av-config__bloco">
          <p className="av-config__rotulo">Quantos jogadores?</p>
          <div className="av-config__opcoes" role="radiogroup" aria-label="Quantidade de jogadores humanos">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={humanos === n} className={`av-config__opcao${humanos === n ? ' is-on' : ''}`} onClick={() => setHumanos(n)}>{n}</button>
            ))}
          </div>
          <ul className="av-config__vagas">
            {CORES.map((cor, i) => (
              <li key={cor} style={{ '--cor': cor }}>
                <img src={sprites[i]} alt="" />
                <strong>Jogador {i + 1}</strong>
                <small>{i < humanos ? 'Humano' : 'Bot'}</small>
              </li>
            ))}
          </ul>
          <p className="av-config__ajuda">{bots ? 'As vagas restantes são preenchidas por bots.' : 'Todas as vagas são de jogadores humanos.'}</p>
        </div>

        <div className="av-config__bloco">
          <p className="av-config__rotulo">Quantos turnos?</p>
          <div className="av-config__turnos">
            <button type="button" className="av-config__passo" aria-label="Menos um turno" onClick={() => somarTurnos(-1)} disabled={turnos <= TURNOS_MIN}>−</button>
            <output aria-live="polite"><b>{turnos}</b> turnos</output>
            <button type="button" className="av-config__passo" aria-label="Mais um turno" onClick={() => somarTurnos(1)} disabled={turnos >= TURNOS_MAX}>+</button>
          </div>
          <div className="av-config__atalhos">
            {ATALHOS_DE_TURNOS.map((n) => (
              <button key={n} type="button" className={turnos === n ? 'is-on' : ''} onClick={() => mudarTurnos(n)}>{n}</button>
            ))}
          </div>
          <p className="av-config__ajuda">Nos três últimos turnos dá para comprar até dois troféus de uma vez.</p>
        </div>

        <nav className="menu-actions" aria-label="Iniciar">
          <button className="menu-button menu-button--primary" type="button" onClick={() => onIniciar({ humanos, turnos })}>
            <span className="menu-button__index">▶</span>
            <span>Começar aventura</span>
            <span className="menu-button__arrow" aria-hidden="true">↗</span>
          </button>
        </nav>
        {onExit && (
          <button className="menu-back" type="button" onClick={onExit}>
            <span aria-hidden="true">←</span> Menu principal
          </button>
        )}
      </div>
    </main>
  );
}

export default function ModoAventura({ sprites, onExit }) {
  const [config, setConfig] = useState(null);

  if (config) {
    return (
      <Partida
        key={config.id}
        config={config}
        sprites={sprites}
        onNovaPartida={() => setConfig(null)}
        onMenu={onExit}
      />
    );
  }
  return <Configuracao sprites={sprites} onIniciar={(c) => setConfig({ ...c, id: Date.now() })} onExit={onExit} />;
}
