/**
 * CALCULAR — minigame de matemática em React (100% front-end)
 *
 * A cada rodada aparece uma conta fácil e 4 alternativas. Todos respondem ao mesmo tempo:
 *   1º a acertar = 5 pontos | 2º = 3 pontos | 3º = 2 pontos | 4º = 1 ponto
 * Quem erra fica sem pontuar naquela rodada (só vale uma tentativa por rodada).
 * Os humanos escolhidos no menu da categoria jogam; as vagas que sobrarem viram bots.
 * Não usa imagens próprias: só os sprites dos jogadores, no placar.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem). Fundo e margens são tratados sozinhos.
 *   onFinish – chamada quando o jogo acaba: { vencedor, indice, bot, empate, vencedores, rodadas, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const RODADAS = 10;        // quantas contas por partida
const TEMPO_RODADA = 10;   // segundos para responder cada conta
const REVELA = 2.4;        // segundos mostrando a resposta certa antes da próxima conta
const CONTAGEM = 3;        // segundos de contagem antes da primeira conta
const PONTOS = [5, 3, 2, 1]; // pontos de quem acertou em 1º, 2º, 3º e 4º lugar

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* Teclas: cada jogador usa 4 teclas, uma para cada alternativa (1ª, 2ª, 3ª e 4ª). e.code = tecla física */
const TECLAS = [
  { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3 },
  { ArrowLeft: 0, ArrowUp: 1, ArrowDown: 2, ArrowRight: 3 },
  { KeyH: 0, KeyJ: 1, KeyK: 2, KeyL: 3 },
  { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 },
];
const ROTULOS = [['A', 'S', 'D', 'F'], ['←', '↑', '↓', '→'], ['H', 'J', 'K', 'L'], ['1', '2', '3', '4']];

// Com 1 jogador, ele pode usar qualquer um dos 4 conjuntos de teclas
function mapaTeclas(n) {
  const mapa = {};
  TECLAS.slice(0, n).forEach((teclas, p) => {
    Object.entries(teclas).forEach(([k, opcao]) => { mapa[k] = [p, opcao]; });
  });
  if (n === 1) TECLAS.slice(1).forEach((teclas) => Object.entries(teclas).forEach(([k, opcao]) => { mapa[k] = [0, opcao]; }));
  return mapa;
}

/* ───────────── Contas ───────────── */
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const embaralhar = (v) => {
  for (let i = v.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [v[i], v[j]] = [v[j], v[i]];
  }
  return v;
};

// Conta fácil: soma até 20 + 20, subtração com resultado positivo (até 30) ou tabuada pequena (até 6 × 9)
function novaConta(anterior) {
  let conta;
  do {
    const tipo = ['+', '+', '-', '-', 'x'][rnd(0, 4)];
    let a;
    let b;
    let resposta;
    let dif = 1; // quanto mais difícil, mais tempo os bots demoram
    if (tipo === '+') { a = rnd(2, 20); b = rnd(2, 20); resposta = a + b; }
    else if (tipo === '-') { a = rnd(6, 30); b = rnd(1, a - 1); resposta = a - b; dif = 1.1; }
    else { a = rnd(2, 6); b = rnd(2, 9); resposta = a * b; dif = 1.5; }
    conta = { texto: `${a} ${tipo === 'x' ? '×' : tipo === '-' ? '−' : '+'} ${b}`, resposta, dif };
  } while (anterior && conta.texto === anterior.texto);
  // alternativas erradas "parecidas" com a certa (±1, ±2, ±3, ±10), sempre positivas e diferentes
  const erradas = embaralhar([1, -1, 2, -2, 3, -3, 10, -10].map((d) => conta.resposta + d).filter((v) => v > 0)).slice(0, 3);
  conta.opcoes = embaralhar([conta.resposta, ...erradas]);
  return conta;
}

/* ───────────── Partida ───────────── */
function criarPartida(humanos) {
  return {
    humanos, rodada: 0, fase: 'contagem', espera: CONTAGEM, contagem: CONTAGEM,
    t: 0, conta: null, acertos: 0, fim: false,
    jogadores: [0, 1, 2, 3].map((i) => ({
      i, bot: i >= humanos, pontos: 0, resp: null, ganhou: 0,
      ritmo: 0.8 + Math.random() * 0.45,    // bots mais rápidos ou mais lentos para pensar
      precisao: 0.84 + Math.random() * 0.1, // chance do bot acertar
      ia: null,
    })),
  };
}

function iniciarRodada(g) {
  g.rodada += 1;
  g.fase = 'pergunta';
  g.t = 0;
  g.acertos = 0;
  g.conta = novaConta(g.conta);
  const certa = g.conta.opcoes.indexOf(g.conta.resposta);
  g.jogadores.forEach((p) => {
    p.resp = null;
    p.ganhou = 0;
    if (p.bot) { // o bot "pensa" por um tempo e então escolhe (às vezes erra)
      const atraso = (1.5 + g.conta.dif * 0.9 + Math.random() * 2.8) * p.ritmo;
      const erradas = [0, 1, 2, 3].filter((k) => k !== certa);
      p.ia = { t: atraso, opcao: Math.random() < p.precisao ? certa : erradas[rnd(0, 2)] };
    }
  });
}

// Registra a resposta de um jogador (só vale a primeira de cada rodada). Devolve true se foi aceita.
function responder(g, i, opcao) {
  const p = g && g.jogadores[i];
  if (!p || g.fase !== 'pergunta' || p.resp || !(opcao >= 0 && opcao <= 3)) return false;
  const certo = g.conta.opcoes[opcao] === g.conta.resposta;
  p.resp = { opcao, certo, t: g.t, ordem: 0 };
  if (certo) {
    g.acertos += 1;
    p.resp.ordem = g.acertos;
    p.ganhou = PONTOS[g.acertos - 1];
    p.pontos += p.ganhou;
  }
  return true;
}

// Avança o jogo por dt segundos. A tela é redesenhada a cada quadro, então sempre devolve true.
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.fase === 'contagem') {
    g.espera -= dt;
    g.contagem = Math.max(0, Math.ceil(g.espera));
    if (g.espera <= 0) iniciarRodada(g);
    return true;
  }
  g.t += dt;
  if (g.fase === 'pergunta') {
    g.jogadores.forEach((p) => { if (p.bot && !p.resp && g.t >= p.ia.t) responder(g, p.i, p.ia.opcao); });
    if (g.t >= TEMPO_RODADA || g.jogadores.every((p) => p.resp)) { g.fase = 'resultado'; g.t = 0; }
  } else if (g.t >= REVELA) {
    if (g.rodada >= RODADAS) { g.fim = true; g.fase = 'fim'; } else iniciarRodada(g);
  }
  return true;
}

function resultado(g) {
  const ranking = g.jogadores
    .map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, pontos: p.pontos }))
    .sort((a, b) => b.pontos - a.pontos || a.indice - b.indice);
  ranking.forEach((r) => { r.posicao = 1 + ranking.filter((o) => o.pontos > r.pontos).length; });
  const vencedores = ranking.filter((r) => r.pontos === ranking[0].pontos);
  return {
    vencedor: vencedores.map((v) => v.nome).join(' e '),
    indice: vencedores[0].indice,
    bot: vencedores[0].bot,
    empate: vencedores.length > 1,
    vencedores: vencedores.map((v) => v.indice),
    rodadas: RODADAS,
    ranking,
  };
}
/* @fim-logica */

/* ───────────── Sprites: remove o fundo ligado às bordas e recorta o personagem ───────────── */
function prepararSprite(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(src);
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const dados = ctx.getImageData(0, 0, w, h);
        const px = dados.data;
        const ehFundo = (p) => {
          const r = px[p * 4];
          const gg = px[p * 4 + 1];
          const b = px[p * 4 + 2];
          return px[p * 4 + 3] < 20 || (r > 235 && gg > 235 && b > 235 && Math.max(r, gg, b) - Math.min(r, gg, b) < 16);
        };
        const marcado = new Uint8Array(w * h);
        const pilha = [];
        const semear = (p) => { if (!marcado[p] && ehFundo(p)) { marcado[p] = 1; pilha.push(p); } };
        for (let x = 0; x < w; x++) { semear(x); semear((h - 1) * w + x); }
        for (let y = 0; y < h; y++) { semear(y * w); semear(y * w + w - 1); }
        while (pilha.length) {
          const p = pilha.pop();
          px[p * 4 + 3] = 0;
          if (p % w > 0) semear(p - 1);
          if (p % w < w - 1) semear(p + 1);
          if (p >= w) semear(p - w);
          if (p < w * (h - 1)) semear(p + w);
        }
        let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
        for (let p = 0; p < w * h; p++) {
          if (px[p * 4 + 3] === 0) continue;
          const x = p % w;
          const y = Math.floor(p / w);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        if (x1 < 0) { resolve(src); return; }
        ctx.putImageData(dados, 0, 0);
        const sw = x1 - x0 + 1;
        const sh = y1 - y0 + 1;
        const esc = Math.min(1, 128 / sh);
        const saida = document.createElement('canvas');
        saida.width = Math.max(1, Math.round(sw * esc));
        saida.height = Math.max(1, Math.round(sh * esc));
        saida.getContext('2d').drawImage(cv, x0, y0, sw, sh, 0, 0, saida.width, saida.height);
        resolve(saida.toDataURL('image/png'));
      } catch (e) {
        resolve(src); // imagem de outra origem ou erro: usa a original
      }
    };
    img.src = src;
  });
}

function useSprites(sprites) {
  const [urls, setUrls] = useState([]);
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    Promise.all(sprites.slice(0, 4).map(prepararSprite)).then((u) => { if (vivo) setUrls(u); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return urls;
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`ca-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`ca-avatar ca-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
  );
}

function Fim({ g, urls, onDeNovo, onMenu, onExit }) {
  const r = resultado(g);
  const v = r.ranking[0];
  const p = PERSONAGENS[v.indice];
  let titulo = `${v.nome} venceu!`;
  if (r.empate) titulo = `Empate entre ${r.vencedor}!`;
  else if (v.bot) titulo = `${v.nome} (bot) venceu!`;
  else if (g.humanos === 1) titulo = 'Você venceu!';
  return (
    <div className="ca-fim" role="dialog" aria-modal="true" aria-label="Fim do jogo">
      <div className="ca-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="ca-titulo ca-titulo--fim">{titulo}</h2>
        <p className="ca-sub">{v.pontos} pontos em {RODADAS} contas</p>
        <ol className="ca-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.pontos} pts</small>
            </li>
          ))}
        </ol>
        <div className="ca-acoes">
          <button type="button" className="ca-btn ca-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="ca-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="ca-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function Calcular({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado do jogo (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const urls = useSprites(sprites);

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };
  const escolher = (i, opcao) => { if (responder(jogo.current, i, opcao)) redesenhar(); };

  // Laço principal: contagem, tempo da rodada, bots e fim do jogo
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.1, (agora - ultimo) / 1000);
      ultimo = agora;
      if (avancar(g, dt)) redesenhar();
      if (g.fim) {
        setFase('fim');
        if (aoFinalizar.current) aoFinalizar.current(resultado(g));
        return;
      }
      raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, [fase]);

  // Teclado (PC)
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    const mapa = mapaTeclas(jogo.current.humanos);
    const tecla = (e) => {
      const alvo = mapa[e.code];
      if (!alvo) return;
      e.preventDefault();
      if (!e.repeat && responder(jogo.current, alvo[0], alvo[1])) redesenhar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  const g = jogo.current;
  const resolvendo = g.fase === 'resultado' || g.fase === 'fim';
  const restante = g.fase === 'pergunta' ? Math.max(0, TEMPO_RODADA - g.t) : 0;
  return (
    <div className="ca">
      <div className="ca-jogo">
        <header className="ca-hud">
          <button type="button" className="ca-btn ca-btn--mini" onClick={voltar}>Menu</button>
          <span className="ca-rodada">Conta {Math.max(1, g.rodada)}/{RODADAS}</span>
          <div className="ca-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className="ca-card" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="ca-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span key={p.pontos} className="ca-pontos">{p.pontos}</span>
                <small className={`ca-status${p.resp ? (p.resp.certo ? ' certo' : ' errou') : ''}`}>
                  {p.resp ? (p.resp.certo ? `+${p.ganhou}` : 'errou') : (g.fase === 'pergunta' ? 'pensando…' : '')}
                </small>
              </div>
            ))}
          </div>
        </header>

        <section className="ca-conta" aria-live="polite">
          {g.fase === 'contagem' ? (
            <>
              <p className="ca-prepare">Prepare-se!</p>
              <p key={g.contagem} className="ca-numero">{g.contagem}</p>
            </>
          ) : (
            <>
              <p className="ca-expr">
                {g.conta.texto} = <span className={resolvendo ? 'ca-resp' : 'ca-interr'}>{resolvendo ? g.conta.resposta : '?'}</span>
              </p>
              <div className="ca-barra" aria-hidden="true">
                <i style={{ width: `${(restante / TEMPO_RODADA) * 100}%` }} className={restante <= 3 && g.fase === 'pergunta' ? 'urgente' : ''} />
              </div>
              <p className="ca-regra">
                1º a acertar {PONTOS[0]} pts · 2º {PONTOS[1]} · 3º {PONTOS[2]} · 4º {PONTOS[3]}
                {g.fase === 'pergunta' && <> · <b>{Math.ceil(restante)}s</b></>}
              </p>
            </>
          )}
        </section>

        <div className="ca-paineis" data-n={g.humanos}>
          {g.jogadores.filter((p) => !p.bot).map((p) => {
            const aberto = g.fase === 'pergunta' && !p.resp;
            const rotulos = g.humanos === 1 ? ROTULOS[0] : ROTULOS[p.i];
            return (
              <div key={p.i} className="ca-painel" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <div className="ca-painel__topo">
                  <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                  <b>J{p.i + 1}</b>
                </div>
                <div className="ca-opcoes">
                  {[0, 1, 2, 3].map((k) => {
                    const valor = g.conta && g.conta.opcoes[k];
                    let estado = '';
                    if (resolvendo && valor === g.conta.resposta) estado = ' certa';
                    else if (p.resp && p.resp.opcao === k) estado = p.resp.certo ? ' certa' : ' errada';
                    return (
                      <button
                        key={k}
                        type="button"
                        className={`ca-op${estado}${p.resp && p.resp.opcao === k ? ' escolhida' : ''}`}
                        disabled={!aberto}
                        onClick={() => escolher(p.i, k)}
                      >
                        <span className="ca-op__valor">{valor === undefined ? '' : valor}</span>
                        <kbd className="ca-op__tecla">{rotulos[k]}</kbd>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {g.humanos === 1 && <p className="ca-dica">Também vale ← ↑ ↓ →, H J K L ou 1 2 3 4</p>}
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={voltar} onExit={onExit} />
      )}
    </div>
  );
}
