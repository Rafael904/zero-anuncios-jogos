/**
 * Todos correm para a estrela no centro. De 1 a 4 jogadores no mesmo aparelho;
 * as vagas que sobrarem são preenchidas por bots.
 *
 * Uso:
 *   import Labirinto from './Labirinto';
 *   <Labirinto
 *     sprites={[fones, bone, jaqueta, cacheado]}
 *     onFinish={(resultado) => console.log(resultado)}
 *     onExit={() => voltarAoMenu()}
 *   />
 *
 * Props (todas opcionais):
 *   sprites  – 4 imagens, uma por personagem (Fones, Boné, Jaqueta, Cacheado).
 *              Fundo branco/transparente e margens são tratados automaticamente.
 *              Sem sprites, cada jogador aparece como uma bolinha colorida.
 *   onFinish – chamada quando alguém chega ao centro: { vencedor, indice, bot, tempo, ranking }
 *   onExit   – se existir, mostra o botão "Voltar" para o seu menu principal.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './Labirinto.css';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const TAM = 17;        // células por lado — use número ÍMPAR (o centro precisa ser uma célula)
const MS_HUMANO = 160; // ms entre passos de quem segura a direção (menor = mais rápido)
const MS_BOT = 300;    // ms entre passos dos bots (maior = bots mais lentos)
const ERRO_BOT = 0.25; // chance de o bot escolher uma bifurcação ao acaso em vez da mais próxima do centro
const CONTAGEM = 3;    // segundos da contagem regressiva

const PERSONAGENS = [
  { nome: 'Fones', cor: '#18b7ff' },
  { nome: 'Boné', cor: '#ff4d4d' },
  { nome: 'Jaqueta', cor: '#ffb020' },
  { nome: 'Cacheado', cor: '#a66bff' },
];

// Teclas de cada jogador (e.code = tecla física, funciona em qualquer layout)
const TECLAS = [
  { KeyW: 'up', KeyD: 'right', KeyS: 'down', KeyA: 'left' },
  { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' },
  { KeyI: 'up', KeyL: 'right', KeyK: 'down', KeyJ: 'left' },
  { KeyT: 'up', KeyH: 'right', KeyG: 'down', KeyF: 'left' },
];
const DICA_TECLAS = ['WASD', 'Setas', 'IJKL', 'TFGH'];

/* ───────────── Labirinto ───────────── */
const C = (TAM - 1) / 2; // coordenada do centro
const CANTOS = [[0, 0], [TAM - 1, 0], [0, TAM - 1], [TAM - 1, TAM - 1]]; // largada dos jogadores 1..4

// bit = lado aberto da célula; oposto = bit do mesmo muro visto da célula vizinha
const DIRS = {
  up: { dx: 0, dy: -1, bit: 1, oposto: 4 },
  right: { dx: 1, dy: 0, bit: 2, oposto: 8 },
  down: { dx: 0, dy: 1, bit: 4, oposto: 1 },
  left: { dx: -1, dy: 0, bit: 8, oposto: 2 },
};
const NOMES_DIR = Object.keys(DIRS);
const idx = (x, y) => y * TAM + x;

// Gera um labirinto perfeito ("growing tree": corredores longos com algumas ramificações)
function gerar() {
  const abertas = new Uint8Array(TAM * TAM);
  const visto = new Uint8Array(TAM * TAM);
  const lista = [0];
  visto[0] = 1;
  while (lista.length) {
    const i = Math.random() < 0.95 ? lista.length - 1 : Math.floor(Math.random() * lista.length);
    const c = lista[i];
    const x = c % TAM;
    const y = Math.floor(c / TAM);
    const livres = NOMES_DIR.filter((n) => {
      const nx = x + DIRS[n].dx;
      const ny = y + DIRS[n].dy;
      return nx >= 0 && ny >= 0 && nx < TAM && ny < TAM && !visto[idx(nx, ny)];
    });
    if (!livres.length) {
      lista.splice(i, 1);
      continue;
    }
    const d = DIRS[livres[Math.floor(Math.random() * livres.length)]];
    const n = idx(x + d.dx, y + d.dy);
    abertas[c] |= d.bit;
    abertas[n] |= d.oposto;
    visto[n] = 1;
    lista.push(n);
  }
  // Sala 3×3 aberta no centro: o objetivo fica acessível por vários lados
  for (let y = C - 1; y <= C + 1; y++) {
    for (let x = C - 1; x <= C + 1; x++) {
      if (x < C + 1) { abertas[idx(x, y)] |= DIRS.right.bit; abertas[idx(x + 1, y)] |= DIRS.left.bit; }
      if (y < C + 1) { abertas[idx(x, y)] |= DIRS.down.bit; abertas[idx(x, y + 1)] |= DIRS.up.bit; }
    }
  }
  return abertas;
}

// Passos até o centro a partir de cada célula (busca em largura)
function distancias(abertas) {
  const dist = new Int16Array(TAM * TAM).fill(-1);
  const fila = [idx(C, C)];
  dist[fila[0]] = 0;
  for (let k = 0; k < fila.length; k++) {
    const c = fila[k];
    const x = c % TAM;
    const y = Math.floor(c / TAM);
    for (const nome of NOMES_DIR) {
      const d = DIRS[nome];
      if (!(abertas[c] & d.bit)) continue;
      const n = idx(x + d.dx, y + d.dy);
      if (dist[n] < 0) { dist[n] = dist[c] + 1; fila.push(n); }
    }
  }
  return dist;
}

// Desenha cada muro uma única vez (topo e esquerda de cada célula + borda de baixo/direita)
function caminhoParedes(abertas) {
  let d = '';
  for (let y = 0; y < TAM; y++) {
    for (let x = 0; x < TAM; x++) {
      const a = abertas[idx(x, y)];
      if (!(a & DIRS.up.bit)) d += `M${x} ${y}h1`;
      if (!(a & DIRS.left.bit)) d += `M${x} ${y}v1`;
      if (x === TAM - 1) d += `M${x + 1} ${y}v1`;
      if (y === TAM - 1) d += `M${x} ${y + 1}h1`;
    }
  }
  return d;
}

// Sorteia vários labirintos e fica com o melhor: caminhos longos (partida emocionante) e
// os 4 cantos a distâncias parecidas do centro (largada justa)
function criarLabirinto() {
  let melhor = null;
  let nota = -Infinity;
  for (let t = 0; t < 250; t++) {
    const abertas = gerar();
    const dist = distancias(abertas);
    const ds = CANTOS.map(([x, y]) => dist[idx(x, y)]);
    const n = Math.min(...ds) - 2 * (Math.max(...ds) - Math.min(...ds));
    if (n > nota) { nota = n; melhor = { abertas, dist }; }
  }
  melhor.paredes = caminhoParedes(melhor.abertas);
  return melhor;
}

/* ───────────── Bots ───────────── */
// Explora como uma pessoa: segue em frente, prefere bifurcações que se aproximam do centro
// e, em beco sem saída, volta pelo caminho que fez. Não conhece o mapa, então dá para vencer.
function passoBot(lab, j) {
  const c = idx(j.x, j.y);
  j.visitadas.add(c);
  const livres = NOMES_DIR.map((n) => DIRS[n]).filter(
    (d) => (lab.abertas[c] & d.bit) && !j.visitadas.has(idx(j.x + d.dx, j.y + d.dy))
  );
  if (livres.length) {
    const perto = (d) => Math.abs(j.x + d.dx - C) + Math.abs(j.y + d.dy - C);
    const d = Math.random() < ERRO_BOT
      ? livres[Math.floor(Math.random() * livres.length)]
      : livres.reduce((a, b) => (perto(b) < perto(a) ? b : a));
    j.pilha.push(c);
    j.x += d.dx;
    j.y += d.dy;
  } else if (j.pilha.length) {
    const v = j.pilha.pop();
    j.x = v % TAM;
    j.y = Math.floor(v / TAM);
  }
}

/* ───────────── Partida ───────────── */
function novoJogo(humanos) {
  return {
    lab: criarLabirinto(),
    humanos,
    inicio: performance.now() + CONTAGEM * 1000,
    contagem: CONTAGEM,
    segundos: 0,
    tempo: 0,
    vencedor: null,
    jogadores: CANTOS.map(([x, y], i) => ({
      x,
      y,
      bot: i >= humanos, // vagas que sobram viram bots
      proximo: 0,
      pressionadas: [], // direções seguradas (a última é a mais recente)
      pendente: null,   // toque rápido: garante o passo mesmo se soltar antes do próximo quadro
      visitadas: new Set(),
      pilha: [],
    })),
  };
}

function pressionar(g, i, dir) {
  const j = g && g.jogadores[i];
  if (!j || j.bot) return;
  j.pressionadas = [...j.pressionadas.filter((d) => d !== dir), dir];
  if (performance.now() >= g.inicio) {
    j.pendente = dir;
    j.proximo = 0;
  }
}

function soltar(g, i, dir) {
  const j = g && g.jogadores[i];
  if (j) j.pressionadas = j.pressionadas.filter((d) => d !== dir);
}

// Avança a partida até o instante "agora". Devolve true se algo mudou na tela.
function avancar(g, agora) {
  if (agora < g.inicio) {
    const c = Math.ceil((g.inicio - agora) / 1000);
    const mudou = c !== g.contagem;
    g.contagem = c;
    return mudou;
  }
  let mudou = g.contagem !== 0;
  g.contagem = 0;
  const s = Math.floor((agora - g.inicio) / 1000);
  if (s !== g.segundos) { g.segundos = s; mudou = true; }

  g.jogadores.forEach((j, i) => {
    if (g.vencedor !== null || agora < j.proximo) return;
    if (j.bot) {
      passoBot(g.lab, j);
      j.proximo = agora + MS_BOT * (0.8 + Math.random() * 0.4);
      mudou = true;
    } else {
      const dir = j.pendente || j.pressionadas[j.pressionadas.length - 1];
      j.pendente = null;
      if (!dir) return;
      const d = DIRS[dir];
      if (g.lab.abertas[idx(j.x, j.y)] & d.bit) { j.x += d.dx; j.y += d.dy; mudou = true; }
      j.proximo = agora + MS_HUMANO;
    }
    if (j.x === C && j.y === C) { g.vencedor = i; g.tempo = agora - g.inicio; }
  });
  return mudou;
}

function resultado(g) {
  const ranking = g.jogadores
    .map((j, i) => ({ indice: i, nome: PERSONAGENS[i].nome, bot: j.bot, falta: g.lab.dist[idx(j.x, j.y)] }))
    .sort((a, b) => a.falta - b.falta);
  const v = ranking[0];
  return { vencedor: v.nome, indice: v.indice, bot: v.bot, tempo: g.tempo, ranking };
}

// Com 1 jogador, ele usa WASD e também as setas
function mapaTeclas(n) {
  const mapa = {};
  TECLAS.slice(0, n).forEach((teclas, p) => {
    Object.entries(teclas).forEach(([k, d]) => { mapa[k] = [p, d]; });
  });
  if (n === 1) Object.entries(TECLAS[1]).forEach(([k, d]) => { mapa[k] = [0, d]; });
  return mapa;
}

const dicaTeclas = (i, n) => (n === 1 ? 'WASD ou setas' : DICA_TECLAS[i]);
const formatar = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
        const fundo = (p) => px[p * 4 + 3] < 20 || (px[p * 4] > 235 && px[p * 4 + 1] > 235 && px[p * 4 + 2] > 235);
        const marcado = new Uint8Array(w * h);
        const pilha = [];
        const semear = (p) => { if (!marcado[p] && fundo(p)) { marcado[p] = 1; pilha.push(p); } };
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
        const esc = Math.min(1, 96 / sh);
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
  const [imgs, setImgs] = useState([]);
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    Promise.all(sprites.slice(0, 4).map(prepararSprite)).then((r) => { if (vivo) setImgs(r); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return imgs;
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`lab-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`lab-avatar lab-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome[0]}</span>
  );
}

// Direcional de toque: arraste o dedo para mudar de direção, segure para continuar andando
function Direcional({ numero, cor, onPressionar, onSoltar }) {
  const ref = useRef(null);
  const atual = useRef(null);
  const [ativa, setAtiva] = useState(null);

  const mudar = (d) => {
    if (d === atual.current) return;
    if (atual.current) onSoltar(atual.current);
    atual.current = d;
    setAtiva(d);
    if (d) onPressionar(d);
  };
  const direcao = (e) => {
    const r = ref.current.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return null; // zona morta no centro
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  };
  const parar = () => mudar(null);

  return (
    <div
      ref={ref}
      className={`lab-pad lab-pad--j${numero}`}
      style={{ '--cor': cor }}
      role="group"
      aria-label={`Direcional do jogador ${numero}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); mudar(direcao(e)); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) mudar(direcao(e)); }}
      onPointerUp={parar}
      onPointerCancel={parar}
      onLostPointerCapture={parar}
      onContextMenu={(e) => e.preventDefault()}
    >
      {NOMES_DIR.map((d) => <i key={d} className={`lab-seta lab-seta--${d}${ativa === d ? ' on' : ''}`} />)}
      <span className="lab-pad__id">J{numero}</span>
    </div>
  );
}

function Tabuleiro({ g, imgs }) {
  return (
    <div className="lab-tabuleiro">
      <div className="lab-grade" style={{ '--tam': TAM, '--c': C }}>
        {CANTOS.map(([x, y], i) => (
          <span key={i} className="lab-inicio" style={{ '--x': x, '--y': y, '--cor': PERSONAGENS[i].cor }} />
        ))}
        <span className="lab-sala" />
        <svg className="lab-paredes" viewBox={`0 0 ${TAM} ${TAM}`} aria-hidden="true">
          <path d={g.lab.paredes} />
        </svg>
        <span className="lab-meta" />
        {g.jogadores.map((j, i) => (
          <div
            key={i}
            className="lab-peca"
            style={{
              '--x': j.x,
              '--y': j.y,
              '--cor': PERSONAGENS[i].cor,
              '--passo': (j.bot ? MS_BOT : MS_HUMANO) * 0.9,
              zIndex: j.y + 2,
            }}
          >
            <span className="lab-base" />
            <Avatar img={imgs[i]} p={PERSONAGENS[i]} className="lab-sprite" />
          </div>
        ))}
        {g.contagem > 0 && <div key={g.contagem} className="lab-contagem">{g.contagem}</div>}
      </div>
    </div>
  );
}

function Fim({ g, imgs, onDeNovo, onMenu, onExit }) {
  const r = resultado(g);
  const v = r.ranking[0];
  const p = PERSONAGENS[v.indice];
  let titulo = `Jogador ${v.indice + 1} venceu!`;
  if (v.bot) titulo = `${v.nome} (bot) venceu!`;
  else if (g.humanos === 1) titulo = 'Você venceu!';
  return (
    <div className="lab-fim" role="dialog" aria-modal="true" aria-label="Fim da partida">
      <div className="lab-card lab-vencedor" style={{ '--cor': p.cor }}>
        <Avatar img={imgs[v.indice]} p={p} />
        <h2 className="lab-titulo lab-titulo--fim">{titulo}</h2>
        <p className="lab-sub">Tempo: {(r.tempo / 1000).toFixed(1).replace('.', ',')} s</p>
        <ol className="lab-rank">
          {r.ranking.map((x, pos) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{pos + 1}º</b>
              <Avatar img={imgs[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.falta === 0 ? 'chegou!' : `a ${x.falta} ${x.falta === 1 ? 'passo' : 'passos'}`}</small>
            </li>
          ))}
        </ol>
        <div className="lab-acoes">
          <button type="button" className="lab-btn lab-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="lab-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="lab-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function Labirinto({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // Se "humanos" (1 a 4) vier de fora, a quantidade já foi escolhida: o menu interno não aparece
  // e a partida começa direto, com bots nas vagas restantes. Sem essa prop, o menu continua como antes.
  const fixo = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 0;
  const [fase, setFase] = useState(fixo ? 'jogando' : 'menu'); // menu | jogando | fim
  const [humanos, setHumanos] = useState(fixo || 1);
  const [, redesenhar] = useReducer((n) => n + 1, 0);
  const jogo = useRef(null); // estado da partida (muda a cada passo, por isso fica fora do useState)
  if (fixo && !jogo.current) jogo.current = novoJogo(fixo);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const imgs = useSprites(sprites);

  const iniciar = () => {
    jogo.current = novoJogo(humanos);
    setFase('jogando');
  };

  // Laço principal: contagem, bots, movimento dos jogadores e vitória
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    let raf;
    const quadro = (agora) => {
      const g = jogo.current;
      if (avancar(g, agora)) redesenhar();
      if (g.vencedor !== null) {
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
      if (e.type === 'keyup') soltar(jogo.current, alvo[0], alvo[1]);
      else if (!e.repeat) pressionar(jogo.current, alvo[0], alvo[1]);
    };
    const limpar = () => jogo.current.jogadores.forEach((j) => { j.pressionadas = []; });
    window.addEventListener('keydown', tecla);
    window.addEventListener('keyup', tecla);
    window.addEventListener('blur', limpar);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('keyup', tecla);
      window.removeEventListener('blur', limpar);
    };
  }, [fase]);

  if (fase === 'menu') {
    return (
      <div className="lab">
        <h1 className="lab-titulo">Labirinto</h1>
        <p className="lab-sub">Seja o primeiro a chegar ao <b>centro</b>!</p>
        <div className="lab-card">
          <p className="lab-rotulo">Quantos jogadores?</p>
          <div className="lab-qtd" role="radiogroup" aria-label="Número de jogadores">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={humanos === n}
                className={`lab-btn${humanos === n ? ' is-on' : ''}`}
                onClick={() => setHumanos(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <ul className="lab-slots">
            {PERSONAGENS.map((p, i) => (
              <li key={p.nome} className="lab-slot" style={{ '--cor': p.cor }}>
                <Avatar img={imgs[i]} p={p} />
                <strong>{p.nome}</strong>
                <span className="lab-slot__papel">{i < humanos ? `J${i + 1}` : 'Bot'}</span>
                {i < humanos && <span className="lab-teclas">{dicaTeclas(i, humanos)}</span>}
              </li>
            ))}
          </ul>
          <p className="lab-ajuda">
            {humanos < 4 ? 'As vagas livres são preenchidas por bots. ' : ''}
            <span className="lab-so-toque">Cada jogador usa o direcional na tela.</span>
          </p>
          <button type="button" className="lab-btn lab-btn--jogar" onClick={iniciar}>Jogar</button>
        </div>
        {onExit && <button type="button" className="lab-link" onClick={onExit}>← Voltar</button>}
      </div>
    );
  }

  const g = jogo.current;
  return (
    <div className="lab">
      <div className="lab-jogo">
        <header className="lab-hud">
          <button type="button" className="lab-btn lab-btn--mini" onClick={() => setFase('menu')}>Menu</button>
          <span className="lab-tempo">{formatar(g.segundos)}</span>
          <div className="lab-chips">
            {g.jogadores.map((j, i) => (
              <span key={i} className="lab-chip" style={{ '--cor': PERSONAGENS[i].cor }}>
                <Avatar img={imgs[i]} p={PERSONAGENS[i]} />
                <b>{j.bot ? 'Bot' : `J${i + 1}`}</b>
                <span className="lab-chip__nome">{PERSONAGENS[i].nome}</span>
              </span>
            ))}
          </div>
        </header>

        <Tabuleiro g={g} imgs={imgs} />

        <div className="lab-pads" style={{ '--n': g.humanos }}>
          {g.jogadores.map((j, i) => !j.bot && (
            <Direcional
              key={i}
              numero={i + 1}
              cor={PERSONAGENS[i].cor}
              onPressionar={(d) => pressionar(jogo.current, i, d)}
              onSoltar={(d) => soltar(jogo.current, i, d)}
            />
          ))}
        </div>
      </div>

      {fase === 'fim' && (
        <Fim g={g} imgs={imgs} onDeNovo={iniciar} onMenu={() => setFase('menu')} onExit={onExit} />
      )}
    </div>
  );
}
