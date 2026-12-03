import { useState } from 'react';
import MenuMiniJSolo from './Minijogos1v1';
import MenuMiniJDupla from './MinijogosDupla';

function MenuMiniJogos({ sprites, onExit }) {
  const [tela, setTela] = useState('menu');

  if (tela === '1v1') {
    return (
      <MenuMiniJSolo
        sprites={sprites}
        onExit={() => setTela('menu')}
      />
    );
  } else if (tela === 'dupla') {
    return (
      <MenuMiniJDupla
        sprites={sprites}
        onExit={() => setTela('menu')}
      />
    );
  }

  return (
    <main className="menu-screen menu-screen--selection">
      <div className="menu-selection__content">
        <p className="menu-kicker">Arcade <span>/</span> modos</p>
        <h1 className="menu-heading">Escolha seu<br /><span>modo de jogo.</span></h1>
        <p className="menu-description">Partidas rápidas, diversão sem fila.</p>
        <nav className="menu-actions" aria-label="Modos de jogo">
          <button className="menu-button menu-button--primary" type="button" onClick={() => setTela('1v1')}>
            <span className="menu-button__index">01</span>
            <span>Minijogos solo</span>
            <span className="menu-button__arrow" aria-hidden="true">↗</span>
          </button>
          <button className="menu-button menu-button--primary" type="button" onClick={() => setTela('dupla')}>
            <span className="menu-button__index">02</span>
            <span>Minijogos dupla</span>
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

export default MenuMiniJogos;