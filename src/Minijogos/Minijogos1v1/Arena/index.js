/**
 * ARENA — minigame de batalha PVP em React (100% front-end)
 *
 * Os 4 lutadores brigam juntos na mesma arena, em cima das 5 plataformas.
 * Cada golpe soma dano (%): quanto maior o %, mais longe o rival voa.
 * Quem for jogado para fora da tela perde uma vida. O último de pé vence.
 * De 1 a 4 jogadores no mesmo aparelho; as vagas que sobrarem viram bots.
 *
 * Uso:
 *   import Arena from './Arena';
 *   <Arena
 *     sprites={[jogador1, jogador2, jogador3, jogador4]}
 *     fundo={imagemDaArena}
 *     onFinish={(resultado) => console.log(resultado)}
 *     onExit={() => voltarAoMenu()}
 *   />
 *
 * Props (todas opcionais):
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem). Fundo e margens são tratados sozinhos.
 *   fundo    – imagem da arena (2000 × 1414). Sem ela, usa um céu noturno desenhado em CSS.
 *   onFinish – chamada quando a luta acaba: { vencedor, indice, bot, tempo, ranking }
 *   onExit   – se existir, mostra o botão "Voltar" para o seu menu principal.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './arena.css';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const VIDAS = 3;               // vidas de cada lutador
const CONTAGEM = 3;            // segundos de contagem antes da luta
const VEL = 520;               // velocidade de corrida
const PULO1 = 1200;            // impulso do 1º pulo
const PULO2 = 1100;            // impulso do pulo duplo
const GRAV = 3000;             // gravidade
const DANO_GOLPE = 10;         // % de dano de cada golpe
const KB_BASE = 620;           // força do arremesso com 0% de dano
const KB_ESC = 17;             // quanto o arremesso cresce a cada 1% de dano
const IA_REACAO = [0.08, 0.2]; // tempo (s) entre decisões dos bots: maior = bots mais lentos

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* ───────────── Arena ───────────── */
// O mundo usa as coordenadas (pixels) da imagem da arena.
const LARGURA = 2000;
const ALTURA = 1414;
// As 5 plataformas = as 5 barras ciano da imagem (y = superfície onde os lutadores pisam).
const PLATAFORMAS = [
  { x0: 166, x1: 718, y: 334 },    // topo esquerda
  { x0: 1167, x1: 1720, y: 334 },  // topo direita
  { x0: 671, x1: 1224, y: 696 },   // centro
  { x0: 194, x1: 747, y: 1013 },   // baixo esquerda
  { x0: 1167, x1: 1720, y: 1013 }, // baixo direita
];
// Onde cada jogador começa: [x, y, direção que olha]
const INICIO = [[442, 334, 1], [1443, 334, -1], [470, 1013, 1], [1443, 1013, -1]];

const MEIA_LARG = 34;    // meia largura do corpo
const ALTURA_CORPO = 130;
const ALCANCE = 120;     // alcance do golpe, à frente do corpo
const ATQ_DUR = 0.24;    // duração do golpe (s)
const ATQ_INI = 0.07;    // momento em que o golpe começa a valer
const ATQ_FIM = 0.17;    // momento em que o golpe deixa de valer
const ATQ_ESPERA = 0.16; // pausa depois do golpe
const BUFFER = 0.14;     // aceita o comando um instante antes de poder executá-lo
const QUEDA_MAX = 1500;
const LIMITE = 320;      // margem fora da tela antes de perder a vida

/* Teclas: cada jogador usa 4 teclas (esquerda, direita, pular, atacar). e.code = tecla física */
const TECLAS = [
  { KeyA: 'esq', KeyD: 'dir', KeyW: 'pulo', KeyS: 'atq' },
  { ArrowLeft: 'esq', ArrowRight: 'dir', ArrowUp: 'pulo', ArrowDown: 'atq' },
  { KeyJ: 'esq', KeyL: 'dir', KeyI: 'pulo', KeyK: 'atq' },
  { KeyF: 'esq', KeyH: 'dir', KeyT: 'pulo', KeyG: 'atq', Numpad4: 'esq', Numpad6: 'dir', Numpad8: 'pulo', Numpad5: 'atq' },
];
const DICAS = [
  { mover: 'A D', pular: 'W', atacar: 'S' },
  { mover: '← →', pular: '↑', atacar: '↓' },
  { mover: 'J L', pular: 'I', atacar: 'K' },
  { mover: 'F H', pular: 'T', atacar: 'G' },
];
const DICA_SOLO = { mover: 'A D ou ← →', pular: 'W, ↑ ou Espaço', atacar: 'S, ↓ ou F' };

// Com 1 jogador, ele usa WASD e também as setas (mais Espaço para pular e F para atacar)
function mapaTeclas(n) {
  const mapa = {};
  TECLAS.slice(0, n).forEach((teclas, p) => {
    Object.entries(teclas).forEach(([k, acao]) => { mapa[k] = [p, acao]; });
  });
  if (n === 1) {
    Object.entries(TECLAS[1]).forEach(([k, acao]) => { mapa[k] = [0, acao]; });
    mapa.Space = [0, 'pulo'];
    mapa.KeyF = [0, 'atq'];
  }
  return mapa;
}

/* ───────────── Partida ───────────── */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const centro = (p) => (p.x0 + p.x1) / 2;

function novoLutador(i, bot, x, y, dir) {
  return {
    i, bot, x, y, vx: 0, vy: 0, dir,
    noChao: true, pulos: 2,
    dano: 0, vidas: VIDAS, kos: 0,
    atordoado: 0, atqT: -1, atqEspera: 0, acertou: [],
    invuln: 0, flash: 0, reaparece: 0,
    bufPulo: 0, bufAtq: 0,
    ultimo: -1, ultimoT: 0,
    ent: { esq: false, dir: false }, // direções seguradas (pular/atacar entram pelos buffers)
    ia: { t: 0, alvo: -1, alvoT: 0, destino: null, destinoT: 0 },
  };
}

function criarPartida(humanos) {
  return {
    humanos, relogio: 0, espera: CONTAGEM, contagem: CONTAGEM, parada: 0,
    fim: false, vencedor: null, tempo: 0, eliminados: [], efeitos: [],
    lutadores: INICIO.map(([x, y, dir], i) => novoLutador(i, i >= humanos, x, y, dir)),
  };
}

// Entrada de teclado/toque: acao = 'esq' | 'dir' | 'pulo' | 'atq'
function comando(g, i, acao, ativo) {
  const f = g && g.lutadores[i];
  if (!f || f.bot || f.vidas <= 0) return;
  if (acao === 'esq' || acao === 'dir') f.ent[acao] = ativo;
  else if (ativo && acao === 'pulo') f.bufPulo = BUFFER;
  else if (ativo && acao === 'atq') f.bufAtq = BUFFER;
}

function renascer(f) {
  f.x = 947 + (f.i - 1.5) * 70; // cai do alto sobre a plataforma central
  f.y = -140;
  f.vx = 0; f.vy = 0;
  f.dano = 0; f.atordoado = 0; f.atqT = -1;
  f.noChao = false; f.pulos = 2;
  f.invuln = 2.2; f.ultimo = -1;
  f.ia.destino = null; f.ia.t = 0;
}

function golpear(g, f, o) {
  f.acertou.push(o.i);
  o.dano += DANO_GOLPE;
  const kb = KB_BASE + o.dano * KB_ESC;
  o.vx = f.dir * kb * 0.85;
  o.vy = -kb * 0.6;
  o.noChao = false;
  o.atordoado = Math.min(0.55, 0.16 + o.dano * 0.0016);
  o.atqT = -1;
  o.flash = 0.14;
  o.ultimo = f.i;
  o.ultimoT = g.relogio;
  o.ia.destino = null;
  g.parada = 0.045;
  g.efeitos.push({ tipo: 'impacto', x: (f.x + o.x) / 2, y: o.y - 70, t: 0, dur: 0.25, cor: '#fff3a0' });
}

function nocaute(g, f) {
  g.efeitos.push({ tipo: 'ko', x: clamp(f.x, 0, LARGURA), y: clamp(f.y, 0, ALTURA), t: 0, dur: 0.7, cor: PERSONAGENS[f.i].cor });
  f.vidas -= 1;
  f.dano = 0;
  f.vx = 0; f.vy = 0;
  if (f.ultimo >= 0 && g.relogio - f.ultimoT < 5) g.lutadores[f.ultimo].kos += 1;
  if (f.vidas <= 0) g.eliminados.push(f.i);
  else f.reaparece = 1.3;
}

/* ───────────── Bots ───────────── */
// plataforma mais alta que está abaixo dos pés em (x, y); null se só houver vazio
function sob(x, y) {
  let r = null;
  for (const p of PLATAFORMAS) {
    if (p.y >= y - 4 && x >= p.x0 - 20 && x <= p.x1 + 20 && (!r || p.y < r.y)) r = p;
  }
  return r;
}

// plataforma mais fácil de alcançar para quem está fora do palco
function maisProxima(x, y) {
  let r = null;
  let m = Infinity;
  for (const p of PLATAFORMAS) {
    const dx = Math.max(p.x0 - x, 0, x - p.x1);
    const c = dx + Math.abs(p.y - y) * 0.6 + (p.y < y - 400 ? 400 : 0);
    if (c < m) { m = c; r = p; }
  }
  return r;
}

// degrau intermediário quando a plataforma de destino é alta demais para um pulo duplo
function intermediaria(de, para) {
  let r = null;
  let m = Infinity;
  for (const p of PLATAFORMAS) {
    if (p.y < de.y - 50 && de.y - p.y <= 400) {
      const d = Math.abs(centro(p) - centro(para));
      if (d < m) { m = d; r = p; }
    }
  }
  return r || para;
}

function escolherAlvo(g, f) {
  const a = f.ia;
  const atual = a.alvo >= 0 ? g.lutadores[a.alvo] : null;
  if (atual && atual.vidas > 0 && atual.reaparece <= 0 && g.relogio < a.alvoT) return atual;
  let melhor = null;
  let m = Infinity;
  for (const o of g.lutadores) {
    if (o === f || o.vidas <= 0 || o.reaparece > 0) continue;
    const d = Math.abs(o.x - f.x) + Math.abs(o.y - f.y) * 0.8 + Math.random() * 120 - o.dano * 1.5 + (o.invuln > 0 ? 300 : 0);
    if (d < m) { m = d; melhor = o; }
  }
  a.alvo = melhor ? melhor.i : -1;
  a.alvoT = g.relogio + 1.5 + Math.random() * 1.5;
  return melhor;
}

// Decide o que o bot faz (a cada ~0.1 s) e "aperta os botões" como um jogador faria
function pensar(g, f, dt) {
  const a = f.ia;
  const e = f.ent;
  a.t -= dt;
  if (a.t > 0) return;
  a.t = IA_REACAO[0] + Math.random() * (IA_REACAO[1] - IA_REACAO[0]);
  e.esq = false;
  e.dir = false;
  if (f.atordoado > 0) return;

  let mov = 0;
  let pular = false;
  let bater = false;
  const minha = sob(f.x, f.y);

  if (!minha) {
    // Fora do palco (ou atravessando um buraco): volta para a plataforma planejada, ou a mais próxima
    const t = a.destino && g.relogio < a.destinoT ? a.destino : maisProxima(f.x, f.y);
    const cx = centro(t);
    mov = Math.abs(cx - f.x) > 30 ? Math.sign(cx - f.x) : 0;
    const dx = Math.max(t.x0 - f.x, 0, f.x - t.x1);
    if (f.pulos > 0 && f.vy > -50 && f.y > t.y - 40 && dx < 520) pular = true;
  } else {
    const alvo = escolherAlvo(g, f);
    if (alvo) {
      const dx = alvo.x - f.x;
      const dy = alvo.y - f.y;
      const lado = Math.sign(dx);
      const dela = sob(alvo.x, alvo.y);
      let destino = dela && dela !== minha ? dela : null;
      if (destino && destino.y < minha.y - 50 && minha.y - destino.y > 400) destino = intermediaria(minha, destino);

      if (!destino || (Math.abs(dy) < 90 && Math.abs(dx) < 350)) {
        // LUTAR: chega perto, vira para o rival e bate
        if (Math.abs(dx) > ALCANCE * 0.8) mov = lado;
        else if (lado !== f.dir) mov = lado;
        if (Math.abs(dx) < ALCANCE + 10 && Math.abs(dy) < 110 && lado === f.dir && f.atqEspera <= 0 && Math.random() < 0.9) bater = true;
      } else if (destino.y < minha.y - 50) {
        // SUBIR: vai até perto da plataforma de cima, pula e usa o pulo duplo perto do topo
        const gx = clamp(alvo.x, destino.x0 + 40, destino.x1 - 40);
        if (Math.abs(gx - f.x) > 20) mov = Math.sign(gx - f.x);
        const dist = Math.max(destino.x0 - f.x, 0, f.x - destino.x1);
        if (f.noChao && dist < 110) pular = true;
        else if (!f.noChao && f.pulos > 0 && f.vy > -50 && f.y > destino.y - 20 && dist < 300) pular = true;
        if (pular) { a.destino = destino; a.destinoT = g.relogio + 1.8; }
      } else if (destino.y > minha.y + 50) {
        // DESCER: sai pela borda mais perto do rival que tenha plataforma embaixo
        const pe = sob(minha.x0 - 40, minha.y + 1);
        const pd = sob(minha.x1 + 40, minha.y + 1);
        const querE = alvo.x < f.x;
        let lado2 = 0;
        if (querE && pe) lado2 = -1;
        else if (!querE && pd) lado2 = 1;
        else if (pe) lado2 = -1;
        else if (pd) lado2 = 1;
        mov = lado2;
      } else {
        // ATRAVESSAR: mesma altura, outra plataforma — corre até a borda e pula o buraco
        mov = lado;
        const borda = mov > 0 ? minha.x1 - f.x : f.x - minha.x0;
        if (f.noChao && borda < 90) { pular = true; a.destino = destino; a.destinoT = g.relogio + 1.8; }
      }
    }
  }

  if (!pular && f.noChao && mov && !sob(f.x + mov * 60, f.y)) mov = 0; // não anda para o vazio
  e.esq = mov < 0;
  e.dir = mov > 0;
  if (pular) f.bufPulo = BUFFER;
  if (bater) f.bufAtq = BUFFER;
}

/* ───────────── Simulação ───────────── */
function atualizar(g, f, dt) {
  if (f.reaparece > 0) {
    f.reaparece -= dt;
    if (f.reaparece > 0) return false;
    renascer(f);
    return true;
  }
  if (f.bot) pensar(g, f, dt);
  let evento = false;
  f.atordoado = Math.max(0, f.atordoado - dt);
  f.atqEspera = Math.max(0, f.atqEspera - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.flash = Math.max(0, f.flash - dt);
  f.bufPulo -= dt;
  f.bufAtq -= dt;

  // movimento horizontal (sem controle enquanto está atordoado pelo golpe)
  const mov = (f.ent.dir ? 1 : 0) - (f.ent.esq ? 1 : 0);
  const livre = f.atordoado <= 0;
  if (livre) {
    f.vx += (mov * VEL * (f.atqT >= 0 ? 0.55 : 1) - f.vx) * Math.min(1, (f.noChao ? 16 : 7) * dt);
    if (mov && f.atqT < 0) f.dir = mov;
  } else {
    f.vx *= Math.max(0, 1 - (f.noChao ? 6 : 0.5) * dt);
  }

  // pulo e pulo duplo
  if (f.bufPulo > 0 && livre) {
    if (f.noChao) { f.vy = -PULO1; f.pulos = 1; f.noChao = false; f.bufPulo = 0; }
    else if (f.pulos > 0) { f.vy = -PULO2; f.pulos -= 1; f.bufPulo = 0; }
  }

  // golpe
  if (f.bufAtq > 0 && livre && f.atqT < 0 && f.atqEspera <= 0) {
    f.atqT = 0; f.acertou = []; f.atqEspera = ATQ_DUR + ATQ_ESPERA; f.bufAtq = 0;
  }
  if (f.atqT >= 0) {
    f.atqT += dt;
    if (f.atqT >= ATQ_DUR) f.atqT = -1;
  }

  // física + plataformas (só se pisa nelas caindo; dá para atravessar de baixo para cima)
  f.vy = Math.min(QUEDA_MAX, f.vy + GRAV * dt);
  const yAntes = f.y;
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  const estavaNoChao = f.noChao;
  f.noChao = false;
  if (f.vy >= 0) {
    for (const p of PLATAFORMAS) {
      if (yAntes <= p.y + 2 && f.y >= p.y && f.x >= p.x0 - 12 && f.x <= p.x1 + 12) {
        f.y = p.y; f.vy = 0; f.noChao = true;
        break;
      }
    }
  }
  if (f.noChao) f.pulos = 2;
  else if (estavaNoChao) f.pulos = Math.min(f.pulos, 1);

  // acerto do golpe
  if (f.atqT >= ATQ_INI && f.atqT <= ATQ_FIM) {
    const x0 = f.dir > 0 ? f.x + 10 : f.x - 10 - ALCANCE;
    const x1 = x0 + ALCANCE;
    for (const o of g.lutadores) {
      if (o === f || o.vidas <= 0 || o.reaparece > 0 || o.invuln > 0 || f.acertou.includes(o.i)) continue;
      if (o.x + MEIA_LARG > x0 && o.x - MEIA_LARG < x1 && o.y > f.y - 140 && o.y - ALTURA_CORPO < f.y - 5) {
        golpear(g, f, o);
        evento = true;
      }
    }
  }

  // jogado para fora da tela: perde uma vida
  if (f.x < -LIMITE || f.x > LARGURA + LIMITE || f.y > ALTURA + LIMITE || f.y < -LIMITE - 400) {
    nocaute(g, f);
    evento = true;
  }
  return evento;
}

// Avança a luta por dt segundos. Devolve true se o placar/contagem mudou (para redesenhar o topo).
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.espera > 0) {
    g.espera -= dt;
    const c = Math.max(0, Math.ceil(g.espera));
    const mudou = c !== g.contagem;
    g.contagem = c;
    return mudou;
  }
  if (g.parada > 0) { g.parada -= dt; return false; }
  let mudou = false;
  const seg = Math.floor(g.relogio);
  g.relogio += dt;
  if (Math.floor(g.relogio) !== seg) mudou = true;
  for (const f of g.lutadores) {
    if (f.vidas > 0 && atualizar(g, f, dt)) mudou = true;
  }
  g.efeitos = g.efeitos.filter((e) => (e.t += dt) < e.dur);
  const vivos = g.lutadores.filter((f) => f.vidas > 0);
  if (vivos.length <= 1) {
    g.fim = true;
    g.vencedor = vivos.length ? vivos[0].i : g.eliminados[g.eliminados.length - 1];
    g.tempo = g.relogio;
    mudou = true;
  }
  return mudou;
}

function resultado(g) {
  const ordem = [g.vencedor, ...g.eliminados.filter((i) => i !== g.vencedor).reverse()];
  const ranking = ordem.map((i) => {
    const f = g.lutadores[i];
    return { indice: i, nome: PERSONAGENS[i].nome, bot: f.bot, kos: f.kos, vidas: f.vidas };
  });
  return { vencedor: ranking[0].nome, indice: ranking[0].indice, bot: ranking[0].bot, tempo: g.tempo, ranking };
}

const formatar = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const nivelDano = (d) => (d < 30 ? 0 : d < 70 ? 1 : d < 110 ? 2 : 3);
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

// Cria a versão do sprite com contorno na cor do jogador (para aparecer sobre o fundo escuro)
// e a silhueta branca usada no "piscar" quando leva um golpe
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
  const flash = document.createElement('canvas');
  flash.width = w;
  flash.height = h;
  const fc = flash.getContext('2d');
  fc.drawImage(out, 0, 0);
  fc.globalCompositeOperation = 'source-in';
  fc.fillStyle = '#fff';
  fc.fillRect(0, 0, w, h);
  return { img: out, flash, aspecto: w / h };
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
      const a = await Promise.all(u.map((s, i) => (s
        ? carregar(s).then((img) => montarArte(img, PERSONAGENS[i].cor)).catch(() => null)
        : null)));
      if (vivo) setArte(a);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, arte];
}

/* ───────────── Desenho da arena (canvas) ───────────── */
const SPRITE_H = 170; // altura do personagem desenhado (unidades do mundo)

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

  // plataformas (cobrem exatamente as barras da imagem)
  for (const p of PLATAFORMAS) {
    const w = p.x1 - p.x0 + 12;
    const gr = ctx.createLinearGradient(0, p.y - 5, 0, p.y + 27);
    gr.addColorStop(0, '#9a92e6');
    gr.addColorStop(0.3, '#625ab4');
    gr.addColorStop(1, '#2a2760');
    ctx.fillStyle = gr;
    caminhoArredondado(ctx, p.x0 - 6, p.y - 5, w, 32, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(92, 225, 230, 0.3)';
    ctx.fillRect(p.x0, p.y - 9, w - 12, 4);
    ctx.fillStyle = '#5ce1e6';
    ctx.fillRect(p.x0 - 2, p.y - 5, w - 8, 5);
  }

  // lutadores
  for (const f of g.lutadores) {
    if (f.vidas <= 0 || f.reaparece > 0) continue;
    const cor = PERSONAGENS[f.i].cor;
    const piscando = f.invuln > 0 && Math.floor(g.relogio * 12) % 2 === 0;
    ctx.globalAlpha = piscando ? 0.4 : 1;

    if (f.noChao) {
      ctx.fillStyle = `${cor}99`;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y + 6, 44, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const a = arte[f.i];
    const andando = f.noChao && Math.abs(f.vx) > 60;
    const pula = andando ? Math.abs(Math.sin(g.relogio * 22)) * 8 : 0;
    ctx.save();
    ctx.translate(f.x, f.y + 6 - pula);
    ctx.scale(f.dir, 1);
    if (f.atqT >= 0) ctx.rotate(0.14);
    else if (f.atordoado > 0) ctx.rotate(-0.28);
    if (a) {
      const w = SPRITE_H * a.aspecto;
      ctx.drawImage(a.img, -w / 2, -SPRITE_H, w, SPRITE_H);
      if (f.flash > 0) {
        ctx.globalAlpha = 0.85;
        ctx.drawImage(a.flash, -w / 2, -SPRITE_H, w, SPRITE_H);
      }
    } else {
      ctx.fillStyle = f.flash > 0 ? '#fff' : cor;
      caminhoArredondado(ctx, -36, -ALTURA_CORPO, 72, ALTURA_CORPO, 16);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // golpe (arco na frente do lutador)
    if (f.atqT >= ATQ_INI - 0.03 && f.atqT <= ATQ_FIM + 0.05) {
      ctx.save();
      ctx.translate(f.x + f.dir * 36, f.y - 78);
      ctx.scale(f.dir, 1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-10, 0, 78, -1.05, 1.05);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 22;
      ctx.stroke();
      ctx.strokeStyle = cor;
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.restore();
    }

    // etiqueta acima da cabeça
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0a0a1a';
    const ty = Math.max(36, f.y - SPRITE_H - 14);
    const nome = f.bot ? 'Bot' : `J${f.i + 1}`;
    ctx.strokeText(nome, f.x, ty);
    ctx.fillStyle = cor;
    ctx.fillText(nome, f.x, ty);
  }

  // efeitos (impacto e nocaute)
  for (const e of g.efeitos) {
    const p = e.t / e.dur;
    const ko = e.tipo === 'ko';
    const n = ko ? 14 : 8;
    const r0 = ko ? 40 : 20;
    const r1 = ko ? 40 + 280 * p : 20 + 90 * p;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = 1 - p;
    ctx.lineCap = 'round';
    ctx.strokeStyle = e.cor;
    ctx.lineWidth = (ko ? 20 : 10) * (1 - p) + 3;
    for (let j = 0; j < n; j++) {
      const ang = (j / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`arena-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`arena-avatar arena-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
  );
}

// Botão de toque: segura para continuar (esquerda/direita), toca para pular/atacar
function Botao({ acao, rotulo, onAcao }) {
  const ativo = useRef(false);
  const [on, setOn] = useState(false);
  const apertar = (e) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (erro) { /* sem captura: segue assim mesmo */ }
    if (!ativo.current) { ativo.current = true; setOn(true); onAcao(true); }
  };
  const soltar = () => {
    if (ativo.current) { ativo.current = false; setOn(false); onAcao(false); }
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`arena-btn arena-btn--${acao}${on ? ' on' : ''}`}
      aria-label={rotulo}
      onPointerDown={apertar}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onLostPointerCapture={soltar}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

function Fim({ g, urls, onDeNovo, onMenu, onExit }) {
  const r = resultado(g);
  const v = r.ranking[0];
  const p = PERSONAGENS[v.indice];
  let titulo = `${v.nome} venceu!`;
  if (v.bot) titulo = `${v.nome} (bot) venceu!`;
  else if (g.humanos === 1) titulo = 'Você venceu!';
  return (
    <div className="arena-fim" role="dialog" aria-modal="true" aria-label="Fim da luta">
      <div className="arena-card-grande arena-vencedor" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="arena-titulo arena-titulo--fim">{titulo}</h2>
        <p className="arena-sub">Luta de {formatar(Math.floor(r.tempo))}</p>
        <ol className="arena-rank">
          {r.ranking.map((x, pos) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{pos + 1}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.kos} {x.kos === 1 ? 'nocaute' : 'nocautes'}</small>
            </li>
          ))}
        </ol>
        <div className="arena-acoes">
          <button type="button" className="arena-btn-menu arena-btn-menu--jogar" onClick={onDeNovo}>Lutar de novo</button>
          <button type="button" className="arena-btn-menu" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="arena-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function Arena({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // Se "humanos" (1 a 4) vier de fora, a quantidade já foi escolhida: o menu interno não aparece
  // e a partida começa direto, com bots nas vagas restantes. Sem essa prop, o menu continua como antes.
  const fixo = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 0;
  const [fase, setFase] = useState(fixo ? 'jogando' : 'menu'); // menu | jogando | fim
  const [humanos, setHumanos] = useState(fixo || 1);
  const [, redesenhar] = useReducer((n) => n + 1, 0);
  const jogo = useRef(null);   // estado da luta (muda a cada quadro, por isso fica fora do useState)
  if (fixo && !jogo.current) jogo.current = criarPartida(fixo);
  const canvasRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, arte] = useSprites(sprites);
  const arteRef = useRef([]);
  arteRef.current = arte;
  const fundo = "fundo.png"; // imagem de fundo da arena

  const iniciar = () => {
    jogo.current = criarPartida(humanos);
    setFase('jogando');
  };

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

  // Laço principal: simula a luta e desenha a arena a cada quadro
  useEffect(() => {
    if (fase === 'menu') return undefined;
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
      if (e.type === 'keyup') comando(jogo.current, alvo[0], alvo[1], false);
      else if (!e.repeat) comando(jogo.current, alvo[0], alvo[1], true);
    };
    const limpar = () => jogo.current.lutadores.forEach((f) => { f.ent.esq = false; f.ent.dir = false; });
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
      <div className="arena">
        <h1 className="arena-titulo">Arena</h1>
        <p className="arena-sub">Derrube os rivais para <b>fora do palco</b>!</p>
        <div className="arena-card-grande">
          <p className="arena-rotulo">Quantos jogadores?</p>
          <div className="arena-qtd" role="radiogroup" aria-label="Número de jogadores">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={humanos === n}
                className={`arena-btn-menu${humanos === n ? ' is-on' : ''}`}
                onClick={() => setHumanos(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <ul className="arena-slots">
            {PERSONAGENS.map((p, i) => {
              const d = humanos === 1 ? DICA_SOLO : DICAS[i];
              return (
                <li key={p.nome} className="arena-slot" style={{ '--cor': p.cor }}>
                  <Avatar img={urls[i]} p={p} />
                  <strong>{p.nome}</strong>
                  <span className="arena-slot__papel">{i < humanos ? 'Humano' : 'Bot'}</span>
                  {i < humanos && (
                    <span className="arena-teclas">
                      <i>Mover</i> {d.mover}<br /><i>Pular</i> {d.pular}<br /><i>Atacar</i> {d.atacar}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="arena-ajuda">
            Cada golpe soma dano (%): quanto maior, mais longe o rival voa. Cada um tem {VIDAS} vidas.
            {humanos < 4 ? ' As vagas livres são preenchidas por bots.' : ''}
          </p>
          <button type="button" className="arena-btn-menu arena-btn-menu--jogar" onClick={iniciar}>Lutar</button>
        </div>
        {onExit && <button type="button" className="arena-link" onClick={onExit}>← Voltar</button>}
      </div>
    );
  }

  const g = jogo.current;
  const comandoDe = (i, acao) => (ativo) => comando(jogo.current, i, acao, ativo);
  return (
    <div className="arena">
      <div className="arena-jogo">
        <header className="arena-hud">
          <button type="button" className="arena-btn-menu arena-btn-menu--mini" onClick={() => setFase('menu')}>Menu</button>
          <span className="arena-tempo">{formatar(Math.floor(g.relogio))}</span>
          <div className="arena-placar">
            {g.lutadores.map((f) => (
              <div key={f.i} className={`arena-card${f.vidas <= 0 ? ' fora' : ''}`} style={{ '--cor': PERSONAGENS[f.i].cor }}>
                <Avatar img={urls[f.i]} p={PERSONAGENS[f.i]} />
                <b className="arena-quem">{f.bot ? 'Bot' : `J${f.i + 1}`}</b>
                <span className="arena-dano" data-n={nivelDano(f.dano)}>{f.dano}%</span>
                <span className="arena-vidas">
                  {Array.from({ length: VIDAS }, (_, k) => <i key={k} className={k < f.vidas ? 'arena-vida' : 'arena-vida perdida'} />)}
                </span>
              </div>
            ))}
          </div>
        </header>

        <div className="arena-palco" style={fundo ? { backgroundImage: `url(${fundo})` } : undefined}>
          <canvas ref={canvasRef} className="arena-canvas" />
          {g.espera > 0 && <div key={g.contagem} className="arena-contagem">{g.contagem}</div>}
          {g.espera <= 0 && g.relogio < 1 && <div className="arena-contagem arena-contagem--lutar">Lutar!</div>}
        </div>

        <div className="arena-pads" data-n={g.humanos}>
          {g.lutadores.filter((f) => !f.bot).map((f) => (
            <div key={f.i} className="arena-ctl" style={{ '--cor': PERSONAGENS[f.i].cor }}>
              <span className="arena-ctl__id">J{f.i + 1}</span>
              <div className="arena-ctl__mov">
                <Botao acao="esq" rotulo="Esquerda" onAcao={comandoDe(f.i, 'esq')} />
                <Botao acao="dir" rotulo="Direita" onAcao={comandoDe(f.i, 'dir')} />
              </div>
              <div className="arena-ctl__acao">
                <Botao acao="pulo" rotulo="Pular" onAcao={comandoDe(f.i, 'pulo')} />
                <Botao acao="atq" rotulo="Atacar" onAcao={comandoDe(f.i, 'atq')} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={() => setFase('menu')} onExit={onExit} />
      )}
    </div>
  );
}