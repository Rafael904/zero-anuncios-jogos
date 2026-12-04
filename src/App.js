import { useState } from 'react';
import './App.css';
import MenuMiniJogos from './Minijogos';
import ModoAventura from './Modo aventura';
import jogador1 from './Personagens/Jogador1.png';
import jogador2 from './Personagens/Jogador2.png';
import jogador3 from './Personagens/Jogador3.png';
import jogador4 from './Personagens/Jogador4.png';

export const sprites = [jogador1, jogador2, jogador3, jogador4];

function App() {
  const [tela, setTela] = useState('inicio');

  if (tela === 'minijogos') {
    return (
      <MenuMiniJogos
        sprites={sprites}
        onExit={() => setTela('inicio')}
      />
    );
  }

  if (tela === 'aventura') {
    return (
      <ModoAventura
        sprites={sprites}
        onExit={() => setTela('inicio')}
      />
    );
  }

  return (
    <main className="menu-screen menu-screen--home" id="menuPrincipal">
      <div className="menu-home__copy">
        <p className="menu-kicker">Central de jogos</p>
        <h1 className="menu-title">Zero anuncios minigames</h1>
        <p className="menu-description">Escolha uma porta e entre na brincadeira.</p>
        <nav className="menu-actions" aria-label="Menu principal">
          <button className="menu-button menu-button--primary" type="button" onClick={() => setTela('minijogos')}>
            <span className="menu-button__index">01</span>
            <span>Minijogos</span>
            <span className="menu-button__arrow" aria-hidden="true">↗</span>
          </button>
          <button className="menu-button menu-button--primary" type="button" onClick={() => setTela('aventura')}>
            <span className="menu-button__index">02</span>
            <span>Modo aventura</span>
            <span className="menu-button__arrow" aria-hidden="true">↗</span>
          </button>
          <button className="menu-button" type="button" disabled>
            <span className="menu-button__index">03</span>
            <span>Configurações</span>
            <span className="menu-button__soon">Em breve</span>
          </button>
          <button className="menu-button" type="button" disabled>
            <span className="menu-button__index">04</span>
            <span>Créditos</span>
            <span className="menu-button__soon">Em breve</span>
          </button>
        </nav>
      </div>
      <div className="menu-home__art" aria-label="Personagens do jogo">
        <span className="menu-home__art-label">Sua equipe<br />está esperando</span>
        <div className="menu-characters">
          {sprites.map((sprite, index) => (
            <img key={sprite} src={sprite} alt={`Personagem ${index + 1}`} />
          ))}
        </div>
        <span className="menu-home__ground" aria-hidden="true" />
      </div>
    </main>
  );
}

export default App;
