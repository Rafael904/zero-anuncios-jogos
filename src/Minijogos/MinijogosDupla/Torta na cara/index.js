import React, { useCallback, useEffect, useRef, useState } from "react";
import "./style.css";

// Personagens
import Jogador1 from "../../../Personagens/Jogador1.png";
import Jogador2 from "../../../Personagens/Jogador2.png";
import Jogador3 from "../../../Personagens/Jogador3.png";
import Jogador4 from "../../../Personagens/Jogador4.png";

/*
  TORTA NA CARA — minigame em dupla (2x2)
  Equipe 1 (J1 + J2, lado azul, à esquerda) contra Equipe 2 (J3 + J4, lado vermelho, à direita).
  Cada equipe fica no seu lado do cenário. As tortas ficam nos pontos pretos do cenário: pise num
  ponto para pegar uma torta e lance na dupla adversária. Vence quem acertar mais vezes.
  Cada torta usada volta ao seu ponto depois de alguns segundos.
*/

/* ===== Imagens (o jogo procura na própria pasta, então um nome diferente não quebra a compilação) =====
   cenário: arquivo com "cenario"/"cenário"/"fundo"/"mapa"/"campo"/"arena" no nome
   torta:   arquivo com "torta"/"pie" no nome
   Se não achar, o jogo desenha uma versão simples por código. */
function imagensDaPasta() {
  const achados = { cenario: null, torta: null };
  try {
    const ctx = require.context("./", false, /\.(png|jpe?g|webp|gif|svg)$/i);
    const url = (chave) => {
      const m = ctx(chave);
      return typeof m === "string" ? m : m && m.default;
    };
    for (const chave of ctx.keys()) {
      if (!achados.torta && /torta|pie/i.test(chave)) achados.torta = url(chave);
      else if (!achados.cenario && /cen[aá]rio|fundo|mapa|campo|arena/i.test(chave)) achados.cenario = url(chave);
    }
  } catch (e) {
    /* sem require.context: usa o desenho por código */
  }
  return achados;
}
const IMAGENS = imagensDaPasta();

/* ============================ CONFIGURAÇÕES ============================ */

const SPRITES_PADRAO = [Jogador1, Jogador2, Jogador3, Jogador4];

// O mundo tem metade do tamanho do cenário (1870 x 841)
const IMG_W = 1870;
const IMG_H = 841;
const ESC = 0.5;
const W = IMG_W * ESC;
const H = IMG_H * ESC;

const PR = 14; // raio de colisão do jogador
const SPRITE_H = 62; // altura desenhada do personagem
const PES = 8; // distância do centro de colisão até os pés

const VEL = 125; // velocidade do jogador (px/s)
const TEMPO_PARTIDA = 80; // segundos
const TORTA_VEL = 330; // velocidade da torta lançada
const TORTA_R = 11; // raio de acerto da torta
const TORTA_TAM = 32; // tamanho desenhado da torta lançada
const TORTA_PONTO_TAM = 38; // tamanho da torta parada no ponto
const ATORDOA = 0.8; // tempo que quem levou a torta fica atordoado
const INVULN = 1.2; // proteção depois de levar uma torta (evita acertos em sequência)
const REPOR = 2; // segundos para a torta voltar ao ponto depois de usada
const ALCANCE_COLETA = 24;
const ESPERA_LANCE = 0.35;
const FATOR_BOT = { facil: 0.75, medio: 0.88, dificil: 1 };
const ERRO_BOT = { facil: 0.3, medio: 0.16, dificil: 0.07 }; // erro de mira (radianos)
const ESQUIVA_BOT = { facil: 0.2, medio: 0.45, dificil: 0.7 }; // chance de desviar de uma torta

const COR_A = "#3d8bff";
const COR_B = "#ff4040";
const NOMES_EQUIPE = { A: "Equipe 1", B: "Equipe 2" };

// Quadras (parte do piso xadrez de cada equipe), medidas no cenário
const QUADRA = {
  A: { x1: 472 * ESC, x2: 832 * ESC },
  B: { x1: 1034 * ESC, x2: 1396 * ESC },
  y1: 24 * ESC,
  y2: 800 * ESC,
};

// Fornos nos cantos (ficam por cima do piso e bloqueiam a passagem) [x1, y1, x2, y2]
const FORNOS_IMG = [
  [370, 20, 525, 150],
  [370, 665, 525, 805],
  [1345, 20, 1500, 150],
  [1345, 665, 1500, 805],
];
const OBST = FORNOS_IMG.map(([a, b, c, d]) => ({ x1: a * ESC, y1: b * ESC, x2: c * ESC, y2: d * ESC }));

// Pontos pretos do cenário (onde ficam as tortas): 4 de cada lado. O jogo também "limpa" os
// quadrados pretos da imagem (pinta de piso por cima) para não sobrar nada depois que a torta sai.
const PONTOS_IMG = {
  A: { x: 500, ys: [211, 326, 440.5, 555] },
  B: { x: 1369.5, ys: [211, 326, 440.5, 555] },
};
const QUADRADOS_PRETOS = [172, 287, 401, 516].flatMap((y) => [
  // [x, y, largura, altura, deslocamento horizontal de onde copiar]
  [468, y, 70, 79, 120], // piso do lado azul (copia 2 casas do xadrez ao lado)
  [463, y, 5, 79, -8], // borda de madeira do lado azul
  [1331, y, 71, 79, -120], // piso do lado vermelho
  [1402, y, 5, 79, 8], // borda de madeira do lado vermelho
]);

// Onde cada jogador começa
const INICIO = [
  [330, 150], // J1
  [330, 270], // J2
  [604, 150], // J3
  [604, 270], // J4
];

const TECLAS = [
  { cima: "KeyW", baixo: "KeyS", esq: "KeyA", dir: "KeyD", acao: "Space", rotulo: "W A S D + Espaço" },
  { cima: "ArrowUp", baixo: "ArrowDown", esq: "ArrowLeft", dir: "ArrowRight", acao: "Enter", rotulo: "Setas + Enter" },
  { cima: "KeyI", baixo: "KeyK", esq: "KeyJ", dir: "KeyL", acao: "KeyU", rotulo: "I J K L + U" },
  { cima: "Numpad8", baixo: "Numpad5", esq: "Numpad4", dir: "Numpad6", acao: "Numpad0", rotulo: "Numpad 8 4 5 6 + 0" },
];
const TECLAS_BLOQUEADAS = new Set(TECLAS.flatMap((t) => [t.cima, t.baixo, t.esq, t.dir, t.acao]));

/* ============================== UTILITÁRIOS ============================ */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const aleatorio = (a, b) => a + Math.random() * (b - a);

function carregarImagem(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Reduz em etapas (metade por vez) para o pixel art não ficar serrilhado ao encolher
function reduzir(origem, alturaAlvo) {
  let atual = origem;
  while (atual.height / 2 >= alturaAlvo) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(atual.width / 2));
    c.height = Math.max(1, Math.round(atual.height / 2));
    const cx = c.getContext("2d");
    cx.imageSmoothingQuality = "high";
    cx.drawImage(atual, 0, 0, c.width, c.height);
    atual = c;
  }
  if (atual.height <= alturaAlvo) return atual;
  const c = document.createElement("canvas");
  c.height = alturaAlvo;
  c.width = Math.max(1, Math.round((atual.width * alturaAlvo) / atual.height));
  const cx = c.getContext("2d");
  cx.imageSmoothingQuality = "high";
  cx.drawImage(atual, 0, 0, c.width, c.height);
  return c;
}

// Remove o fundo claro e sem cor (branco/cinza, inclusive o "xadrez" de transparência embutido
// na imagem) ligado às bordas e corta as sobras. Serve para os personagens e para a torta.
function prepararSprite(img, alturaFinal) {
  if (!img) return null;
  const escala = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * escala));
  const h = Math.max(1, Math.round(img.naturalHeight * escala));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const cx = c.getContext("2d", { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);

  let dados;
  try {
    dados = cx.getImageData(0, 0, w, h);
  } catch (e) {
    return { canvas: c, aspecto: w / h };
  }
  const d = dados.data;
  const ehFundo = (p) => {
    if (d[p + 3] < 20) return true;
    const mn = Math.min(d[p], d[p + 1], d[p + 2]);
    const mx = Math.max(d[p], d[p + 1], d[p + 2]);
    return mn >= 215 && mx - mn <= 14; // quase branco, sem cor
  };

  // "balde de tinta" a partir das bordas: só apaga o fundo conectado ao exterior
  const visto = new Uint8Array(w * h);
  const pilha = [];
  for (let x = 0; x < w; x++) pilha.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) pilha.push(y * w, y * w + w - 1);
  while (pilha.length) {
    const i = pilha.pop();
    if (visto[i]) continue;
    visto[i] = 1;
    if (!ehFundo(i * 4)) continue;
    d[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) pilha.push(i - 1);
    if (x < w - 1) pilha.push(i + 1);
    if (i >= w) pilha.push(i - w);
    if (i < w * (h - 1)) pilha.push(i + w);
  }

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { canvas: c, aspecto: w / h };

  cx.putImageData(dados, 0, 0);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d").drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
  return { canvas: reduzir(out, alturaFinal), aspecto: cw / ch };
}

// Apaga os quadrados pretos do cenário (onde as tortas ficam) pintando por cima um pedaço do
// piso xadrez ao lado (o desenho se repete a cada 2 casas), para o ponto ficar limpo quando
// a torta é pega. Devolve um canvas com o cenário pronto.
function prepararCenario(img) {
  if (!img) return null;
  const f = img.naturalWidth / IMG_W;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext("2d");
  cx.drawImage(img, 0, 0);
  for (const [x, y, w, h, desloc] of QUADRADOS_PRETOS) {
    cx.drawImage(c, (x + desloc) * f, y * f, w * f, h * f, x * f, y * f, w * f, h * f);
  }
  return c;
}

// Garante sempre 4 jogadores: o que faltar vira bot. A quantidade de humanos recebida é
// sempre respeitada (no celular cada humano ganha o seu próprio joystick na tela).
function normalizarJogadores(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  const temId = arr.some((j) => j && j.id != null);
  let humanos = 0;
  return [0, 1, 2, 3].map((i) => {
    const dado = (temId ? arr.find((j) => j && j.id === i + 1) : arr[i]) || {};
    const tipo = dado.tipo === "humano" ? "humano" : "bot";
    const indiceHumano = tipo === "humano" ? humanos++ : -1;
    return { id: i + 1, tipo, sprite: dado.sprite || SPRITES_PADRAO[i], indiceHumano };
  });
}

/* ================================ JOGO ================================= */

function criarJogo(participantes, dificuldade) {
  const pontos = [];
  for (const lado of ["A", "B"]) {
    PONTOS_IMG[lado].ys.forEach((y) => {
      pontos.push({ lado, x: PONTOS_IMG[lado].x * ESC, y: y * ESC, cheia: true, espera: 0 });
    });
  }
  return {
    fase: "inicio", // inicio | jogando | fim
    dificuldade: FATOR_BOT[dificuldade] ? dificuldade : "medio",
    tempo: TEMPO_PARTIDA,
    morteSubita: false,
    placar: [0, 0], // acertos: [Equipe 1, Equipe 2]
    vencedor: null,
    relogio: 0,
    proxId: 1,
    pontos,
    tortas: [], // tortas voando
    efeitos: [],
    jogadores: participantes.map((j, i) => ({
      ...j,
      time: i < 2 ? "A" : "B",
      x: INICIO[i][0],
      y: INICIO[i][1],
      torta: false, // está segurando uma torta?
      ponto: -1, // de qual ponto veio a torta que segura
      espera: 0,
      atordoado: 0,
      invuln: 0,
      splat: 0,
      golpe: 0,
      anim: 0,
      acaoAntes: false,
      entrada: { x: 0, y: 0, acao: false },
      ia: { t: 0, destino: null, mira: 0, esq: {}, desvio: 0, dir: 0 },
    })),
  };
}

function estadoUi(jogo) {
  return {
    fase: jogo.fase,
    placar: [jogo.placar[0], jogo.placar[1]],
    tempo: Math.max(0, Math.ceil(jogo.tempo)),
    morteSubita: jogo.morteSubita,
    vencedor: jogo.vencedor,
  };
}

function texto(jogo, x, y, t, cor) {
  jogo.efeitos.push({ tipo: "texto", x, y, t: 0, dur: 1, texto: t, cor });
}

function encerrar(jogo, vencedor) {
  jogo.fase = "fim";
  jogo.vencedor = vencedor;
  jogo.jogadores.forEach((p) => {
    p.entrada.x = 0;
    p.entrada.y = 0;
    p.entrada.acao = false;
  });
}

const limitesDe = (p) => {
  const q = QUADRA[p.time];
  return { x1: q.x1 + PR, x2: q.x2 - PR, y1: QUADRA.y1 + PR, y2: QUADRA.y2 - PR };
};

function resolverObstaculos(p) {
  const lim = limitesDe(p);
  for (let it = 0; it < 2; it++) {
    for (const o of OBST) {
      const cx = clamp(p.x, o.x1, o.x2);
      const cy = clamp(p.y, o.y1, o.y2);
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d = Math.hypot(dx, dy);
      if (d >= PR) continue;
      if (d > 0.0001) {
        p.x += (dx / d) * (PR - d);
        p.y += (dy / d) * (PR - d);
      } else {
        const m = Math.min(p.x - o.x1, o.x2 - p.x, p.y - o.y1, o.y2 - p.y);
        if (m === p.x - o.x1) p.x = o.x1 - PR;
        else if (m === o.x2 - p.x) p.x = o.x2 + PR;
        else if (m === p.y - o.y1) p.y = o.y1 - PR;
        else p.y = o.y2 + PR;
      }
    }
    p.x = clamp(p.x, lim.x1, lim.x2);
    p.y = clamp(p.y, lim.y1, lim.y2);
  }
}

// Solta a torta que o jogador segura (ao lançar ou ao levar um acerto) e manda o ponto repor
function largarTorta(jogo, p) {
  if (!p.torta) return;
  p.torta = false;
  const ponto = jogo.pontos[p.ponto];
  if (ponto) ponto.espera = REPOR;
  p.ponto = -1;
}

function inimigosDe(jogo, p) {
  return jogo.jogadores.filter((o) => o.time !== p.time);
}

// Lança a torta. Com cima/baixo apertado, a torta sai inclinada para esse lado; sem direção,
// a mira automática vai no rival mais próximo (sempre para o lado do adversário).
function lancar(jogo, p) {
  if (!p.torta || p.espera > 0 || p.atordoado > 0) return;
  const lado = p.time === "A" ? 1 : -1;
  let vx = lado;
  let vy = 0;
  if (Math.abs(p.entrada.y) > 0.35) {
    vy = p.entrada.y * 0.8;
  } else {
    let alvo = null;
    let md = Infinity;
    for (const o of inimigosDe(jogo, p)) {
      const d = dist(p, o) + (o.atordoado > 0 || o.invuln > 0 ? 120 : 0);
      if (d < md) {
        md = d;
        alvo = o;
      }
    }
    if (alvo && (alvo.x - p.x) * lado > 20) {
      vx = alvo.x - p.x;
      vy = alvo.y - p.y;
    }
  }
  // limita o ângulo (a torta sempre segue para a frente)
  const n0 = Math.hypot(vx, vy) || 1;
  vx /= n0;
  vy /= n0;
  const maxVy = 1.2 * Math.abs(vx);
  if (Math.abs(vy) > maxVy) vy = Math.sign(vy) * maxVy;
  let ang = Math.atan2(vy, vx * lado) ;
  if (p.tipo === "bot") ang += aleatorio(-ERRO_BOT[jogo.dificuldade], ERRO_BOT[jogo.dificuldade]);
  ang = clamp(ang, -1.0, 1.0);
  const dirX = Math.cos(ang) * lado;
  const dirY = Math.sin(ang);

  jogo.tortas.push({
    id: jogo.proxId++,
    time: p.time,
    x: p.x + dirX * (PR + 4),
    y: p.y - 6,
    vx: dirX * TORTA_VEL,
    vy: dirY * TORTA_VEL,
    rot: Math.random() * 6,
  });
  largarTorta(jogo, p);
  p.espera = ESPERA_LANCE;
  p.golpe = 0.2;
}

function acertou(jogo, torta, alvo) {
  const idx = torta.time === "A" ? 0 : 1;
  jogo.placar[idx] += 1;
  alvo.atordoado = ATORDOA;
  alvo.invuln = INVULN;
  alvo.splat = 1.8;
  largarTorta(jogo, alvo);
  jogo.efeitos.push({ tipo: "anel", x: alvo.x, y: alvo.y - 20, t: 0, dur: 0.45, cor: "#fff3c4" });
  texto(jogo, alvo.x, alvo.y - SPRITE_H, "+1", torta.time === "A" ? COR_A : COR_B);
}

/* ================================== BOTS ================================== */

function decidirBot(jogo, p) {
  const ia = p.ia;
  const q = QUADRA[p.time];
  const lado = p.time === "A" ? 1 : -1;
  const parceiro = jogo.jogadores.find((o) => o !== p && o.time === p.time);

  if (!p.torta) {
    // vai até a torta mais próxima do seu lado (deixa para o parceiro a que ele alcança bem antes)
    let melhor = null;
    let md = Infinity;
    for (const pt of jogo.pontos) {
      if (pt.lado !== p.time || !pt.cheia) continue;
      const d = Math.hypot(pt.x - p.x, pt.y - p.y);
      if (parceiro && !parceiro.torta && Math.hypot(pt.x - parceiro.x, pt.y - parceiro.y) < d * 0.6) continue;
      if (d < md) {
        md = d;
        melhor = pt;
      }
    }
    ia.destino = melhor ? { x: melhor.x, y: melhor.y } : { x: (q.x1 + q.x2) / 2, y: (QUADRA.y1 + QUADRA.y2) / 2 };
    ia.mira = aleatorio(0.25, 0.8) / FATOR_BOT[jogo.dificuldade];
    return;
  }
  // com torta: vai para a frente e se alinha com um rival
  const inimigos = inimigosDe(jogo, p);
  let alvo = null;
  let md = Infinity;
  for (const o of inimigos) {
    const d = Math.abs(o.y - p.y) + (o.atordoado > 0 || o.invuln > 0 ? 200 : 0);
    if (d < md) {
      md = d;
      alvo = o;
    }
  }
  const frente = lado === 1 ? q.x2 - 40 - aleatorio(0, 40) : q.x1 + 40 + aleatorio(0, 40);
  ia.destino = { x: frente, y: alvo ? alvo.y : p.y };
  ia.alvo = alvo;
}

function iaBot(jogo, p, dt) {
  const ia = p.ia;
  const e = p.entrada;
  const fator = FATOR_BOT[jogo.dificuldade];
  ia.t -= dt;
  if (ia.t <= 0) {
    ia.t = aleatorio(0.15, 0.3);
    decidirBot(jogo, p);
  }
  e.acao = false;
  e.x = 0;
  e.y = 0;
  if (p.atordoado > 0) return;

  // desvia das tortas que vêm na sua direção (decide uma vez por torta se vai conseguir desviar)
  let esquiva = 0;
  for (const t of jogo.tortas) {
    if (t.time === p.time) continue;
    const tc = (p.x - t.x) / (t.vx || 1e-6);
    if (tc <= 0 || tc > 0.9) continue;
    const yb = t.y + t.vy * tc;
    if (Math.abs(yb - p.y) > PR + TORTA_R + 8) continue;
    if (ia.esq[t.id] === undefined) ia.esq[t.id] = Math.random() < ESQUIVA_BOT[jogo.dificuldade];
    if (ia.esq[t.id]) {
      let s = Math.sign(p.y - yb) || (Math.random() < 0.5 ? 1 : -1);
      const lim = limitesDe(p);
      if ((s > 0 && p.y > lim.y2 - 8) || (s < 0 && p.y < lim.y1 + 8)) s = -s;
      esquiva = s;
    }
  }
  if (esquiva) {
    e.y = esquiva;
    return;
  }

  // anda até o destino
  const d = ia.destino;
  if (d) {
    const dx = d.x - p.x;
    const dy = d.y - p.y;
    const dd = Math.hypot(dx, dy);
    if (dd > 5) {
      e.x = (dx / dd) * Math.min(1, dd / 20);
      e.y = (dy / dd) * Math.min(1, dd / 20);
    }
  }
  // lança quando estiver alinhado com o rival (depois de um pequeno tempo de reação)
  if (p.torta && p.espera <= 0) {
    ia.mira -= dt;
    const alinhado = ia.alvo && Math.abs(ia.alvo.y - p.y) < 30;
    if (ia.mira <= 0 && (alinhado || ia.mira < -1.2)) {
      e.acao = true;
      ia.mira = aleatorio(0.35, 0.9) / fator;
    }
  }
}

/* ============================== ATUALIZAÇÃO ============================== */

function lerEntrada(p, teclas, toque) {
  const t = TECLAS[p.indiceHumano];
  let x = (teclas.has(t.dir) ? 1 : 0) - (teclas.has(t.esq) ? 1 : 0);
  let y = (teclas.has(t.baixo) ? 1 : 0) - (teclas.has(t.cima) ? 1 : 0);
  if (x || y) {
    const n = Math.hypot(x, y);
    x /= n;
    y /= n;
  } else if (toque) {
    x = toque.x;
    y = toque.y;
  }
  p.entrada.x = x;
  p.entrada.y = y;
  p.entrada.acao = teclas.has(t.acao) || !!(toque && toque.acao);
}

function atualizar(jogo, dt, teclas, toques) {
  // efeitos visuais seguem animando em qualquer fase
  jogo.efeitos = jogo.efeitos.filter((e) => (e.t += dt) < e.dur);
  jogo.relogio += dt;
  if (jogo.fase !== "jogando") return;

  if (!jogo.morteSubita) jogo.tempo = Math.max(0, jogo.tempo - dt);

  // as tortas usadas voltam aos pontos
  for (const pt of jogo.pontos) {
    if (!pt.cheia && !jogo.jogadores.some((j) => j.torta && jogo.pontos[j.ponto] === pt) && pt.espera > 0) {
      pt.espera -= dt;
      if (pt.espera <= 0) pt.cheia = true;
    }
  }

  const js = jogo.jogadores;
  for (const p of js) {
    if (p.tipo === "humano") lerEntrada(p, teclas, toques[p.indiceHumano]);
    else iaBot(jogo, p, dt);

    p.espera = Math.max(0, p.espera - dt);
    p.atordoado = Math.max(0, p.atordoado - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.splat = Math.max(0, p.splat - dt);
    p.golpe = Math.max(0, p.golpe - dt);

    const fator = p.tipo === "bot" ? FATOR_BOT[jogo.dificuldade] : 1;
    const livre = p.atordoado <= 0;
    const vx = livre ? p.entrada.x * VEL * fator : 0;
    const vy = livre ? p.entrada.y * VEL * fator : 0;
    p.x += vx * dt;
    p.y += vy * dt;
    if (vx || vy) p.anim += dt;
    resolverObstaculos(p);
  }

  // parceiros não se atravessam
  const [a, b] = [js[0], js[1]];
  const [c, d] = [js[2], js[3]];
  for (const [m, n] of [[a, b], [c, d]]) {
    const dx = n.x - m.x;
    const dy = n.y - m.y;
    const dd = Math.hypot(dx, dy);
    const minimo = PR * 1.6;
    if (dd < minimo && dd > 0.0001) {
      const f = (minimo - dd) / 2;
      m.x -= (dx / dd) * f;
      m.y -= (dy / dd) * f;
      n.x += (dx / dd) * f;
      n.y += (dy / dd) * f;
    }
  }
  js.forEach(resolverObstaculos);

  for (const p of js) {
    // lançar: só no instante em que o botão é apertado
    if (p.entrada.acao && !p.acaoAntes) lancar(jogo, p);
    p.acaoAntes = p.entrada.acao;

    // pegar torta no ponto
    if (!p.torta && p.atordoado <= 0) {
      for (let i = 0; i < jogo.pontos.length; i++) {
        const pt = jogo.pontos[i];
        if (pt.lado === p.time && pt.cheia && Math.hypot(pt.x - p.x, pt.y - p.y) < ALCANCE_COLETA) {
          pt.cheia = false;
          p.torta = true;
          p.ponto = i;
          break;
        }
      }
    }
  }

  // tortas voando
  const sobra = [];
  for (const t of jogo.tortas) {
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.rot += dt * 9;
    let usada = false;
    for (const o of js) {
      if (o.time === t.time || o.invuln > 0) continue;
      if (Math.hypot(o.x - t.x, o.y - (t.y + 4)) < TORTA_R + PR * 0.9) {
        acertou(jogo, t, o);
        usada = true;
        break;
      }
    }
    if (usada) continue;
    const fim = t.vx > 0 ? t.x > QUADRA.B.x2 + 6 : t.x < QUADRA.A.x1 - 6;
    if (fim || t.y < QUADRA.y1 - 8 || t.y > QUADRA.y2 + 8) {
      // errou: espatifa no fundo da quadra
      jogo.efeitos.push({ tipo: "mancha", x: clamp(t.x, QUADRA.A.x1, QUADRA.B.x2), y: clamp(t.y, QUADRA.y1, QUADRA.y2), t: 0, dur: 1.6 });
      continue;
    }
    sobra.push(t);
  }
  jogo.tortas = sobra;

  // fim de jogo: mais acertos vence; empate no tempo = morte súbita (o próximo acerto decide)
  const [pa, pb] = jogo.placar;
  if (jogo.tempo <= 0) {
    if (pa !== pb) encerrar(jogo, pa > pb ? "A" : "B");
    else jogo.morteSubita = true;
  }
  if (jogo.morteSubita && pa !== pb) encerrar(jogo, pa > pb ? "A" : "B");
}

/* ================================ DESENHO ================================ */

function desenharTorta(ctx, img, x, y, tam, rot) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (img) {
    const w = tam;
    const h = tam / img.aspecto;
    ctx.drawImage(img.canvas, -w / 2, -h / 2, w, h);
  } else {
    // sem a imagem: torta desenhada por código
    ctx.fillStyle = "#c98a3b";
    ctx.beginPath();
    ctx.ellipse(0, 2, tam * 0.5, tam * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0b860";
    ctx.beginPath();
    ctx.ellipse(0, -1, tam * 0.44, tam * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b8741f";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-tam * 0.3, -2);
    ctx.lineTo(tam * 0.3, 0);
    ctx.moveTo(-tam * 0.1, -tam * 0.2);
    ctx.lineTo(tam * 0.1, tam * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

// Creme espalhado no rosto de quem levou a torta (k: de 1 até 0, vai sumindo no fim)
function desenharCreme(ctx, x, y, k) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 2);
  ctx.fillStyle = "#fff4d6";
  ctx.strokeStyle = "#e0b867";
  ctx.lineWidth = 1.4;
  const bolhas = [[0, 0, 10], [-8, -3, 6], [7, -4, 6.5], [-6, 6, 5], [6, 6, 5], [0, -9, 4.5]];
  for (const [dx, dy, r] of bolhas) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // gotas escorrendo e farelos de massa
  ctx.fillStyle = "#fff4d6";
  const escorre = (1 - k) * 8 + 8;
  ctx.fillRect(x - 6, y + 8, 4, escorre);
  ctx.fillRect(x + 3, y + 8, 4, escorre * 0.7);
  ctx.fillStyle = "#d9a24a";
  ctx.fillRect(x - 9, y - 6, 3, 3);
  ctx.fillRect(x + 8, y + 1, 3, 3);
  ctx.restore();
}

function desenharJogador(ctx, p, sprite, torta) {
  const pes = p.y + PES;
  const cor = p.time === "A" ? COR_A : COR_B;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, pes - 1, PR + 1, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const piscando = p.invuln > 0 && p.atordoado <= 0 && Math.floor(p.invuln * 10) % 2 === 0;
  const balanco = p.atordoado > 0 ? 0 : Math.abs(Math.sin(p.anim * 12)) * (p.entrada.x || p.entrada.y ? 3 : 0);
  ctx.save();
  ctx.globalAlpha = piscando ? 0.45 : 1;
  ctx.translate(p.x, pes - balanco);
  if (p.atordoado > 0) ctx.rotate(Math.sin(p.atordoado * 30) * 0.12);
  if (sprite) {
    const h = SPRITE_H;
    const w = h * sprite.aspecto;
    ctx.drawImage(sprite.canvas, -w / 2, -h, w, h);
  } else {
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.arc(0, -PR, PR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (p.splat > 0) desenharCreme(ctx, p.x, pes - SPRITE_H * 0.72, Math.min(1, p.splat / 0.6));

  let topo = pes - SPRITE_H - 4;
  if (p.torta) {
    desenharTorta(ctx, torta, p.x, topo - 8, 30, 0);
    topo -= 20;
  }
  if (p.tipo === "humano") {
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = "#fff";
    const ty = Math.max(12, topo);
    ctx.strokeText(`J${p.id}`, p.x, ty);
    ctx.fillText(`J${p.id}`, p.x, ty);
  }
}

function desenharEfeitos(ctx, jogo) {
  for (const e of jogo.efeitos) {
    const k = e.t / e.dur;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    if (e.tipo === "anel") {
      ctx.strokeStyle = e.cor;
      ctx.lineWidth = 5 * (1 - k) + 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 14 + k * 50, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.tipo === "mancha") {
      ctx.fillStyle = "#fff4d6";
      ctx.strokeStyle = "#e0b867";
      ctx.lineWidth = 1.5;
      for (const [dx, dy, r] of [[0, 0, 11], [-9, 4, 6], [9, -3, 6], [3, 9, 5]]) {
        ctx.beginPath();
        ctx.arc(e.x + dx, e.y + dy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.fillStyle = e.cor;
      ctx.strokeText(e.texto, e.x, e.y - k * 30);
      ctx.fillText(e.texto, e.x, e.y - k * 30);
    }
    ctx.restore();
  }
}

// Cenário simples por código (só aparece se a imagem do cenário não for encontrada)
function desenharCenarioPadrao(ctx) {
  ctx.fillStyle = "#4cc14a";
  ctx.fillRect(0, 0, W, H);
  const lado = (q, cor) => {
    ctx.fillStyle = cor;
    ctx.fillRect(q.x1 - 14, QUADRA.y1 - 12, q.x2 - q.x1 + 28, QUADRA.y2 - QUADRA.y1 + 24);
    for (let y = QUADRA.y1; y < QUADRA.y2; y += 30) {
      for (let x = q.x1; x < q.x2; x += 30) {
        ctx.fillStyle = ((x - q.x1) / 30 + (y - QUADRA.y1) / 30) % 2 < 1 ? "#fcdcbe" : "#efb9a5";
        ctx.fillRect(x, y, 30, 30);
      }
    }
  };
  lado(QUADRA.A, COR_A);
  lado(QUADRA.B, COR_B);
  ctx.fillStyle = "#7b5e8c";
  ctx.fillRect(QUADRA.A.x2 + 14, 0, QUADRA.B.x1 - QUADRA.A.x2 - 28, H);
}

function desenhar(ctx, jogo, assets, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (assets.cenario) ctx.drawImage(assets.cenario, 0, 0, W, H);
  else desenharCenarioPadrao(ctx);

  // manchas no chão ficam por baixo de tudo
  for (const e of jogo.efeitos) if (e.tipo === "mancha") desenharEfeitos(ctx, { efeitos: [e] });

  // tortas paradas nos pontos
  for (const pt of jogo.pontos) {
    if (!pt.cheia) continue;
    const pulso = Math.sin(jogo.relogio * 3 + pt.y) * 1.2;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + 12, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    desenharTorta(ctx, assets.torta, pt.x, pt.y - 1 + pulso, TORTA_PONTO_TAM, 0);
  }

  // jogadores e tortas voando, em ordem de profundidade
  const itens = [];
  for (const p of jogo.jogadores) {
    itens.push({ y: p.y + PES, desenhar: () => desenharJogador(ctx, p, assets.sprites[p.id - 1], assets.torta) });
  }
  for (const t of jogo.tortas) {
    itens.push({
      y: t.y + 14,
      desenhar: () => {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + 14, 11, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        desenharTorta(ctx, assets.torta, t.x, t.y, TORTA_TAM, t.rot);
      },
    });
  }
  itens.sort((a, c) => a.y - c.y);
  itens.forEach((it) => it.desenhar());
  desenharEfeitos(ctx, { efeitos: jogo.efeitos.filter((e) => e.tipo !== "mancha") });
}

/* ============================ CONTROLES DE TOQUE ======================== */


function Joystick({ onMover, rotulo }) {
  const baseRef = useRef(null);
  const ativoRef = useRef(null); // id do ponteiro que está segurando o joystick
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const calcular = (e) => {
    const r = baseRef.current.getBoundingClientRect();
    const raio = r.width / 2;
    let dx = e.clientX - (r.left + raio);
    let dy = e.clientY - (r.top + raio);
    const d = Math.hypot(dx, dy);
    if (d > raio) {
      dx = (dx / d) * raio;
      dy = (dy / d) * raio;
    }
    setKnob({ x: dx, y: dy });
    // zona morta pequena para o dedo parado não "andar" sozinho
    if (Math.hypot(dx, dy) < raio * 0.15) onMover({ x: 0, y: 0 });
    else onMover({ x: dx / raio, y: dy / raio });
  };

  const soltar = (e) => {
    if (e && ativoRef.current !== null && e.pointerId !== ativoRef.current) return;
    ativoRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMover({ x: 0, y: 0 });
  };

  return (
    <div
      ref={baseRef}
      className="tn-joy"
      role="group"
      aria-label={rotulo}
      onPointerDown={(e) => {
        if (ativoRef.current !== null) return;
        ativoRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (err) {
          /* sem captura: o movimento continua funcionando dentro do joystick */
        }
        calcular(e);
      }}
      onPointerMove={(e) => {
        if (ativoRef.current === e.pointerId) calcular(e);
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onLostPointerCapture={soltar}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="tn-joy-knob"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function BotaoAcao({ onEstado }) {
  const [pressionado, setPressionado] = useState(false);
  const mudar = (valor) => {
    setPressionado(valor);
    onEstado(valor);
  };
  return (
    <button
      type="button"
      className={`tn-acao${pressionado ? " tn-acao-on" : ""}`}
      aria-label="Lançar torta"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch (err) {
          /* sem captura: o botão ainda responde ao soltar dentro dele */
        }
        mudar(true);
      }}
      onPointerUp={() => mudar(false)}
      onPointerCancel={() => mudar(false)}
      onLostPointerCapture={() => mudar(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      LANÇAR
    </button>
  );
}

// Controles na tela de um humano. `parte` permite separar o joystick (esquerda) do botão de
// ação (direita) quando só há um humano, que é a posição natural para jogar no celular.
function Pad({ jogador, toque, parte }) {
  return (
    <div className={`tn-pad tn-pad-j${jogador.id} tn-pad-${jogador.time === "A" ? "a" : "b"} tn-pad-${parte}`}>
      <span className="tn-pad-rotulo">J{jogador.id}</span>
      {parte !== "acao" && (
        <Joystick
          rotulo={`Mover o jogador ${jogador.id}`}
          onMover={(v) => {
            toque.x = v.x;
            toque.y = v.y;
          }}
        />
      )}
      {parte !== "joystick" && (
        <BotaoAcao
          onEstado={(v) => {
            toque.acao = v;
          }}
        />
      )}
    </div>
  );
}

/* ============================== COMPONENTE ============================== */

// Celular/tablet: mostra os controles na tela por padrão
function detectarToque() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return (
    window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches
  );
}

/*
  Props:
  - jogadores: lista com os 4 participantes [{ id, tipo: "humano" | "bot", sprite? }].
    Equipe 1 = jogadores 1 e 2 (lado azul, esquerda), Equipe 2 = jogadores 3 e 4 (lado vermelho, direita).
    Quem faltar na lista vira bot. Sem a lista, o jogo pergunta quantos humanos serão.
  - onFim(vencedor, placar): chamado no botão "Continuar" ao fim da partida
    (vencedor "A" ou "B"; placar { A, B } = quantas vezes cada equipe acertou a rival).
  - onSair(): opcional; se vier, aparece o botão de sair no placar.
  - dificuldade: "facil" | "medio" | "dificil" (só afeta os bots).
*/
export default function TortaNaCara({ jogadores = [], onFim, onSair, dificuldade = "medio" }) {
  const informado = Array.isArray(jogadores) && jogadores.length > 0;
  const [escolhaHumanos, setEscolhaHumanos] = useState(null);
  const perguntar = !informado && escolhaHumanos === null;
  const listaJogadores = informado
    ? jogadores
    : [0, 1, 2, 3].map((i) => ({ id: i + 1, tipo: i < (escolhaHumanos || 0) ? "humano" : "bot" }));
  const participantes = normalizarJogadores(listaJogadores);
  const assinatura = participantes.map((j) => (j.tipo === "humano" ? "H" : "B")).join("");

  // O jogo é recriado se a configuração de humanos/bots mudar
  const jogoRef = useRef(null);
  if (!jogoRef.current || jogoRef.current.assinatura !== assinatura) {
    jogoRef.current = criarJogo(participantes, dificuldade);
    jogoRef.current.assinatura = assinatura;
  }

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const assetsRef = useRef({ cenario: null, torta: null, sprites: [] });
  const teclasRef = useRef(new Set());
  const toquesRef = useRef([0, 1, 2, 3].map(() => ({ x: 0, y: 0, acao: false })));
  const chaveRef = useRef("");
  const onFimRef = useRef(onFim);
  onFimRef.current = onFim;

  const [ui, setUi] = useState(() => estadoUi(jogoRef.current));
  const [ehToque] = useState(detectarToque);
  const [padsLigados, setPadsLigados] = useState(ehToque);

  const sincronizar = useCallback(() => {
    const j = jogoRef.current;
    const chave = [j.fase, j.placar[0], j.placar[1], Math.ceil(j.tempo), j.morteSubita].join("|");
    if (chave !== chaveRef.current) {
      chaveRef.current = chave;
      setUi(estadoUi(j));
    }
  }, []);

  // carrega imagens
  const spritesChave = participantes.map((j) => j.sprite).join("|");
  useEffect(() => {
    let ativo = true;
    const fontes = [IMAGENS.cenario, IMAGENS.torta, ...jogoRef.current.jogadores.map((j) => j.sprite)];
    Promise.all(fontes.map(carregarImagem)).then(([cenario, torta, ...sprites]) => {
      if (!ativo) return;
      assetsRef.current = {
        cenario: prepararCenario(cenario),
        torta: prepararSprite(torta, 96),
        sprites: sprites.map((s) => prepararSprite(s, SPRITE_H * 2)),
      };
    });
    return () => {
      ativo = false;
    };
  }, [spritesChave]);

  // teclado
  useEffect(() => {
    const down = (e) => {
      teclasRef.current.add(e.code);
      if (TECLAS_BLOQUEADAS.has(e.code) && jogoRef.current.fase === "jogando") e.preventDefault();
    };
    const up = (e) => teclasRef.current.delete(e.code);
    const limpar = () => teclasRef.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", limpar);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", limpar);
    };
  }, []);

  // evita rolagem, zoom por gesto e menu de segurar durante a partida (celular)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const bloquear = (e) => {
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove", bloquear, { passive: false });
    el.addEventListener("gesturestart", bloquear);
    el.addEventListener("gesturechange", bloquear);
    return () => {
      el.removeEventListener("touchmove", bloquear);
      el.removeEventListener("gesturestart", bloquear);
      el.removeEventListener("gesturechange", bloquear);
    };
  }, [perguntar]);

  // loop do jogo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined; // ainda na tela de quantidade de jogadores
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.imageSmoothingQuality = "high";

    let raf;
    let ultimo = performance.now();
    const loop = (agora) => {
      const dt = Math.min(0.033, (agora - ultimo) / 1000);
      ultimo = agora;
      const jogo = jogoRef.current;
      atualizar(jogo, dt, teclasRef.current, toquesRef.current);
      desenhar(ctx, jogo, assetsRef.current, dpr);
      sincronizar();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [sincronizar, perguntar]);

  const limparControles = () => {
    teclasRef.current.clear();
    toquesRef.current.forEach((t) => {
      t.x = 0;
      t.y = 0;
      t.acao = false;
    });
  };

  const iniciar = () => {
    jogoRef.current.fase = "jogando";
    sincronizar();
  };

  // nova partida com os mesmos participantes (humanos e bots continuam como estavam)
  const reiniciar = () => {
    const novo = criarJogo(normalizarJogadores(listaJogadores), dificuldade);
    novo.assinatura = assinatura;
    novo.fase = "jogando";
    jogoRef.current = novo;
    limparControles();
    sincronizar();
  };

  const finalizar = () => {
    const [a, b] = ui.placar;
    onFimRef.current?.(ui.vencedor, { A: a, B: b });
  };

  const humanos = jogoRef.current.jogadores.filter((j) => j.tipo === "humano");
  const mostrarPads = padsLigados && humanos.length > 0;
  const dividido = humanos.length === 1; // um humano só: joystick à esquerda, ação à direita
  const padsEsq = dividido
    ? [{ j: humanos[0], parte: "joystick" }]
    : humanos.filter((j) => j.time === "A").map((j) => ({ j, parte: "tudo" }));
  const padsDir = dividido
    ? [{ j: humanos[0], parte: "acao" }]
    : humanos.filter((j) => j.time === "B").map((j) => ({ j, parte: "tudo" }));
  const renderPads = (lista) =>
    lista.map(({ j, parte }) => (
      <Pad key={`${j.id}-${parte}`} jogador={j} parte={parte} toque={toquesRef.current[j.indiceHumano]} />
    ));

  const formatarTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  if (perguntar) {
    return (
      <div className="tn-container">
        <div className="tn-pergunta">
          <h2>Quantos jogadores humanos?</h2>
          <p>As vagas que sobrarem serão preenchidas por bots (sempre 4 jogando).</p>
          <div className="tn-pergunta-grade">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" className="tn-btn" onClick={() => setEscolhaHumanos(n)}>
                {n} {n === 1 ? "humano" : "humanos"}
              </button>
            ))}
          </div>
          {onSair && (
            <button type="button" className="tn-btn tn-btn-sec" onClick={onSair}>
              Voltar
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`tn-container${mostrarPads ? " tn-com-pads" : ""}`}
      style={{
        "--tn-esq": padsEsq.length ? "var(--tn-col)" : "0px",
        "--tn-dir": padsDir.length ? "var(--tn-col)" : "0px",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="tn-palco">
        <div className={`tn-lado tn-lado-esq tn-lado-${padsEsq.length}`}>{mostrarPads && renderPads(padsEsq)}</div>

        <div className="tn-centro">
          <div className="tn-placar">
            {onSair && (
              <button type="button" className="tn-icone" onClick={onSair} aria-label="Sair do jogo">
                ✕
              </button>
            )}
            <div className="tn-placar-meio">
              <div className="tn-time tn-time-a">
                {NOMES_EQUIPE.A} <span>{ui.placar[0]}</span>
              </div>
              <div className="tn-tempo">
                {ui.morteSubita ? "Morte súbita" : formatarTempo(ui.tempo)}
              </div>
              <div className="tn-time tn-time-b">
                <span>{ui.placar[1]}</span> {NOMES_EQUIPE.B}
              </div>
            </div>
            {!ehToque && humanos.length > 0 && (
              <button
                type="button"
                className="tn-icone"
                onClick={() => setPadsLigados((v) => !v)}
                aria-pressed={padsLigados}
                aria-label="Controles na tela"
                title="Controles na tela (para jogar com o mouse)"
              >
                🎮
              </button>
            )}
          </div>

          <div className="tn-campo-wrap">
            <canvas ref={canvasRef} className="tn-canvas" />

            {ui.fase === "inicio" && (
              <div className="tn-overlay">
                <h2>🥧 Torta na cara</h2>
                <p>
                  <b className="tn-time-a">{NOMES_EQUIPE.A}</b> (J1 + J2, lado azul) contra{" "}
                  <b className="tn-time-b">{NOMES_EQUIPE.B}</b> (J3 + J4, lado vermelho)
                </p>
                <p className="tn-regras">
                  Pise num ponto do seu lado para pegar uma torta e lance (ação) na dupla rival. Segure cima ou baixo ao
                  lançar para inclinar a torta; sem direção, a mira vai no rival mais próximo. Mais acertos em 80 s vence.
                </p>
                {humanos.length > 0 ? (
                  <ul className={humanos.length > 2 ? "tn-lista-2col" : undefined}>
                    {humanos.map((j) => (
                      <li key={j.id}>
                        <b>J{j.id}</b>: {mostrarPads ? "controles na tela" : TECLAS[j.indiceHumano].rotulo}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Só bots na rua!</p>
                )}
                <p className="tn-bots-info">
                  {4 - humanos.length > 0
                    ? `${4 - humanos.length} vaga(s) preenchida(s) por bots`
                    : "Quatro jogadores humanos"}
                </p>
                <button type="button" className="tn-btn" onClick={iniciar}>
                  Jogar
                </button>
              </div>
            )}

            {ui.fase === "fim" && (
              <div className="tn-overlay">
                <h2>Fim de jogo!</h2>
                <p className="tn-resultado">
                  {ui.placar[0]} x {ui.placar[1]}
                </p>
                <p>
                  <b className={ui.vencedor === "A" ? "tn-time-a" : "tn-time-b"}>{NOMES_EQUIPE[ui.vencedor]}</b> venceu!
                </p>
                <div className="tn-botoes">
                  <button type="button" className="tn-btn" onClick={reiniciar}>
                    Jogar de novo
                  </button>
                  {onFim && (
                    <button type="button" className="tn-btn tn-btn-sec" onClick={finalizar}>
                      Continuar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`tn-lado tn-lado-dir tn-lado-${padsDir.length}`}>{mostrarPads && renderPads(padsDir)}</div>
      </div>
    </div>
  );
}