/**
 * ZUMBI — minigame de perseguição em React (100% front-end)
 *
 * Os 4 jogadores começam nos 4 cantos da tela. No centro nasce um zumbi que persegue todo mundo.
 * Quem o zumbi alcança vira zumbi também (se for humano, passa a controlar o zumbi e caça os outros).
 * Vence quem for o último a não virar zumbi:
 *   1º = o que sobreviveu | 2º = o último a virar zumbi | 3º = o penúltimo | 4º = o primeiro a virar zumbi
 * Os humanos escolhidos no menu da categoria jogam; as vagas que sobrarem viram bots.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem). Fundo e margens são tratados sozinhos.
 *   onFinish – chamada quando a partida acaba: { vencedor, indice, bot, empate, vencedores, tempo, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';
import imgZumbi from './zumbi.png'; // fica na pasta do minigame; se estiver em outra pasta, ajuste este caminho

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const CONTAGEM = 3;         // segundos antes de começar
const NASCER = 2.2;         // segundos até o zumbi do centro "nascer" e começar a perseguir
const CONVERSAO = 0.9;      // segundos que o jogador pego leva para virar zumbi
const FIM_ESPERA = 1.4;     // segundos de partida depois que sobra só um sobrevivente
const TEMPO_MAX = 300;      // segurança: a partida acaba sozinha depois de 5 minutos
const VEL_SOBREV = 340;     // velocidade de quem ainda não virou zumbi
const VEL_ZUMBI0 = 250;     // velocidade inicial dos zumbis (mais lentos que os sobreviventes)
const ACEL_ZUMBI = 5;       // quanto a velocidade dos zumbis cresce a cada segundo (assim a caçada sempre termina)
const VEL_ZUMBI_MAX = 420;
const CONTATO = 72;         // distância em que o zumbi "pega" alguém

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];
const COR_ZUMBI = '#8dff6a'; // contorno do zumbi do centro

/* ───────────── Arena ───────────── */
// O mundo usa coordenadas de 2000 × 1414 (mesma proporção das outras arenas).
const LARGURA = 2000;
const ALTURA = 1414;
const LIM = { x0: 70, x1: 1930, y0: 130, y1: 1330 }; // por onde dá para andar
const INICIO = [[230, 230], [1770, 230], [230, 1200], [1770, 1200]]; // os 4 cantos
const CENTRO = { x: 1000, y: 715 };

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

function criarPartida(humanos) {
  return {
    humanos, relogio: 0, espera: CONTAGEM, contagem: CONTAGEM,
    fim: false, fimEm: null, tempo: 0, ordem: [], efeitos: [],
    zumbi0: { x: CENTRO.x, y: CENTRO.y, vx: 0, vy: 0, dir: 1, fase: Math.random() * 6.28 },
    jogadores: INICIO.map(([x, y], i) => ({
      i, bot: i >= humanos, x, y, vx: 0, vy: 0, dir: i % 2 === 0 ? 1 : -1,
      infectado: false, conv: 0, ordem: null, tInf: null,
      ent: { esq: false, dir: false, cima: false, baixo: false, ax: 0, ay: 0 },
      ia: { t: 0, dx: 0, dy: 0, fase: Math.random() * 6.28 },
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

const velZumbi = (g) => Math.min(VEL_ZUMBI_MAX, VEL_ZUMBI0 + ACEL_ZUMBI * Math.max(0, g.relogio - NASCER));
const sobreviventes = (g) => g.jogadores.filter((p) => !p.infectado);

// Todos os zumbis que já podem pegar alguém: o do centro (depois de nascer) e os jogadores que já viraram zumbi
function zumbisAtivos(g) {
  const lista = g.relogio >= NASCER ? [g.zumbi0] : [];
  g.jogadores.forEach((p) => { if (p.infectado && p.conv <= 0) lista.push(p); });
  return lista;
}

/* ───────────── Bots ───────────── */
// Zumbi (do centro ou bot infectado): vai atrás do sobrevivente mais perto, balançando como zumbi.
function perseguir(g, z, relogio) {
  let alvo = null;
  let m = Infinity;
  for (const s of sobreviventes(g)) {
    const d = Math.hypot(s.x - z.x, s.y - z.y);
    if (d < m) { m = d; alvo = s; }
  }
  if (!alvo) return [0, 0];
  const ang = Math.atan2(alvo.y - z.y, alvo.x - z.x) + Math.sin(relogio * 2.6 + z.fase) * 0.22;
  return [Math.cos(ang), Math.sin(ang)];
}

// Sobrevivente (bot): escolhe, 8 vezes por segundo, a direção que o deixa mais longe dos zumbis e das paredes.
function fugir(g, p, dt) {
  const a = p.ia;
  a.t -= dt;
  if (a.t > 0) return;
  a.t = 0.1 + Math.random() * 0.05;
  const zs = zumbisAtivos(g);
  if (g.relogio < NASCER) zs.push(g.zumbi0); // já foge do túmulo antes de o zumbi nascer
  const vz = velZumbi(g);
  const T = 0.7;
  let melhor = null;
  let ms = -Infinity;
  for (let k = 0; k < 16; k++) {
    const ang = (k / 16) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const nx = clamp(p.x + dx * VEL_SOBREV * T, LIM.x0, LIM.x1);
    const ny = clamp(p.y + dy * VEL_SOBREV * T, LIM.y0, LIM.y1);
    let dmin = Infinity;
    for (const z of zs) {
      const d0 = Math.hypot(p.x - z.x, p.y - z.y) || 1;
      const px = z.x + ((p.x - z.x) / d0) * vz * T; // o zumbi se aproxima enquanto eu corro
      const py = z.y + ((p.y - z.y) / d0) * vz * T;
      dmin = Math.min(dmin, Math.hypot(nx - px, ny - py));
    }
    const margem = Math.min(nx - LIM.x0, LIM.x1 - nx, ny - LIM.y0, LIM.y1 - ny);
    let s = Math.min(dmin, 900) + Math.min(margem, 220) * 0.7;
    s += (dx * a.dx + dy * a.dy) * 25; // não fica mudando de direção toda hora
    if (s > ms) { ms = s; melhor = [dx, dy]; }
  }
  [a.dx, a.dy] = melhor || [0, 0];
}

/* ───────────── Simulação ───────────── */
function mover(e, mx, my, v, dt) {
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  const k = Math.min(1, 12 * dt);
  e.vx += (mx * v - e.vx) * k;
  e.vy += (my * v - e.vy) * k;
  e.x = clamp(e.x + e.vx * dt, LIM.x0, LIM.x1);
  e.y = clamp(e.y + e.vy * dt, LIM.y0, LIM.y1);
  if (Math.abs(e.vx) > 30) e.dir = Math.sign(e.vx);
}

function infectar(g, s) {
  s.infectado = true;
  s.conv = CONVERSAO;
  s.ordem = g.ordem.length;
  s.tInf = g.relogio;
  s.vx = 0;
  s.vy = 0;
  g.ordem.push(s.i);
  g.efeitos.push({ tipo: 'infeccao', x: s.x, y: s.y, t: 0, dur: 0.8 });
  if (sobreviventes(g).length <= 1 && g.fimEm === null) g.fimEm = g.relogio + FIM_ESPERA;
}

// Avança a partida por dt segundos. Devolve true se o placar mudou (infecção, tempo ou contagem).
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.espera > 0) {
    g.espera -= dt;
    const c = Math.max(0, Math.ceil(g.espera));
    const mudou = c !== g.contagem;
    g.contagem = c;
    return mudou;
  }
  const seg = Math.floor(g.relogio);
  g.relogio += dt;
  let mudou = Math.floor(g.relogio) !== seg;
  const vz = velZumbi(g);

  // zumbi do centro
  if (g.relogio >= NASCER) {
    const [ax, ay] = perseguir(g, g.zumbi0, g.relogio);
    mover(g.zumbi0, ax, ay, vz, dt);
  }

  // jogadores: sobreviventes correm, zumbis caçam (bots sozinhos; humanos pelo teclado/toque)
  for (const p of g.jogadores) {
    if (p.infectado && p.conv > 0) { // virando zumbi: fica parado
      p.conv -= dt;
      if (p.conv <= 0) mudou = true;
      continue;
    }
    let mx;
    let my;
    if (p.bot) {
      if (p.infectado) [mx, my] = perseguir(g, p, g.relogio);
      else { fugir(g, p, dt); mx = p.ia.dx; my = p.ia.dy; }
    } else {
      mx = (p.ent.dir ? 1 : 0) - (p.ent.esq ? 1 : 0) + p.ent.ax;
      my = (p.ent.baixo ? 1 : 0) - (p.ent.cima ? 1 : 0) + p.ent.ay;
    }
    mover(p, mx, my, p.infectado ? vz : VEL_SOBREV, dt);
  }

  // zumbis não se atravessam
  const zs = zumbisAtivos(g);
  for (let a = 0; a < zs.length; a++) {
    for (let b = a + 1; b < zs.length; b++) {
      const dx = zs[b].x - zs[a].x;
      const dy = zs[b].y - zs[a].y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 80) {
        const o = (80 - d) / 2;
        zs[a].x -= (dx / d) * o; zs[a].y -= (dy / d) * o;
        zs[b].x += (dx / d) * o; zs[b].y += (dy / d) * o;
      }
    }
  }

  // contato: zumbi encostou em sobrevivente → vira zumbi
  for (const z of zs) {
    for (const s of sobreviventes(g)) {
      if (Math.hypot(s.x - z.x, s.y - z.y) < CONTATO) { infectar(g, s); mudou = true; }
    }
  }

  g.efeitos = g.efeitos.filter((e) => (e.t += dt) < e.dur);
  if ((g.fimEm !== null && g.relogio >= g.fimEm) || g.relogio >= TEMPO_MAX) {
    g.fim = true;
    g.tempo = g.relogio;
    mudou = true;
  }
  return mudou;
}

// Colocação: sobrevivente(s) em 1º; depois quem virou zumbi por último, e assim até o primeiro a virar (4º)
function resultado(g) {
  const vivos = sobreviventes(g);
  const ranking = [
    ...vivos.map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, posicao: 1, infectadoEm: null })),
    ...[...g.ordem].reverse().map((i, k) => ({
      indice: i, nome: PERSONAGENS[i].nome, bot: g.jogadores[i].bot, posicao: vivos.length + k + 1, infectadoEm: g.jogadores[i].tInf,
    })),
  ];
  return {
    vencedor: vivos.map((p) => PERSONAGENS[p.i].nome).join(' e '),
    indice: vivos[0].i,
    bot: vivos[0].bot,
    empate: vivos.length > 1,
    vencedores: vivos.map((p) => p.i),
    tempo: g.tempo,
    ranking,
  };
}

const formatar = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
/* @fim-logica */

/* ───────────── Imagens: remove o fundo ligado às bordas e recorta ───────────── */
// Serve para fundo transparente, branco ou o "quadriculado" que vem desenhado em alguns PNGs.
function prepararImagem(src, limite = 235, maxLado = 128) {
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
          return px[p * 4 + 3] < 20 || (r > limite && gg > limite && b > limite && Math.max(r, gg, b) - Math.min(r, gg, b) < 16);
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
        const esc = Math.min(1, maxLado / Math.max(sw, sh));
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

// Versão do personagem com contorno colorido (para aparecer sobre o chão) + silhueta branca do "piscar"
function montarArte(img, cor) {
  const b = Math.max(2, Math.round(img.height * 0.025));
  const w = img.width + b * 2;
  const h = img.height + b * 2;
  const sil = document.createElement('canvas');
  sil.width = img.width;
  sil.height = img.height;
  const sc = sil.getContext('2d');
  sc.drawImage(img, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = cor;
  sc.fillRect(0, 0, w, h);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d');
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) if (dx || dy) oc.drawImage(sil, b + dx * b, b + dy * b);
  }
  oc.drawImage(img, b, b);
  return { img: out, aspecto: w / h };
}

// urls = personagens (placar); pessoa/zumbi = versões com contorno para o canvas (zumbi[4] = zumbi do centro)
function useImagens(sprites) {
  const [urls, setUrls] = useState([]);
  const [arte, setArte] = useState({ pessoa: [], zumbi: [] });
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [z, ...u] = await Promise.all([prepararImagem(imgZumbi, 222, 200), ...sprites.slice(0, 4).map((s) => prepararImagem(s))]);
      if (!vivo) return;
      setUrls(u);
      const zimg = z ? await carregar(z).catch(() => null) : null;
      const pessoa = await Promise.all(u.map((s, i) => (s ? carregar(s).then((img) => montarArte(img, PERSONAGENS[i].cor)).catch(() => null) : null)));
      const zumbi = zimg ? [...PERSONAGENS.map((p) => montarArte(zimg, p.cor)), montarArte(zimg, COR_ZUMBI)] : [];
      if (vivo) setArte({ pessoa, zumbi });
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, arte];
}

/* ───────────── Desenho da arena (canvas) ───────────── */
const SPRITE_H = 160;  // altura do personagem desenhado
const ZUMBI_H = 178;   // altura do zumbi desenhado

// Chão desenhado por código (terra, grama, cerca e a cova do zumbi), feito uma vez só e reaproveitado
function criarFundo() {
  const cv = document.createElement('canvas');
  cv.width = 1000;
  cv.height = 707;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(500, 353, 60, 500, 353, 640);
  g.addColorStop(0, '#34503d');
  g.addColorStop(1, '#14221a');
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, 707);
  let s = 11;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 260; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(14, 26, 18, 0.38)' : 'rgba(96, 128, 78, 0.16)';
    c.beginPath();
    c.ellipse(r() * 1000, r() * 707, 10 + r() * 40, 6 + r() * 24, r() * 3, 0, Math.PI * 2);
    c.fill();
  }
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(150, 190, 110, 0.34)';
  for (let i = 0; i < 480; i++) {
    const x = r() * 1000;
    const y = r() * 707;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 8, y - 6 - r() * 8);
    c.stroke();
  }
  // cova do zumbi no centro
  c.fillStyle = 'rgba(40, 24, 14, 0.85)';
  c.beginPath();
  c.ellipse(CENTRO.x / 2, CENTRO.y / 2 + 14, 96, 40, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(92, 62, 36, 0.9)';
  c.lineWidth = 5;
  c.stroke();
  // cerca em volta da área de jogo
  const x0 = LIM.x0 / 2 - 22; const x1 = LIM.x1 / 2 + 22; const y0 = LIM.y0 / 2 - 34; const y1 = LIM.y1 / 2 + 20;
  c.strokeStyle = 'rgba(110, 78, 46, 0.9)';
  c.lineWidth = 5;
  c.strokeRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = '#7a5532';
  for (let x = x0; x <= x1; x += 36) { c.fillRect(x - 3, y0 - 12, 6, 24); c.fillRect(x - 3, y1 - 12, 6, 24); }
  for (let y = y0; y <= y1; y += 36) { c.fillRect(x0 - 3, y - 12, 6, 24); c.fillRect(x1 - 3, y - 12, 6, 24); }
  return cv;
}

function desenhar(ctx, k, g, arte, fundo) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(fundo, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);

  const desenhaSprite = (a, x, y, h, dir, alfa = 1, esc = 1) => {
    const w = h * a.aspecto;
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(x, y);
    ctx.scale(dir * esc, esc);
    ctx.drawImage(a.img, -w / 2, -h, w, h);
    ctx.restore();
  };
  const sombra = (x, y, cor) => {
    ctx.fillStyle = `${cor}88`;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const etiqueta = (texto, x, y, cor) => {
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0a0a1a';
    ctx.strokeText(texto, x, Math.max(34, y));
    ctx.fillStyle = cor;
    ctx.fillText(texto, x, Math.max(34, y));
  };

  const itens = [];
  // zumbi do centro: nasce da cova
  const z0 = g.zumbi0;
  const nasc = clamp((g.relogio - 0.4) / (NASCER - 0.4), 0, 1);
  if (arte.zumbi[4] && g.relogio > 0.4) itens.push({ y: z0.y, f: () => { sombra(z0.x, z0.y + 55, COR_ZUMBI); desenhaSprite(arte.zumbi[4], z0.x, z0.y + 55 - (1 - nasc) * 40 + Math.sin(g.relogio * 5) * 3, ZUMBI_H * (0.35 + 0.65 * nasc), z0.dir, nasc); etiqueta('ZUMBI', z0.x, z0.y + 55 - ZUMBI_H - 12, COR_ZUMBI); } });
  for (const p of g.jogadores) {
    const cor = PERSONAGENS[p.i].cor;
    const pe = p.y + 55; // os pés ficam abaixo do centro do corpo
    const andando = Math.hypot(p.vx, p.vy) > 60;
    const pula = andando ? Math.abs(Math.sin(g.relogio * 20)) * 8 : 0;
    const nome = p.bot ? 'Bot' : `J${p.i + 1}`;
    itens.push({ y: p.y, f: () => {
      sombra(p.x, pe, cor);
      if (!p.infectado) {
        if (arte.pessoa[p.i]) desenhaSprite(arte.pessoa[p.i], p.x, pe - pula, SPRITE_H, p.dir);
        etiqueta(nome, p.x, pe - SPRITE_H - 12, cor);
      } else if (p.conv > 0) { // transformação: alterna entre pessoa e zumbi
        const metade = Math.floor(g.relogio * 10) % 2 === 0;
        const a = metade ? arte.pessoa[p.i] : arte.zumbi[p.i];
        if (a) desenhaSprite(a, p.x + (Math.random() - 0.5) * 6, pe, metade ? SPRITE_H : ZUMBI_H, p.dir);
        etiqueta(nome, p.x, pe - SPRITE_H - 12, '#8dff6a');
      } else {
        const bal = andando ? Math.sin(g.relogio * 9 + p.i) * 0.05 : 0;
        if (arte.zumbi[p.i]) {
          ctx.save();
          ctx.translate(p.x, pe - pula * 0.5);
          ctx.rotate(bal);
          ctx.translate(-p.x, -(pe - pula * 0.5));
          desenhaSprite(arte.zumbi[p.i], p.x, pe - pula * 0.5, ZUMBI_H, p.dir);
          ctx.restore();
        }
        etiqueta(`Z·${nome}`, p.x, pe - ZUMBI_H - 12, cor);
      }
    } });
  }
  itens.sort((a, b) => a.y - b.y).forEach((it) => it.f());

  // efeitos: explosão verde na infecção
  for (const e of g.efeitos) {
    const t = e.t / e.dur;
    ctx.save();
    ctx.translate(e.x, e.y + 20);
    ctx.globalAlpha = 1 - t;
    ctx.lineCap = 'round';
    ctx.strokeStyle = COR_ZUMBI;
    ctx.lineWidth = 14 * (1 - t) + 3;
    for (let j = 0; j < 12; j++) {
      const ang = (j / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 40, Math.sin(ang) * 40);
      ctx.lineTo(Math.cos(ang) * (40 + 140 * t), Math.sin(ang) * (40 + 140 * t));
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`zb-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`zb-avatar zb-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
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
      className={`zb-pad zb-pad--spawn-${numero}`}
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
      <span className="zb-pad__id">J{numero}</span>
      <i className="zb-pad__bola" style={{ transform: `translate(${bola[0] * 70}%, ${bola[1] * 70}%)` }} />
    </div>
  );
}

function Fim({ g, urls, onDeNovo, onMenu, onExit }) {
  const r = resultado(g);
  const v = r.ranking[0];
  const p = PERSONAGENS[v.indice];
  let titulo = `${v.nome} sobreviveu!`;
  if (r.empate) titulo = `Sobreviveram: ${r.vencedor}!`;
  else if (v.bot) titulo = `${v.nome} (bot) sobreviveu!`;
  else if (g.humanos === 1) titulo = 'Você sobreviveu!';
  return (
    <div className="zb-fim" role="dialog" aria-modal="true" aria-label="Fim da partida">
      <div className="zb-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="zb-titulo">{titulo}</h2>
        <p className="zb-sub">Partida de {formatar(r.tempo)}</p>
        <ol className="zb-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.infectadoEm === null ? 'sobreviveu' : `virou zumbi aos ${formatar(x.infectadoEm)}`}</small>
            </li>
          ))}
        </ol>
        <div className="zb-acoes">
          <button type="button" className="zb-btn zb-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="zb-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="zb-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function Zumbi({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado da partida (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const canvasRef = useRef(null);
  const fundoRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, arte] = useImagens(sprites);
  const arteRef = useRef({ pessoa: [], zumbi: [] });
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
    if (!fundoRef.current) fundoRef.current = criarFundo();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.033, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fase === 'jogando' && avancar(g, dt)) redesenhar();
      const cv = canvasRef.current;
      if (cv) desenhar(cv.getContext('2d'), cv.width / LARGURA, g, arteRef.current, fundoRef.current);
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
  const vivos = sobreviventes(g).length;
  return (
    <div className="zb">
      <div className="zb-jogo">
        <header className="zb-hud">
          <button type="button" className="zb-btn zb-btn--mini" onClick={voltar}>Menu</button>
          <span className="zb-vivos">Sobreviventes: {vivos}</span>
          <span className="zb-tempo">{formatar(g.relogio)}</span>
          <div className="zb-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className={`zb-card${p.infectado ? ' zumbi' : ''}`} style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="zb-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span className="zb-estado">{p.infectado ? `zumbi #${p.ordem + 1}` : 'vivo'}</span>
                {!p.bot && <small className="zb-teclas">{n === 1 ? DICA_SOLO : DICAS[p.i]}</small>}
              </div>
            ))}
          </div>
        </header>

        <div className="zb-palco">
          <canvas ref={canvasRef} className="zb-canvas" />
          {g.espera > 0 && <div key={g.contagem} className="zb-contagem">{g.contagem}</div>}
          {g.espera <= 0 && g.relogio < 1.2 && <div className="zb-contagem zb-contagem--ja">Fuja!</div>}
        </div>
        <p className="zb-dica">O zumbi do centro persegue todo mundo. Quem ele pegar vira zumbi e passa a caçar os outros!</p>

        <div className="zb-pads" data-n={g.humanos}>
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
