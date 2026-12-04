import React, { useCallback, useEffect, useRef, useState } from "react";
import "./style.css";

// Personagens
import Jogador1 from "../../../Personagens/Jogador1.png";
import Jogador2 from "../../../Personagens/Jogador2.png";
import Jogador3 from "../../../Personagens/Jogador3.png";
import Jogador4 from "../../../Personagens/Jogador4.png";

// Rua (na pasta deste jogo) e moedas (em src/itens)
import RUA from "./rua.png";
import MOEDAS from "../../../itens/moedas.png";

/*
  ROUBO — minigame em dupla (2x2)
  Equipe 1 (J1 + J2, círculo azul) contra Equipe 2 (J3 + J4, círculo vermelho).
  Há 6 pilhas de moedas espalhadas pela rua no início (nada novo aparece depois). Cada pilha vale 5 moedas.
  Pise numa pilha para pegá-la e leve até o círculo da sua equipe: o depósito é automático e as moedas
  ficam lá. Quem pisa no círculo do rival leva as moedas que estiverem guardadas nele (roubo).
  Não dá para tirar moedas da mão de ninguém. O jogo só termina com o tempo: mais moedas no círculo vence.
*/

/* ============================ CONFIGURAÇÕES ============================ */

const SPRITES_PADRAO = [Jogador1, Jogador2, Jogador3, Jogador4];

// O mundo tem a metade do tamanho da imagem da rua (2000 x 1414)
const W = 1000;
const H = 707;
const ESC = 0.5;

const PR = 15; // raio de colisão do jogador
const SPRITE_H = 64; // altura desenhada do personagem
const PES = 8; // distância do centro de colisão até os pés
const MOEDA_TAM = 46; // tamanho da pilha de moedas desenhada

const VEL = 120; // velocidade (px/s)
const TEMPO_PARTIDA = 60; // segundos
const VALOR_PILHA = 5; // moedas por pilha
const MAX_CARGA = 2; // pilhas que cada jogador consegue carregar
const PERDA_VEL = 0.18; // quanto cada pilha carregada atrasa o jogador
const ALCANCE_COLETA = 26;
const INTERVALO_FURTO = 0.5; // tempo entre uma pilha e outra levada do círculo rival
const FATOR_BOT = { facil: 0.7, medio: 0.85, dificil: 0.97 };

const COR_A = "#3d8bff";
const COR_B = "#ff4040";
const NOMES_EQUIPE = { A: "Equipe 1", B: "Equipe 2" };

// Círculos de depósito (medidos na imagem: centro e raio da linha tracejada, na escala do mundo)
const BASES = {
  A: { x: 1741 * ESC, y: 247 * ESC, r: 235 * ESC }, // azul (canto superior direito)
  B: { x: 563 * ESC, y: 1161 * ESC, r: 235 * ESC }, // vermelho (canto inferior esquerdo)
};
const RAIO_DEPOSITO = BASES.A.r - 5;

// Obstáculos (carros, canteiros, prédios, piscinas) medidos na imagem [x1, y1, x2, y2]
const OBSTACULOS_IMG = [
  [0, 0, 240, 170], // muro de tijolos (canto superior esquerdo)
  [360, 0, 475, 182], // caçamba e planta
  [600, 0, 1415, 262], // piscina com muro
  [920, 322, 1015, 435], // canteiro
  [1257, 322, 1357, 430], // canteiro
  [998, 385, 1200, 540], // carro azul
  [1220, 430, 1425, 590], // viatura
  [15, 530, 272, 634], // picape preta
  [572, 688, 828, 778], // caminhonete
  [996, 860, 1212, 955], // carro amarelo
  [880, 968, 1020, 1075], // canteiro
  [1260, 968, 1378, 1070], // canteiro
  [252, 1010, 355, 1205], // van preta
  [915, 1228, 1360, 1414], // prédio
  [0, 1165, 88, 1414], // piscina
  [1585, 0, 1700, 68], // carro vermelho
  [1815, 1338, 1925, 1414], // carro vermelho
  [1480, 58, 1593, 158], // canteiro
  [1912, 1238, 2000, 1358], // canteiro
];
const OBST = OBSTACULOS_IMG.map(([a, b, c, d]) => ({ x1: a * ESC, y1: b * ESC, x2: c * ESC, y2: d * ESC }));
const OBST_INF = OBST.map((o) => ({ x1: o.x1 - PR, y1: o.y1 - PR, x2: o.x2 + PR, y2: o.y2 + PR }));

// As 6 pilhas: três pares simétricos em relação ao centro da rua (cada equipe tem as mesmas chances)
const PILHAS_IMG = [
  [1320, 700], [984, 708], // centro da rua
  [700, 330], [1604, 1078], // longe dos dois círculos (disputadas)
  [1504, 548], [800, 860], // mais perto do círculo de cada equipe
];
// Onde cada jogador começa (a Equipe 1 perto do círculo azul, a Equipe 2 perto do vermelho)
const INICIO_IMG = [
  [1500, 330], [1500, 470], // J1, J2
  [804, 1078], [804, 938], // J3, J4
];

const LIM = { x1: PR + 3, x2: W - PR - 3, y1: 40, y2: H - PR - 3 };

const TECLAS = [
  { cima: "KeyW", baixo: "KeyS", esq: "KeyA", dir: "KeyD", rotulo: "W A S D" },
  { cima: "ArrowUp", baixo: "ArrowDown", esq: "ArrowLeft", dir: "ArrowRight", rotulo: "Setas" },
  { cima: "KeyI", baixo: "KeyK", esq: "KeyJ", dir: "KeyL", rotulo: "I J K L" },
  { cima: "Numpad8", baixo: "Numpad5", esq: "Numpad4", dir: "Numpad6", rotulo: "Numpad 8 4 5 6" },
];
const TECLAS_BLOQUEADAS = new Set(TECLAS.flatMap((t) => [t.cima, t.baixo, t.esq, t.dir]));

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

// Remove o fundo branco/cinza claro (inclusive o "xadrez" de transparência embutido na imagem das
// moedas) ligado às bordas e corta as sobras. Serve para os personagens e para as moedas.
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
  const ehFundo = (p) => d[p + 3] < 20 || (d[p] > 225 && d[p + 1] > 225 && d[p + 2] > 225);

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

/* ============================ MAPA E CAMINHOS ============================ */

// Grade usada pelos bots para contornar carros e prédios
const CEL = 14;
const COLS = Math.ceil(W / CEL);
const LINS = Math.ceil(H / CEL);
const dentroInflado = (x, y) => OBST_INF.some((o) => x > o.x1 && x < o.x2 && y > o.y1 && y < o.y2);
const BLOQUEADO = new Uint8Array(COLS * LINS);
for (let r = 0; r < LINS; r++) {
  for (let c = 0; c < COLS; c++) {
    const x = (c + 0.5) * CEL;
    const y = (r + 0.5) * CEL;
    const fora = x < LIM.x1 || x > LIM.x2 || y < LIM.y1 || y > LIM.y2;
    BLOQUEADO[r * COLS + c] = fora || dentroInflado(x, y) ? 1 : 0;
  }
}

const celulaDe = (x, y) => clamp(Math.floor(y / CEL), 0, LINS - 1) * COLS + clamp(Math.floor(x / CEL), 0, COLS - 1);
const VIZ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Distância (em células) de qualquer ponto livre até o destino, contornando os obstáculos
function campoAte(x, y) {
  const campo = new Int16Array(COLS * LINS).fill(-1);
  let inicio = celulaDe(x, y);
  if (BLOQUEADO[inicio]) {
    // destino colado num obstáculo: usa a célula livre mais próxima
    let melhor = -1;
    let md = Infinity;
    for (let i = 0; i < BLOQUEADO.length; i++) {
      if (BLOQUEADO[i]) continue;
      const d = Math.hypot((i % COLS + 0.5) * CEL - x, (Math.floor(i / COLS) + 0.5) * CEL - y);
      if (d < md) {
        md = d;
        melhor = i;
      }
    }
    inicio = melhor;
  }
  const fila = [inicio];
  campo[inicio] = 0;
  for (let k = 0; k < fila.length; k++) {
    const i = fila[k];
    const c = i % COLS;
    const r = (i - c) / COLS;
    for (const [dc, dr] of VIZ) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= LINS) continue;
      const j = nr * COLS + nc;
      if (campo[j] >= 0 || BLOQUEADO[j]) continue;
      if (dc && dr && (BLOQUEADO[r * COLS + nc] || BLOQUEADO[nr * COLS + c])) continue; // não corta quina
      campo[j] = campo[i] + 1;
      fila.push(j);
    }
  }
  return campo;
}

// Direção (vetor unitário) do próximo passo para chegar ao destino do campo
function direcaoNoCampo(campo, x, y) {
  const c0 = clamp(Math.floor(x / CEL), 0, COLS - 1);
  const r0 = clamp(Math.floor(y / CEL), 0, LINS - 1);
  let melhor = null;
  let md = campo[r0 * COLS + c0] >= 0 ? campo[r0 * COLS + c0] : Infinity;
  for (const [dc, dr] of VIZ) {
    const nc = c0 + dc;
    const nr = r0 + dr;
    if (nc < 0 || nr < 0 || nc >= COLS || nr >= LINS) continue;
    const v = campo[nr * COLS + nc];
    if (v < 0) continue;
    if (dc && dr && (BLOQUEADO[r0 * COLS + nc] || BLOQUEADO[nr * COLS + c0])) continue;
    if (v < md) {
      md = v;
      melhor = [nc, nr];
    }
  }
  if (!melhor) return null;
  const dx = (melhor[0] + 0.5) * CEL - x;
  const dy = (melhor[1] + 0.5) * CEL - y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

function linhaLivre(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const passos = Math.ceil(d / 6);
  for (let i = 1; i < passos; i++) {
    const t = i / passos;
    if (dentroInflado(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

/* ================================ JOGO ================================= */

function criarJogo(participantes, dificuldade) {
  return {
    fase: "inicio", // inicio | jogando | fim
    dificuldade: FATOR_BOT[dificuldade] ? dificuldade : "medio",
    tempo: TEMPO_PARTIDA,
    morteSubita: false,
    cofre: [0, 0], // pilhas guardadas no círculo de cada equipe: [Equipe 1, Equipe 2]
    vencedor: null,
    efeitos: [],
    relogio: 0,
    pilhas: PILHAS_IMG.map(([x, y], i) => ({ id: i, x: x * ESC, y: y * ESC, estado: "chao" })),
    jogadores: participantes.map((j, i) => ({
      ...j,
      time: i < 2 ? "A" : "B",
      x: INICIO_IMG[i][0] * ESC,
      y: INICIO_IMG[i][1] * ESC,
      carga: 0, // pilhas que está carregando
      furto: 0, // tempo até poder pegar outra pilha do círculo rival
      anim: 0,
      entrada: { x: 0, y: 0 },
      ia: { fator: aleatorio(0.85, 1.15), t: 0, campo: null, alvo: null, parado: 0, ux: 0, uy: 0, desvio: 0, dx: 0, dy: 0 },
    })),
  };
}

// moedas guardadas no círculo de cada equipe (é o placar)
const moedasDe = (jogo) => [jogo.cofre[0] * VALOR_PILHA, jogo.cofre[1] * VALOR_PILHA];

function estadoUi(jogo) {
  return {
    fase: jogo.fase,
    placar: moedasDe(jogo),
    tempo: Math.max(0, Math.ceil(jogo.tempo)),
    naRua: jogo.pilhas.filter((p) => p.estado === "chao").length,
    morteSubita: jogo.morteSubita,
    vencedor: jogo.vencedor,
  };
}

function texto(jogo, x, y, t, cor) {
  jogo.efeitos.push({ tipo: "texto", x, y, t: 0, dur: 1.1, texto: t, cor });
}

function encerrar(jogo, vencedor) {
  jogo.fase = "fim";
  jogo.vencedor = vencedor;
  jogo.jogadores.forEach((p) => {
    p.entrada.x = 0;
    p.entrada.y = 0;
  });
}

// Entrega no círculo da própria equipe: as moedas ficam lá (e podem ser roubadas pelos rivais)
function depositar(jogo, p) {
  const idx = p.time === "A" ? 0 : 1;
  jogo.cofre[idx] += p.carga;
  const moedas = p.carga * VALOR_PILHA;
  p.carga = 0;
  const base = BASES[p.time];
  jogo.efeitos.push({ tipo: "anel", x: base.x, y: base.y, t: 0, dur: 0.7, cor: p.time === "A" ? COR_A : COR_B });
  texto(jogo, p.x, p.y - SPRITE_H, `+${moedas}`, "#ffe14d");
}

// Roubo: quem pisa no círculo do rival leva uma pilha de lá (uma por vez, até a sua capacidade)
function furtar(jogo, p) {
  const rival = p.time === "A" ? 1 : 0;
  if (jogo.cofre[rival] <= 0 || p.carga >= MAX_CARGA || p.furto > 0) return;
  jogo.cofre[rival] -= 1;
  p.carga += 1;
  p.furto = INTERVALO_FURTO;
  const base = BASES[p.time === "A" ? "B" : "A"];
  jogo.efeitos.push({ tipo: "anel", x: p.x, y: p.y - 20, t: 0, dur: 0.4, cor: "#ffffff" });
  texto(jogo, base.x, base.y - 20, `-${VALOR_PILHA}`, "#ff9f43");
  texto(jogo, p.x, p.y - SPRITE_H, "Roubou!", "#ffffff");
}

function resolverObstaculos(p) {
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
    p.x = clamp(p.x, LIM.x1, LIM.x2);
    p.y = clamp(p.y, LIM.y1, LIM.y2);
  }
}

/* ================================== BOTS ================================== */

const camposBase = {};
const campoDaBase = (time) => {
  if (!camposBase[time]) camposBase[time] = campoAte(BASES[time].x, BASES[time].y);
  return camposBase[time];
};

function decidirBot(jogo, p) {
  const ia = p.ia;
  const base = BASES[p.time];
  const timeRival = p.time === "A" ? "B" : "A";
  const baseRival = BASES[timeRival];
  const cofreRival = jogo.cofre[p.time === "A" ? 1 : 0];
  const chao = jogo.pilhas.filter((q) => q.estado === "chao");
  const parceiro = jogo.jogadores.find((o) => o !== p && o.time === p.time);
  const distBase = Math.hypot(p.x - base.x, p.y - base.y);
  const distRival = Math.max(0, Math.hypot(p.x - baseRival.x, p.y - baseRival.y) - RAIO_DEPOSITO);
  const podeLevar = p.carga < MAX_CARGA;

  // pilha mais próxima no chão (um parceiro bem mais perto da mesma pilha fica com ela)
  let pilha = null;
  let dp = Infinity;
  for (const q of chao) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (parceiro && chao.length > 1 && parceiro.carga < MAX_CARGA) {
      const dpar = Math.hypot(q.x - parceiro.x, q.y - q.y);
      if (dpar < d * 0.6) continue;
    }
    if (d * ia.fator < dp) dp = d * ia.fator;
    if (d * ia.fator <= dp) pilha = q;
  }
  const temPilha = podeLevar && pilha;
  const temRoubo = podeLevar && cofreRival > 0;

  let alvo = null;
  let campo = null;
  if (p.carga > 0) {
    // com moedas: entrega, a não ser que dê para pegar mais algo bem perto
    const maisPerto = (temPilha && dp < distBase * 0.45) || (temRoubo && distRival < distBase * 0.45);
    if (!maisPerto) {
      alvo = { x: base.x, y: base.y, tipo: "base" };
      campo = campoDaBase(p.time);
    }
  }
  if (!alvo) {
    if (temPilha && (!temRoubo || dp <= distRival * ia.fator * 1.1)) {
      alvo = { x: pilha.x, y: pilha.y, tipo: "pilha" };
    } else if (temRoubo) {
      alvo = { x: baseRival.x, y: baseRival.y, tipo: "roubo" };
    } else if (p.carga > 0) {
      alvo = { x: base.x, y: base.y, tipo: "base" };
    } else {
      // nada para fazer: espera perto do próprio círculo
      alvo = { x: base.x, y: base.y, tipo: "espera" };
    }
    campo = alvo.tipo === "base" || alvo.tipo === "espera" ? campoDaBase(p.time) : campoAte(alvo.x, alvo.y);
  }
  ia.alvo = alvo;
  ia.campo = campo;
}

function iaBot(jogo, p, dt) {
  const ia = p.ia;
  const e = p.entrada;
  ia.t -= dt;
  if (ia.t <= 0) {
    ia.t = aleatorio(0.18, 0.32);
    decidirBot(jogo, p);
  }

  e.x = 0;
  e.y = 0;
  if (ia.desvio > 0) {
    // ficou preso: anda para o lado por um instante
    ia.desvio -= dt;
    e.x = ia.dx;
    e.y = ia.dy;
    return;
  }
  const alvo = ia.alvo;
  if (!alvo) return;
  // esperando: para quando chegar ao círculo
  if (alvo.tipo === "espera" && Math.hypot(alvo.x - p.x, alvo.y - p.y) < RAIO_DEPOSITO * 0.5) return;
  const d = Math.hypot(alvo.x - p.x, alvo.y - p.y);
  let dir = null;
  if (d < 10) return;
  if (d < 220 && linhaLivre(p.x, p.y, alvo.x, alvo.y)) dir = { x: (alvo.x - p.x) / (d || 1), y: (alvo.y - p.y) / (d || 1) };
  else if (ia.campo) dir = direcaoNoCampo(ia.campo, p.x, p.y);
  if (!dir) return;
  e.x = dir.x;
  e.y = dir.y;

  // detecta travamento (empurrado contra parede/jogador)
  const andou = Math.hypot(p.x - ia.ux, p.y - ia.uy);
  ia.parado += dt;
  if (ia.parado > 0.6) {
    if (andou < 5) {
      const ang = Math.random() * Math.PI * 2;
      ia.dx = Math.cos(ang);
      ia.dy = Math.sin(ang);
      ia.desvio = 0.35;
      ia.t = 0;
    }
    ia.parado = 0;
    ia.ux = p.x;
    ia.uy = p.y;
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
}

function atualizar(jogo, dt, teclas, toques) {
  // efeitos visuais seguem animando em qualquer fase
  jogo.efeitos = jogo.efeitos.filter((e) => (e.t += dt) < e.dur);
  jogo.relogio += dt;
  if (jogo.fase !== "jogando") return;

  if (!jogo.morteSubita) jogo.tempo = Math.max(0, jogo.tempo - dt);

  const js = jogo.jogadores;
  for (const p of js) {
    if (p.tipo === "humano") lerEntrada(p, teclas, toques[p.indiceHumano]);
    else iaBot(jogo, p, dt);

    p.furto = Math.max(0, p.furto - dt);
    // o peso das moedas atrasa; bots têm a velocidade limitada pela dificuldade
    const fator = (p.tipo === "bot" ? FATOR_BOT[jogo.dificuldade] : 1) * (1 - PERDA_VEL * p.carga);
    const vx = p.entrada.x * VEL * fator;
    const vy = p.entrada.y * VEL * fator;
    p.x += vx * dt;
    p.y += vy * dt;
    if (vx || vy) p.anim += dt;
    resolverObstaculos(p);
  }

  // jogadores não se atravessam
  for (let i = 0; i < js.length; i++) {
    for (let k = i + 1; k < js.length; k++) {
      const a = js[i];
      const b = js[k];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minimo = PR * 1.5;
      if (d < minimo && d > 0.0001) {
        const f = (minimo - d) / 2;
        a.x -= (dx / d) * f;
        a.y -= (dy / d) * f;
        b.x += (dx / d) * f;
        b.y += (dy / d) * f;
      }
    }
  }
  js.forEach(resolverObstaculos);

  jogo.frame = (jogo.frame || 0) + 1;
  for (let k = 0; k < js.length; k++) {
    const p = js[(k + jogo.frame) % js.length]; // ordem rotativa: ninguém tem prioridade fixa
    // pegar pilhas do chão
    if (p.carga < MAX_CARGA) {
      for (const q of jogo.pilhas) {
        if (q.estado === "chao" && Math.hypot(q.x - p.x, q.y - p.y) < ALCANCE_COLETA) {
          q.estado = "maos";
          p.carga += 1;
          texto(jogo, q.x, q.y - 30, "Pegou!", "#ffffff");
          if (p.carga >= MAX_CARGA) break;
        }
      }
    }
    // círculo da própria equipe: entrega automática
    const propria = BASES[p.time];
    if (p.carga > 0 && Math.hypot(p.x - propria.x, p.y - propria.y) < RAIO_DEPOSITO) depositar(jogo, p);
    // círculo do rival: leva as moedas que estiverem lá
    const rival = BASES[p.time === "A" ? "B" : "A"];
    if (Math.hypot(p.x - rival.x, p.y - rival.y) < RAIO_DEPOSITO) furtar(jogo, p);
  }

  // O jogo só termina com o tempo: mais moedas no círculo vence. Empatado, segue em morte súbita
  // até uma das equipes ficar na frente.
  const [a, b] = jogo.cofre;
  if (jogo.tempo <= 0) {
    if (a !== b) encerrar(jogo, a > b ? "A" : "B");
    else jogo.morteSubita = true;
  }
  if (jogo.morteSubita && a !== b) encerrar(jogo, a > b ? "A" : "B");
}


/* ================================ DESENHO ================================ */

function desenharMoeda(ctx, img, x, y, tam) {
  if (img) {
    const h = tam;
    const w = h * img.aspecto;
    ctx.drawImage(img.canvas, x - w / 2, y - h / 2, w, h);
    return;
  }
  // sem a imagem: moeda desenhada por código
  ctx.fillStyle = "#f4b400";
  ctx.strokeStyle = "#a66d00";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, tam * 0.45, tam * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#a66d00";
  ctx.font = `bold ${Math.round(tam * 0.4)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("$", x, y + tam * 0.14);
}

function desenharPilha(ctx, q, moeda, relogio) {
  const pulso = 0.5 + 0.5 * Math.sin(relogio * 4 + q.id);
  // brilho no chão para a pilha aparecer bem sobre o asfalto
  const g = ctx.createRadialGradient(q.x, q.y, 2, q.x, q.y, 34);
  g.addColorStop(0, `rgba(255,225,77,${0.45 + 0.2 * pulso})`);
  g.addColorStop(1, "rgba(255,225,77,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(q.x, q.y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(q.x, q.y + 12, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  desenharMoeda(ctx, moeda, q.x, q.y - 2 - pulso * 2, MOEDA_TAM);
}

function desenharJogador(ctx, p, sprite, moeda) {
  const pes = p.y + PES;
  const cor = p.time === "A" ? COR_A : COR_B;
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, pes - 1, PR + 1, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const balanco = Math.abs(Math.sin(p.anim * 12)) * (p.entrada.x || p.entrada.y ? 3 : 0);
  ctx.save();
  ctx.translate(p.x, pes - balanco);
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

  // moedas nas mãos, acima da cabeça
  let topo = pes - SPRITE_H - 4;
  if (p.carga > 0) {
    const tam = 26;
    const total = p.carga * (tam * 0.8);
    for (let i = 0; i < p.carga; i++) {
      const mx = p.x - total / 2 + tam * 0.4 + i * tam * 0.8;
      desenharMoeda(ctx, moeda, mx, topo - tam * 0.5, tam);
    }
    topo -= tam + 2;
  }
  if (p.tipo === "humano") {
    ctx.font = "bold 13px sans-serif";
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
      ctx.lineWidth = 6 * (1 - k) + 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 20 + k * 90, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.fillStyle = e.cor;
      ctx.strokeText(e.texto, e.x, e.y - k * 36);
      ctx.fillText(e.texto, e.x, e.y - k * 36);
    }
    ctx.restore();
  }
}

// Pilhas guardadas no círculo de uma equipe, em volta do centro, e o total de moedas
const POS_COFRE = [[0, 4], [-38, -14], [38, -14], [-38, 24], [38, 24], [0, -34]];
function desenharCofre(ctx, jogo, time, moeda) {
  const n = jogo.cofre[time === "A" ? 0 : 1];
  if (n <= 0) return;
  const b = BASES[time];
  const cor = time === "A" ? COR_A : COR_B;
  for (let i = 0; i < Math.min(n, POS_COFRE.length); i++) {
    const [dx, dy] = POS_COFRE[i];
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(b.x + dx, b.y + dy + 14, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    desenharMoeda(ctx, moeda, b.x + dx, b.y + dy, MOEDA_TAM);
  }
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.fillStyle = cor;
  const t = `${n * VALOR_PILHA}`;
  ctx.strokeText(t, b.x, b.y + 56);
  ctx.fillText(t, b.x, b.y + 56);
}

function desenhar(ctx, jogo, assets, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (assets.rua) ctx.drawImage(assets.rua, 0, 0, W, H);
  else {
    ctx.fillStyle = "#3b3d42";
    ctx.fillRect(0, 0, W, H);
    for (const t of ["A", "B"]) {
      const b = BASES[t];
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = t === "A" ? COR_A : COR_B;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // moedas guardadas em cada círculo (podem ser roubadas pelo rival)
  for (const t of ["A", "B"]) desenharCofre(ctx, jogo, t, assets.moeda);

  // ordena por profundidade (quem está mais embaixo aparece na frente)
  const itens = [];
  for (const q of jogo.pilhas) {
    if (q.estado === "chao") itens.push({ y: q.y, desenhar: () => desenharPilha(ctx, q, assets.moeda, jogo.relogio) });
  }
  for (const p of jogo.jogadores) {
    itens.push({ y: p.y + PES, desenhar: () => desenharJogador(ctx, p, assets.sprites[p.id - 1], assets.moeda) });
  }
  itens.sort((a, c) => a.y - c.y);
  itens.forEach((it) => it.desenhar());
  desenharEfeitos(ctx, jogo);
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
      className="rb-joy"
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
        className="rb-joy-knob"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

// Controles na tela de um humano: só o joystick (pegar, entregar e roubar é tudo automático).
function Pad({ jogador, toque, parte }) {
  return (
    <div className={`rb-pad rb-pad-j${jogador.id} rb-pad-${jogador.time === "A" ? "a" : "b"} rb-pad-${parte}`}>
      <span className="rb-pad-rotulo">J{jogador.id}</span>
      {(
        <Joystick
          rotulo={`Mover o jogador ${jogador.id}`}
          onMover={(v) => {
            toque.x = v.x;
            toque.y = v.y;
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
    Equipe 1 = jogadores 1 e 2 (círculo azul), Equipe 2 = jogadores 3 e 4 (círculo vermelho).
    Quem faltar na lista vira bot. Sem a lista, o jogo pergunta quantos humanos serão.
  - onFim(vencedor, placar): chamado no botão "Continuar" ao fim da partida
    (vencedor "A" ou "B"; placar { A, B } = moedas depositadas por cada equipe).
  - onSair(): opcional; se vier, aparece o botão de sair no placar.
  - dificuldade: "facil" | "medio" | "dificil" (só afeta os bots).
*/
export default function Roubo({ jogadores = [], onFim, onSair, dificuldade = "medio" }) {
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
  const assetsRef = useRef({ rua: null, moeda: null, sprites: [] });
  const teclasRef = useRef(new Set());
  const toquesRef = useRef([0, 1, 2, 3].map(() => ({ x: 0, y: 0 })));
  const chaveRef = useRef("");
  const onFimRef = useRef(onFim);
  onFimRef.current = onFim;

  const [ui, setUi] = useState(() => estadoUi(jogoRef.current));
  const [ehToque] = useState(detectarToque);
  const [padsLigados, setPadsLigados] = useState(ehToque);

  const sincronizar = useCallback(() => {
    const j = jogoRef.current;
    const chave = [j.fase, j.cofre[0], j.cofre[1], Math.ceil(j.tempo), j.pilhas.filter((q) => q.estado === "chao").length, j.morteSubita].join("|");
    if (chave !== chaveRef.current) {
      chaveRef.current = chave;
      setUi(estadoUi(j));
    }
  }, []);

  // carrega imagens
  const spritesChave = participantes.map((j) => j.sprite).join("|");
  useEffect(() => {
    let ativo = true;
    const fontes = [RUA, MOEDAS, ...jogoRef.current.jogadores.map((j) => j.sprite)];
    Promise.all(fontes.map(carregarImagem)).then(([rua, moeda, ...sprites]) => {
      if (!ativo) return;
      assetsRef.current = {
        rua,
        moeda: prepararSprite(moeda, 96),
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
  const padsEsq = humanos.filter((j) => j.time === "A").map((j) => ({ j, parte: "tudo" }));
  const padsDir = humanos.filter((j) => j.time === "B").map((j) => ({ j, parte: "tudo" }));
  const renderPads = (lista) =>
    lista.map(({ j, parte }) => (
      <Pad key={`${j.id}-${parte}`} jogador={j} parte={parte} toque={toquesRef.current[j.indiceHumano]} />
    ));

  const formatarTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  if (perguntar) {
    return (
      <div className="rb-container">
        <div className="rb-pergunta">
          <h2>Quantos jogadores humanos?</h2>
          <p>As vagas que sobrarem serão preenchidas por bots (sempre 4 jogando).</p>
          <div className="rb-pergunta-grade">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" className="rb-btn" onClick={() => setEscolhaHumanos(n)}>
                {n} {n === 1 ? "humano" : "humanos"}
              </button>
            ))}
          </div>
          {onSair && (
            <button type="button" className="rb-btn rb-btn-sec" onClick={onSair}>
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
      className={`rb-container${mostrarPads ? " rb-com-pads" : ""}`}
      style={{
        "--rb-esq": padsEsq.length ? "var(--rb-col)" : "0px",
        "--rb-dir": padsDir.length ? "var(--rb-col)" : "0px",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="rb-palco">
        <div className={`rb-lado rb-lado-esq rb-lado-${padsEsq.length}`}>{mostrarPads && renderPads(padsEsq)}</div>

        <div className="rb-centro">
          <div className="rb-placar">
            {onSair && (
              <button type="button" className="rb-icone" onClick={onSair} aria-label="Sair do jogo">
                ✕
              </button>
            )}
            <div className="rb-placar-meio">
              <div className="rb-time rb-time-a">
                {NOMES_EQUIPE.A} <span>{ui.placar[0]}</span>
              </div>
              <div className="rb-tempo">
                {ui.morteSubita ? "Morte súbita" : formatarTempo(ui.tempo)} · 🪙 {ui.naRua} na rua
              </div>
              <div className="rb-time rb-time-b">
                <span>{ui.placar[1]}</span> {NOMES_EQUIPE.B}
              </div>
            </div>
            {!ehToque && humanos.length > 0 && (
              <button
                type="button"
                className="rb-icone"
                onClick={() => setPadsLigados((v) => !v)}
                aria-pressed={padsLigados}
                aria-label="Controles na tela"
                title="Controles na tela (para jogar com o mouse)"
              >
                🎮
              </button>
            )}
          </div>

          <div className="rb-campo-wrap">
            <canvas ref={canvasRef} className="rb-canvas" />

            {ui.fase === "inicio" && (
              <div className="rb-overlay">
                <h2>💰 Roubo</h2>
                <p>
                  <b className="rb-time-a">{NOMES_EQUIPE.A}</b> (J1 + J2, círculo azul) contra{" "}
                  <b className="rb-time-b">{NOMES_EQUIPE.B}</b> (J3 + J4, círculo vermelho)
                </p>
                <p className="rb-regras">
                  Pegue as pilhas de moedas (5 moedas cada) e leve ao círculo da sua equipe: a entrega é automática e as moedas
                  ficam lá. Pise no círculo rival para levar as moedas guardadas nele. Quem tiver mais moedas no círculo quando o tempo acabar vence.
                </p>
                {humanos.length > 0 ? (
                  <ul className={humanos.length > 2 ? "rb-lista-2col" : undefined}>
                    {humanos.map((j) => (
                      <li key={j.id}>
                        <b>J{j.id}</b>: {mostrarPads ? "controles na tela" : TECLAS[j.indiceHumano].rotulo}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Só bots na rua!</p>
                )}
                <p className="rb-bots-info">
                  {4 - humanos.length > 0
                    ? `${4 - humanos.length} vaga(s) preenchida(s) por bots`
                    : "Quatro jogadores humanos"}
                </p>
                <button type="button" className="rb-btn" onClick={iniciar}>
                  Jogar
                </button>
              </div>
            )}

            {ui.fase === "fim" && (
              <div className="rb-overlay">
                <h2>Fim de jogo!</h2>
                <p className="rb-resultado">
                  {ui.placar[0]} x {ui.placar[1]}
                </p>
                <p>
                  <b className={ui.vencedor === "A" ? "rb-time-a" : "rb-time-b"}>{NOMES_EQUIPE[ui.vencedor]}</b> venceu!
                </p>
                <div className="rb-botoes">
                  <button type="button" className="rb-btn" onClick={reiniciar}>
                    Jogar de novo
                  </button>
                  {onFim && (
                    <button type="button" className="rb-btn rb-btn-sec" onClick={finalizar}>
                      Continuar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`rb-lado rb-lado-dir rb-lado-${padsDir.length}`}>{mostrarPads && renderPads(padsDir)}</div>
      </div>
    </div>
  );
}