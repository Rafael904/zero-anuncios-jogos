/**
 * GUERRA DE TINTA — minigame de pintura em React (100% front-end)
 *
 * Os 4 jogadores correm por uma arena quadriculada e pintam o chão com a própria cor.
 * Passar por cima de um quadrado já pintado rouba a cor dele! De vez em quando aparecem itens:
 *   balde de tinta = pinta uma área enorme em volta de quem pegou  |  raio = turbo de velocidade por alguns segundos
 * Passados 60 segundos, vence quem dominar mais quadrados.
 * Os humanos escolhidos no menu da categoria jogam; as vagas que sobrarem viram bots.
 * Não usa imagens próprias: o chão, os itens e os efeitos são desenhados por código.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem). Fundo e margens são tratados sozinhos.
 *   onFinish – chamada quando a partida acaba: { vencedor, indice, bot, empate, vencedores, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const TEMPO = 60;          // duração da partida (s)
const CONTAGEM = 3;        // segundos de contagem antes de começar
const VEL = 330;           // velocidade dos jogadores (unidades do mundo por segundo)
const TURBO_MULT = 1.45;   // quanto o raio acelera
const TURBO_DUR = 4;       // segundos de turbo
const BALDE_RAIO = 3.3;    // alcance do balde, em quadrados
const ITEM_INTERVALO = [5, 8]; // a cada quantos segundos (entre min e max) pode surgir um item novo
const ITENS_MAX = 3;       // máximo de itens na arena ao mesmo tempo

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* ───────────── Arena ───────────── */
const COLS = 25;
const ROWS = 17;
const TILE = 80;                // tamanho de cada quadrado no mundo
const LARGURA = COLS * TILE;    // 2000
const ALTURA = ROWS * TILE;     // 1360
const RAIO = 34;                // corpo do jogador
const RAIO_TINTA = 56;          // até onde a tinta de quem anda alcança
// Paredes: [coluna, linha, largura, altura] em quadrados
const PAREDES = [[5, 4, 2, 2], [18, 4, 2, 2], [5, 11, 2, 2], [18, 11, 2, 2], [11, 7, 3, 3]];
const INICIO = [[2, 2], [22, 2], [2, 14], [22, 14]]; // o quadrado de cada canto
const PAREDE = 255;

/* Teclas: cada jogador usa 4 teclas de direção. e.code = tecla física */
const TECLAS = [
  { KeyA: 'esq', KeyD: 'dir', KeyW: 'cima', KeyS: 'baixo' },
  { ArrowLeft: 'esq', ArrowRight: 'dir', ArrowUp: 'cima', ArrowDown: 'baixo' },
  { KeyJ: 'esq', KeyL: 'dir', KeyI: 'cima', KeyK: 'baixo' },
  { KeyF: 'esq', KeyH: 'dir', KeyT: 'cima', KeyG: 'baixo', Numpad4: 'esq', Numpad6: 'dir', Numpad8: 'cima', Numpad5: 'baixo' },
];
const DICAS = ['WASD', 'Setas', 'IJKL', 'TFGH'];
const DICA_SOLO = 'WASD ou setas';

// Com 1 jogador, ele usa WASD e também as setas
function mapaTeclas(n) {
  const mapa = {};
  TECLAS.slice(0, n).forEach((teclas, p) => {
    Object.entries(teclas).forEach(([k, acao]) => { mapa[k] = [p, acao]; });
  });
  if (n === 1) Object.entries(TECLAS[1]).forEach(([k, acao]) => { mapa[k] = [0, acao]; });
  return mapa;
}

/* ───────────── Partida ───────────── */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const idx = (c, r) => r * COLS + c;
const centroX = (c) => c * TILE + TILE / 2;
const centroY = (r) => r * TILE + TILE / 2;

function criarPartida(humanos) {
  const dono = new Uint8Array(COLS * ROWS); // 0 = livre | 1..4 = jogador | PAREDE
  PAREDES.forEach(([c, r, w, h]) => {
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) dono[idx(x, y)] = PAREDE;
  });
  return {
    humanos, relogio: 0, espera: CONTAGEM, contagem: CONTAGEM, restante: TEMPO, fim: false,
    dono, pintadoEm: new Float32Array(COLS * ROWS).fill(-9), contagemTiles: [0, 0, 0, 0],
    itens: [], proxItem: 2.5, efeitos: [],
    jogadores: INICIO.map(([c, r], i) => ({
      i, bot: i >= humanos, x: centroX(c), y: centroY(r), vx: 0, vy: 0, dir: i % 2 === 0 ? 1 : -1,
      turbo: 0, fator: 0.93 + Math.random() * 0.05, // bots são um pouco mais lentos que os humanos
      ent: { esq: false, dir: false, cima: false, baixo: false, ax: 0, ay: 0 },
      ia: { t: 0, tr: 0, alvo: -1, dx: 0, dy: 0 },
    })),
  };
}

// Teclado: acao = 'esq' | 'dir' | 'cima' | 'baixo'
function comando(g, i, acao, ativo) {
  const p = g && g.jogadores[i];
  if (p && !p.bot) p.ent[acao] = ativo;
}

// Direcional de toque: vetor (ax, ay) entre -1 e 1 (a força define a velocidade)
function analogico(g, i, ax, ay) {
  const p = g && g.jogadores[i];
  if (p && !p.bot) { p.ent.ax = ax; p.ent.ay = ay; }
}

// Pinta um quadrado com a cor do jogador i (rouba a cor de quem estava). Devolve true se mudou.
function pintar(g, id, i) {
  const antes = g.dono[id];
  if (antes === PAREDE || antes === i + 1) return false;
  if (antes > 0) g.contagemTiles[antes - 1] -= 1;
  g.dono[id] = i + 1;
  g.contagemTiles[i] += 1;
  g.pintadoEm[id] = g.relogio;
  return true;
}

// Quadrados que a tinta de quem está em (x, y) alcança
function pintarEmVolta(g, p) {
  const c0 = Math.floor(p.x / TILE);
  const r0 = Math.floor(p.y / TILE);
  let mudou = false;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const d = Math.hypot(centroX(c) - p.x, centroY(r) - p.y);
      if (d < RAIO_TINTA + (c === c0 && r === r0 ? 999 : 0)) mudou = pintar(g, idx(c, r), p.i) || mudou;
    }
  }
  return mudou;
}

function balde(g, p) {
  const c0 = Math.floor(p.x / TILE);
  const r0 = Math.floor(p.y / TILE);
  const R = Math.ceil(BALDE_RAIO);
  for (let r = r0 - R; r <= r0 + R; r++) {
    for (let c = c0 - R; c <= c0 + R; c++) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      if (Math.hypot(c - c0, r - r0) <= BALDE_RAIO) pintar(g, idx(c, r), p.i);
    }
  }
  g.efeitos.push({ tipo: 'balde', x: p.x, y: p.y, t: 0, dur: 0.7, cor: PERSONAGENS[p.i].cor });
}

function novoItem(g) {
  for (let t = 0; t < 40; t++) {
    const c = 1 + Math.floor(Math.random() * (COLS - 2));
    const r = 1 + Math.floor(Math.random() * (ROWS - 2));
    if (g.dono[idx(c, r)] === PAREDE) continue;
    if (g.itens.some((it) => it.c === c && it.r === r)) continue;
    if (g.jogadores.some((p) => Math.hypot(p.x - centroX(c), p.y - centroY(r)) < 220)) continue;
    return { tipo: Math.random() < 0.6 ? 'balde' : 'turbo', c, r, x: centroX(c), y: centroY(r), t0: g.relogio };
  }
  return null;
}

/* ───────────── Bots ───────────── */
// Busca em largura a partir do quadrado do bot (as paredes bloqueiam): devolve distâncias e de onde cada quadrado foi alcançado
function distancias(g, c0, r0) {
  const dist = new Int16Array(COLS * ROWS).fill(-1);
  const de = new Int16Array(COLS * ROWS).fill(-1);
  const fila = [idx(c0, r0)];
  dist[fila[0]] = 0;
  for (let k = 0; k < fila.length; k++) {
    const cur = fila[k];
    const c = cur % COLS;
    const r = Math.floor(cur / COLS);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) return;
      const n = idx(nc, nr);
      if (dist[n] >= 0 || g.dono[n] === PAREDE) return;
      dist[n] = dist[cur] + 1;
      de[n] = cur;
      fila.push(n);
    });
  }
  return { dist, de };
}

// Escolhe o quadrado mais "valioso" (de outro jogador ou livre, perto, ou um item) e anda até lá desviando das paredes.
// O alvo muda de vez em quando; o caminho até ele é refeito várias vezes por segundo enquanto o bot anda.
function pensar(g, p, dt) {
  const a = p.ia;
  a.t -= dt;
  a.tr -= dt;
  if (a.tr > 0) return; // segue na direção já calculada
  a.tr = 0.1 + Math.random() * 0.05;
  const c0 = clamp(Math.floor(p.x / TILE), 0, COLS - 1);
  const r0 = clamp(Math.floor(p.y / TILE), 0, ROWS - 1);
  const aqui = idx(c0, r0);
  const { dist, de } = distancias(g, c0, r0);
  const itemNoAlvo = g.itens.some((it) => idx(it.c, it.r) === a.alvo);
  const alvoRuim = a.alvo < 0 || a.alvo === aqui || dist[a.alvo] < 0 || (g.dono[a.alvo] === p.i + 1 && !itemNoAlvo);
  if (alvoRuim || a.t <= 0) {
    a.t = 1.2 + Math.random() * 0.6;
    let melhor = -1;
    let ms = -Infinity;
    for (let id = 0; id < COLS * ROWS; id++) {
      if (dist[id] <= 0) continue;
      const o = g.dono[id];
      if (o === PAREDE || o === p.i + 1) continue;
      let valor = o === 0 ? 1.2 : 1.6; // tirar a cor de um rival vale mais que um quadrado livre
      const c = id % COLS;
      const r = Math.floor(id / COLS);
      const meu = Math.hypot(p.x - centroX(c), p.y - centroY(r));
      if (g.jogadores.some((q) => q !== p && Math.hypot(q.x - centroX(c), q.y - centroY(r)) < meu * 0.7)) valor *= 0.6; // outro chega antes
      const s = valor / (dist[id] + 2) + Math.random() * 0.03;
      if (s > ms) { ms = s; melhor = id; }
    }
    for (const it of g.itens) { // itens valem mais que um quadrado comum
      const id = idx(it.c, it.r);
      if (dist[id] <= 0) continue;
      const s = (it.tipo === 'balde' ? 14 : 6) / (dist[id] + 2);
      if (s > ms) { ms = s; melhor = id; }
    }
    a.alvo = melhor;
  }
  a.dx = 0;
  a.dy = 0;
  if (a.alvo >= 0 && dist[a.alvo] > 0) {
    let passo = a.alvo;
    while (de[passo] >= 0 && de[passo] !== aqui) passo = de[passo]; // volta pelo caminho até o 1º quadrado depois do atual
    const tx = centroX(passo % COLS) - p.x;
    const ty = centroY(Math.floor(passo / COLS)) - p.y;
    const d = Math.hypot(tx, ty) || 1;
    a.dx = tx / d;
    a.dy = ty / d;
  }
}

/* ───────────── Simulação ───────────── */
function mover(g, p, mx, my, dt) {
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  const v = VEL * (p.bot ? p.fator : 1) * (p.turbo > 0 ? TURBO_MULT : 1);
  const k = Math.min(1, 14 * dt);
  p.vx += (mx * v - p.vx) * k;
  p.vy += (my * v - p.vy) * k;
  p.x = clamp(p.x + p.vx * dt, RAIO, LARGURA - RAIO);
  p.y = clamp(p.y + p.vy * dt, RAIO, ALTURA - RAIO);
  // as paredes empurram o jogador para fora
  const c0 = Math.floor(p.x / TILE);
  const r0 = Math.floor(p.y / TILE);
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || g.dono[idx(c, r)] !== PAREDE) continue;
      const nx = clamp(p.x, c * TILE, (c + 1) * TILE);
      const ny = clamp(p.y, r * TILE, (r + 1) * TILE);
      const d = Math.hypot(p.x - nx, p.y - ny);
      if (d < RAIO) {
        if (d > 0) { p.x = nx + ((p.x - nx) / d) * RAIO; p.y = ny + ((p.y - ny) / d) * RAIO; }
        else p.x += RAIO;
      }
    }
  }
  if (Math.abs(p.vx) > 30) p.dir = Math.sign(p.vx);
}

// Avança a partida por dt segundos. Devolve true se o placar mudou (quadrados, tempo ou contagem).
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.espera > 0) {
    g.espera -= dt;
    const c = Math.max(0, Math.ceil(g.espera));
    const mudou = c !== g.contagem;
    g.contagem = c;
    return mudou;
  }
  g.relogio += dt;
  const antes = Math.ceil(g.restante);
  g.restante -= dt;
  let mudou = Math.ceil(g.restante) !== antes;

  for (const p of g.jogadores) {
    let mx;
    let my;
    if (p.bot) { pensar(g, p, dt); mx = p.ia.dx; my = p.ia.dy; }
    else {
      mx = (p.ent.dir ? 1 : 0) - (p.ent.esq ? 1 : 0) + p.ent.ax;
      my = (p.ent.baixo ? 1 : 0) - (p.ent.cima ? 1 : 0) + p.ent.ay;
    }
    mover(g, p, mx, my, dt);
    p.turbo = Math.max(0, p.turbo - dt);
  }
  // jogadores não se atravessam
  for (let a = 0; a < g.jogadores.length; a++) {
    for (let b = a + 1; b < g.jogadores.length; b++) {
      const A = g.jogadores[a];
      const B = g.jogadores[b];
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < RAIO * 2) {
        const o = (RAIO * 2 - d) / 2;
        A.x -= (dx / d) * o; A.y -= (dy / d) * o;
        B.x += (dx / d) * o; B.y += (dy / d) * o;
      }
    }
  }
  // tinta e itens
  for (const p of g.jogadores) {
    if (pintarEmVolta(g, p)) mudou = true;
    for (let k = g.itens.length - 1; k >= 0; k--) {
      const it = g.itens[k];
      if (Math.hypot(p.x - it.x, p.y - it.y) < RAIO + 34) {
        if (it.tipo === 'balde') balde(g, p);
        else { p.turbo = TURBO_DUR; g.efeitos.push({ tipo: 'turbo', x: p.x, y: p.y, t: 0, dur: 0.6, cor: '#ffe44d' }); }
        g.itens.splice(k, 1);
        mudou = true;
      }
    }
  }
  g.proxItem -= dt;
  if (g.proxItem <= 0) {
    g.proxItem = ITEM_INTERVALO[0] + Math.random() * (ITEM_INTERVALO[1] - ITEM_INTERVALO[0]);
    if (g.itens.length < ITENS_MAX) {
      const it = novoItem(g);
      if (it) g.itens.push(it);
    }
  }
  g.efeitos = g.efeitos.filter((e) => (e.t += dt) < e.dur);
  if (g.restante <= 0) {
    g.restante = 0;
    g.fim = true;
    mudou = true;
  }
  return mudou;
}

const totalTiles = () => COLS * ROWS - PAREDES.reduce((s, [, , w, h]) => s + w * h, 0);

function resultado(g) {
  const total = totalTiles();
  const ranking = g.jogadores
    .map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, quadrados: g.contagemTiles[p.i], porcento: Math.round((g.contagemTiles[p.i] / total) * 100) }))
    .sort((a, b) => b.quadrados - a.quadrados || a.indice - b.indice);
  ranking.forEach((r) => { r.posicao = 1 + ranking.filter((o) => o.quadrados > r.quadrados).length; });
  const vencedores = ranking.filter((r) => r.quadrados === ranking[0].quadrados);
  return {
    vencedor: vencedores.map((v) => v.nome).join(' e '),
    indice: vencedores[0].indice,
    bot: vencedores[0].bot,
    empate: vencedores.length > 1,
    vencedores: vencedores.map((v) => v.indice),
    ranking,
  };
}

const formatar = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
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

const carregar = (src) => new Promise((ok, erro) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = erro;
  i.src = src;
});

// Versão do personagem com contorno na cor do jogador (para se destacar sobre as cores do chão)
function montarArte(img, cor) {
  const b = Math.max(2, Math.round(img.height * 0.03));
  const w = img.width + b * 2;
  const h = img.height + b * 2;
  const sil = document.createElement('canvas');
  sil.width = img.width;
  sil.height = img.height;
  const sc = sil.getContext('2d');
  sc.drawImage(img, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = '#fff';
  sc.fillRect(0, 0, w, h);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d');
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) if (dx || dy) oc.drawImage(sil, b + dx * b, b + dy * b);
  }
  oc.drawImage(img, b, b);
  return { img: out, aspecto: w / h, cor };
}

function useSprites(sprites) {
  const [urls, setUrls] = useState([]);
  const [arte, setArte] = useState([]);
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const u = await Promise.all(sprites.slice(0, 4).map(prepararSprite));
      if (!vivo) return;
      setUrls(u);
      const a = await Promise.all(u.map((s, i) => (s ? carregar(s).then((img) => montarArte(img, PERSONAGENS[i].cor)).catch(() => null) : null)));
      if (vivo) setArte(a);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, arte];
}

/* ───────────── Desenho da arena (canvas) ───────────── */
const SPRITE_H = 150;

function caminhoArredondado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function desenhar(ctx, k, g, arte) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = '#16162e';
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // quadrados
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = idx(c, r);
      const dono = g.dono[i];
      const x = c * TILE;
      const y = r * TILE;
      if (dono === PAREDE) {
        ctx.fillStyle = '#4a4f73';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = '#6a709a';
        ctx.fillRect(x, y, TILE, 10);
        ctx.fillStyle = '#34385a';
        ctx.fillRect(x, y + TILE - 10, TILE, 10);
        continue;
      }
      ctx.fillStyle = dono === 0 ? ((c + r) % 2 ? '#25284a' : '#2a2e52') : PERSONAGENS[dono - 1].cor;
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      if (dono > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(x + 2, y + 2, TILE - 4, 14);
        const f = g.relogio - g.pintadoEm[i];
        if (f < 0.3) { // brilho logo depois de pintar
          ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * (1 - f / 0.3)})`;
          ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }

  // itens
  for (const it of g.itens) {
    const pulso = 1 + Math.sin((g.relogio - it.t0) * 6) * 0.08;
    const x = it.x;
    const y = it.y + Math.sin((g.relogio - it.t0) * 3) * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulso, pulso);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 34, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (it.tipo === 'balde') {
      ctx.fillStyle = '#d7dbe6';
      ctx.beginPath();
      ctx.moveTo(-26, -18); ctx.lineTo(26, -18); ctx.lineTo(20, 32); ctx.lineTo(-20, 32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0a0a1a';
      ctx.lineWidth = 4;
      ctx.stroke();
      const gr = ctx.createLinearGradient(-26, 0, 26, 0);
      PERSONAGENS.forEach((p, n) => gr.addColorStop(n / 3, p.cor));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.ellipse(0, -18, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 228, 77, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe44d';
      ctx.strokeStyle = '#0a0a1a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(6, -30); ctx.lineTo(-16, 4); ctx.lineTo(-2, 4); ctx.lineTo(-8, 30); ctx.lineTo(16, -6); ctx.lineTo(2, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // jogadores (quem está mais embaixo aparece na frente)
  for (const p of [...g.jogadores].sort((a, b) => a.y - b.y)) {
    const cor = PERSONAGENS[p.i].cor;
    const pe = p.y + 55;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, pe + 2, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.turbo > 0) { // rastro do turbo
      ctx.fillStyle = 'rgba(255, 228, 77, 0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x - p.vx * 0.06, pe - 20, 44, 58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const a = arte[p.i];
    const andando = Math.hypot(p.vx, p.vy) > 60;
    const pula = andando ? Math.abs(Math.sin(g.relogio * 20)) * 8 : 0;
    ctx.save();
    ctx.translate(p.x, pe - pula);
    ctx.scale(p.dir, 1);
    if (a) {
      const w = SPRITE_H * a.aspecto;
      ctx.drawImage(a.img, -w / 2, -SPRITE_H, w, SPRITE_H);
    } else {
      ctx.fillStyle = cor;
      caminhoArredondado(ctx, -34, -SPRITE_H + 20, 68, SPRITE_H - 20, 16);
      ctx.fill();
    }
    ctx.restore();
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0a0a1a';
    const nome = p.bot ? 'Bot' : `J${p.i + 1}`;
    const ty = Math.max(32, pe - SPRITE_H - 10);
    ctx.strokeText(nome, p.x, ty);
    ctx.fillStyle = cor;
    ctx.fillText(nome, p.x, ty);
  }

  // efeitos
  for (const e of g.efeitos) {
    const t = e.t / e.dur;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = e.cor;
    ctx.lineWidth = 12 * (1 - t) + 3;
    ctx.beginPath();
    ctx.arc(0, 0, (e.tipo === 'balde' ? BALDE_RAIO * TILE : 90) * t + 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`gt-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`gt-avatar gt-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
  );
}

// Direcional de toque (joystick): arraste o dedo; quanto mais longe do centro, mais rápido anda
function Joystick({ numero, cor, onVetor }) {
  const ref = useRef(null);
  const [bola, setBola] = useState([0, 0]);
  const ler = (e) => {
    const r = ref.current.getBoundingClientRect();
    const raio = r.width / 2;
    const dx = (e.clientX - (r.left + raio)) / raio;
    const dy = (e.clientY - (r.top + raio)) / raio;
    const m = Math.hypot(dx, dy);
    const lim = m > 1 ? 1 / m : 1;
    const forca = m < 0.16 ? 0 : Math.min(1, (m - 0.16) / 0.7); // zona morta no centro
    setBola([dx * lim, dy * lim]);
    onVetor(m ? (dx / m) * forca : 0, m ? (dy / m) * forca : 0);
  };
  const soltar = () => { setBola([0, 0]); onVetor(0, 0); };
  return (
    <div
      ref={ref}
      className="gt-pad"
      style={{ '--cor': cor }}
      role="group"
      aria-label={`Direcional do jogador ${numero}`}
      onPointerDown={(e) => {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (erro) { /* sem captura: segue assim mesmo */ }
        ler(e);
      }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) ler(e); }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onLostPointerCapture={soltar}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="gt-pad__id">J{numero}</span>
      <i className="gt-pad__bola" style={{ transform: `translate(${bola[0] * 70}%, ${bola[1] * 70}%)` }} />
    </div>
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
    <div className="gt-fim" role="dialog" aria-modal="true" aria-label="Fim da partida">
      <div className="gt-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="gt-titulo">{titulo}</h2>
        <p className="gt-sub">{v.quadrados} quadrados pintados ({v.porcento}% da arena)</p>
        <ol className="gt-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.quadrados} quadrados · {x.porcento}%</small>
            </li>
          ))}
        </ol>
        <div className="gt-acoes">
          <button type="button" className="gt-btn gt-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="gt-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="gt-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function GuerraDeTinta({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado da partida (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const canvasRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, arte] = useSprites(sprites);
  const arteRef = useRef([]);
  arteRef.current = arte;

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };

  // Ajusta a resolução do canvas ao tamanho da arena na tela
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const ajustar = () => {
      const largura = cv.getBoundingClientRect().width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.max(1, Math.round(largura * dpr));
      cv.height = Math.max(1, Math.round((cv.width * ALTURA) / LARGURA));
    };
    ajustar();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(ajustar);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [fase]);

  // Laço principal: simula a partida e desenha a arena a cada quadro
  useEffect(() => {
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.033, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fase === 'jogando' && avancar(g, dt)) redesenhar();
      const cv = canvasRef.current;
      if (cv) desenhar(cv.getContext('2d'), cv.width / LARGURA, g, arteRef.current);
      if (fase === 'jogando' && g.fim) {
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
      comando(jogo.current, alvo[0], alvo[1], e.type === 'keydown');
    };
    const limpar = () => jogo.current.jogadores.forEach((p) => { p.ent.esq = false; p.ent.dir = false; p.ent.cima = false; p.ent.baixo = false; });
    window.addEventListener('keydown', tecla);
    window.addEventListener('keyup', tecla);
    window.addEventListener('blur', limpar);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('keyup', tecla);
      window.removeEventListener('blur', limpar);
    };
  }, [fase]);

  const g = jogo.current;
  const total = totalTiles();
  const livres = total - g.contagemTiles.reduce((a, b) => a + b, 0);
  return (
    <div className="gt">
      <div className="gt-jogo">
        <header className="gt-hud">
          <button type="button" className="gt-btn gt-btn--mini" onClick={voltar}>Menu</button>
          <span className={`gt-tempo${g.restante <= 10 && g.espera <= 0 ? ' urgente' : ''}`}>{formatar(Math.ceil(g.restante))}</span>
          <div className="gt-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className="gt-card" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="gt-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span className="gt-pontos">{Math.round((g.contagemTiles[p.i] / total) * 100)}%</span>
                <small className="gt-teclas">{p.bot ? `${g.contagemTiles[p.i]} quadr.` : (n === 1 ? DICA_SOLO : DICAS[p.i])}</small>
              </div>
            ))}
          </div>
          <div className="gt-barra" aria-hidden="true">
            {g.jogadores.map((p) => <i key={p.i} style={{ width: `${(g.contagemTiles[p.i] / total) * 100}%`, background: PERSONAGENS[p.i].cor }} />)}
            <i style={{ width: `${(livres / total) * 100}%`, background: '#2a2e52' }} />
          </div>
        </header>

        <div className="gt-palco">
          <canvas ref={canvasRef} className="gt-canvas" />
          {g.espera > 0 && <div key={g.contagem} className="gt-contagem">{g.contagem}</div>}
          {g.espera <= 0 && g.relogio < 1 && <div className="gt-contagem gt-contagem--ja">Pinte!</div>}
        </div>
        <p className="gt-dica">Pinte o máximo de quadrados com a sua cor — quem passa por cima rouba a cor! Pegue o balde (pinta uma área enorme) e o raio (turbo).</p>

        <div className="gt-pads" data-n={g.humanos}>
          {g.jogadores.filter((p) => !p.bot).map((p) => (
            <Joystick
              key={p.i}
              numero={p.i + 1}
              cor={PERSONAGENS[p.i].cor}
              onVetor={(ax, ay) => analogico(jogo.current, p.i, ax, ay)}
            />
          ))}
        </div>
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={voltar} onExit={onExit} />
      )}
    </div>
  );
}