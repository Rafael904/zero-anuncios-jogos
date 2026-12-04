import React, { useCallback, useEffect, useRef, useState } from "react";
import "./style.css";

// Personagens
import Jogador1 from "../../../Personagens/Jogador1.png";
import Jogador2 from "../../../Personagens/Jogador2.png";
import Jogador3 from "../../../Personagens/Jogador3.png";
import Jogador4 from "../../../Personagens/Jogador4.png";

/*
  BANDEIRINHA — minigame em dupla (2x2), como o jogo tradicional de bandeirinha.
  Equipe 1 (J1 + J2, lado azul, à esquerda) contra Equipe 2 (J3 + J4, lado vermelho, à direita).
  Cada equipe defende a sua bandeira no seu lado da quadra. Atravesse para o lado rival, pegue a bandeira
  deles e volte para o seu lado para marcar ponto.
  - No lado rival você pode ser pego: se um rival que está no lado dele encostar em você, você vai preso
    no círculo da sua cor (que fica no lado rival) e, se estiver com a bandeira, ela volta ao lugar.
  - Um colega livre que pisar no círculo liberta os presos (que ganham alguns segundos de proteção).
    Sem ajuda, o preso também é solto sozinho depois de um tempo.
  - Vence quem fizer 3 pontos primeiro; se o tempo acabar, vence quem tiver mais pontos
    (empatado, a próxima bandeira capturada decide).
*/

/* ===== Imagens (o jogo procura na própria pasta, então um nome diferente não quebra a compilação) =====
   quadra:   arquivo com "quadra"/"campo"/"cenario"/"fundo"/"mapa" no nome
   bandeira azul:     arquivo com "azul"/"blue" no nome
   bandeira vermelha: arquivo com "vermelh"/"red" no nome
   Se não achar algo, o jogo desenha uma versão simples por código. */
function imagensDaPasta() {
  const achados = { quadra: null, azul: null, vermelha: null };
  try {
    const ctx = require.context("./", false, /\.(png|jpe?g|webp|gif|svg)$/i);
    const url = (chave) => {
      const m = ctx(chave);
      return typeof m === "string" ? m : m && m.default;
    };
    for (const chave of ctx.keys()) {
      if (!achados.azul && /azul|blue/i.test(chave)) achados.azul = url(chave);
      else if (!achados.vermelha && /vermelh|red/i.test(chave)) achados.vermelha = url(chave);
      else if (!achados.quadra && /quadra|campo|cen[aá]rio|fundo|mapa/i.test(chave)) achados.quadra = url(chave);
    }
  } catch (e) {
    /* sem require.context: usa o desenho por código */
  }
  return achados;
}
const IMAGENS = imagensDaPasta();

/* ============================ CONFIGURAÇÕES ============================ */

const SPRITES_PADRAO = [Jogador1, Jogador2, Jogador3, Jogador4];

// Área colorida da quadra.png (em pixels da imagem) e escala do mundo do jogo
const RECORTE = { x: 43, y: 40, w: 1913, h: 1334 };
const ESC = 0.5;
const W = Math.round(RECORTE.w * ESC);
const H = Math.round(RECORTE.h * ESC);
const LINHA = W / 2; // divisória entre os lados: x < LINHA é o lado azul

const PR = 14; // raio de colisão do jogador
const SPRITE_H = 56; // altura desenhada do personagem
const PES = 8; // distância do centro de colisão até os pés
const BANDEIRA_H = 98; // altura desenhada da bandeira no chão
const BANDEIRA_LEVADA_H = 66; // altura da bandeira nas mãos de quem a carrega

const VEL = 112; // velocidade (px/s)
const PERDA_VEL_BANDEIRA = 0.05; // quem leva a bandeira corre um pouco menos
const TEMPO_PARTIDA = 120; // segundos
const PONTOS_VITORIA = 3; // bandeiras para vencer antes do tempo
const RAIO_PEGAR = 2 * PR + 4; // distância para pegar um invasor
const ALCANCE_BANDEIRA = 28;
const TEMPO_PRISAO = 14; // solta sozinho depois disso
const PROT_LIBERTO = 3; // proteção de quem acabou de ser libertado
const PROT_LIBERTADOR = 1.5;
const PAUSA_PONTO = 1.6; // pausa depois de cada ponto
const FATOR_BOT = { facil: 0.72, medio: 0.86, dificil: 0.97 };
const ALCANCE_DEFESA = { facil: 95, medio: 120, dificil: 145 }; // até onde o defensor sai atrás de um invasor
const VEL_DEFENSOR = { facil: 0.82, medio: 0.9, dificil: 0.96 };
const RAIO_ESQUIVA = { facil: 70, medio: 92, dificil: 112 }; // distância em que o bot desvia dos defensores

const COR_A = "#3d8bff";
const COR_B = "#ff4040";
const NOMES_EQUIPE = { A: "Equipe 1", B: "Equipe 2" };

// Círculo de prisão de cada equipe: fica no lado RIVAL e tem a cor de quem fica preso nele
const PRISAO = {
  A: { x: 842.5, y: 333, r: 83 },
  B: { x: 77, y: 333, r: 83 },
};
const VAGAS_PRISAO = [-24, 24]; // deslocamento em x dos dois presos dentro do círculo
// Onde cada bandeira fica (no lado da própria equipe)
const BASE_BANDEIRA = {
  A: { x: 290, y: 333 },
  B: { x: W - 290, y: 333 },
};
const INICIO = [
  [200, 190],
  [200, 476],
  [W - 200, 190],
  [W - 200, 476],
];
const LIM = { x1: PR + 2, x2: W - PR - 2, y1: 46, y2: H - PR - 2 };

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

// Remove o fundo branco/cinza claro (inclusive o "xadrez" de transparência embutido na imagem)
// ligado às bordas e corta as sobras. Serve para os personagens.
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

// Bandeira em PNG com fundo transparente: só corta as sobras e reduz
function prepararBandeira(img, alturaFinal) {
  if (!img) return null;
  const escala = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * escala));
  const h = Math.max(1, Math.round(img.naturalHeight * escala));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const cx = c.getContext("2d", { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);
  let d;
  try {
    d = cx.getImageData(0, 0, w, h).data;
  } catch (e) {
    return { canvas: reduzir(c, alturaFinal), aspecto: w / h };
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
  if (maxX < 0) return null;
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d").drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
  return { canvas: reduzir(out, alturaFinal), aspecto: cw / ch };
}

// A quadra.png tem o lado vermelho à esquerda; aqui ela é espelhada para a Equipe 1 (azul) ficar
// à esquerda, como nos outros minijogos. Corta as margens brancas.
function prepararQuadra(img) {
  if (!img) return null;
  const c = document.createElement("canvas");
  c.width = Math.round(W * 2);
  c.height = Math.round(H * 2);
  const cx = c.getContext("2d");
  cx.imageSmoothingQuality = "high";
  cx.translate(c.width, 0);
  cx.scale(-1, 1);
  cx.drawImage(img, RECORTE.x, RECORTE.y, RECORTE.w, RECORTE.h, 0, 0, c.width, c.height);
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

const ladoDe = (x) => (x < LINHA ? "A" : "B");
const outro = (t) => (t === "A" ? "B" : "A");
const idx = (t) => (t === "A" ? 0 : 1);

function criarJogo(participantes, dificuldade) {
  return {
    fase: "inicio", // inicio | jogando | fim
    dificuldade: FATOR_BOT[dificuldade] ? dificuldade : "medio",
    tempo: TEMPO_PARTIDA,
    morteSubita: false,
    pontos: [0, 0], // bandeiras capturadas: [Equipe 1, Equipe 2]
    vencedor: null,
    efeitos: [],
    relogio: 0,
    pausa: 0,
    // bandeira de cada equipe: "base" (no lugar) ou "levada" (nas mãos de um rival)
    bandeiras: { A: { estado: "base", portador: null }, B: { estado: "base", portador: null } },
    jogadores: participantes.map((j, i) => ({
      ...j,
      time: i < 2 ? "A" : "B",
      vaga: i % 2,
      x: INICIO[i][0],
      y: INICIO[i][1],
      preso: false,
      presoT: 0,
      prot: 0, // proteção contra ser pego
      levando: false, // está com a bandeira rival
      anim: 0,
      entrada: { x: 0, y: 0 },
      ia: { fator: aleatorio(0.9, 1.1), t: 0, dx: 0, dy: 0, atraso: aleatorio(0, 2), etapa: 0, lado: Math.random() < 0.5 ? -1 : 1 },
    })),
  };
}

function estadoUi(jogo) {
  return {
    fase: jogo.fase,
    placar: [jogo.pontos[0], jogo.pontos[1]],
    tempo: Math.max(0, Math.ceil(jogo.tempo)),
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

// posição atual da bandeira de uma equipe
function posBandeira(jogo, time) {
  const b = jogo.bandeiras[time];
  if (b.estado === "levada" && b.portador) return { x: b.portador.x, y: b.portador.y };
  return BASE_BANDEIRA[time];
}

function posicaoNaPrisao(p) {
  const pr = PRISAO[p.time];
  return { x: pr.x + VAGAS_PRISAO[p.vaga], y: pr.y + 8 };
}

// volta todos para o início depois de um ponto
function novaRodada(jogo) {
  jogo.bandeiras.A = { estado: "base", portador: null };
  jogo.bandeiras.B = { estado: "base", portador: null };
  jogo.jogadores.forEach((p, i) => {
    p.x = INICIO[i][0];
    p.y = INICIO[i][1];
    p.preso = false;
    p.presoT = 0;
    p.prot = 0;
    p.levando = false;
    p.entrada.x = 0;
    p.entrada.y = 0;
    sortearTatica(p);
  });
}

// Cada bot muda de ideia a cada rodada (lado de aproximação, hesitação e ritmo), para as partidas não se repetirem
function sortearTatica(p) {
  p.ia.atraso = aleatorio(0, 2.2);
  p.ia.etapa = 0;
  p.ia.lado = Math.random() < 0.5 ? -1 : 1;
  p.ia.fator = aleatorio(0.88, 1.1);
}

function soltarBandeira(jogo, p) {
  if (!p.levando) return;
  const rival = outro(p.time);
  jogo.bandeiras[rival] = { estado: "base", portador: null };
  p.levando = false;
  texto(jogo, BASE_BANDEIRA[rival].x, BASE_BANDEIRA[rival].y - BANDEIRA_H, "Bandeira voltou!", "#ffffff");
}

function prender(jogo, p) {
  soltarBandeira(jogo, p);
  p.preso = true;
  p.presoT = TEMPO_PRISAO;
  p.entrada.x = 0;
  p.entrada.y = 0;
  const pos = posicaoNaPrisao(p);
  p.x = pos.x;
  p.y = pos.y;
  texto(jogo, pos.x, pos.y - SPRITE_H - 6, "Preso!", p.time === "A" ? COR_A : COR_B);
}

function soltar(jogo, p, protecao) {
  p.preso = false;
  p.presoT = 0;
  p.prot = protecao;
  p.ia.etapa = 0;
}

// Marca o ponto, e encerra se a equipe chegou à meta (ou se estava em morte súbita)
function capturar(jogo, p) {
  const t = p.time;
  jogo.pontos[idx(t)] += 1;
  jogo.efeitos.push({ tipo: "anel", x: p.x, y: p.y, t: 0, dur: 0.9, cor: t === "A" ? COR_A : COR_B });
  texto(jogo, p.x, p.y - SPRITE_H - 8, "Bandeira capturada!", "#ffe14d");
  if (jogo.pontos[idx(t)] >= PONTOS_VITORIA || jogo.morteSubita) {
    jogo.bandeiras[outro(t)] = { estado: "base", portador: null };
    p.levando = false;
    encerrar(jogo, t);
    return;
  }
  novaRodada(jogo);
  jogo.pausa = PAUSA_PONTO;
}

/* ================================== BOTS ================================== */

// Direção para chegar ao alvo. Dentro do lado rival, desvia de quem pode pegar (os rivais que estão no
// lado deles), contornando em vez de só empurrar para trás.
function direcao(jogo, p, alvo, raio) {
  let dx = alvo.x - p.x;
  let dy = alvo.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  if (ladoDe(p.x) === p.time && ladoDe(alvo.x) === p.time) return { x: dx, y: dy };
  let sx = dx;
  let sy = dy;
  for (const o of jogo.jogadores) {
    if (o.time === p.time || o.preso || ladoDe(o.x) !== o.time) continue;
    const ax = p.x - o.x;
    const ay = p.y - o.y;
    const dd = Math.hypot(ax, ay) || 1;
    if (dd > raio) continue;
    const w = Math.pow(1 - dd / raio, 1.2) * 2.2;
    const rx = ax / dd;
    const ry = ay / dd;
    let tx = -ry;
    let ty = rx;
    if (tx * dx + ty * dy < 0) {
      tx = -tx;
      ty = -ty;
    }
    sx += (rx + tx) * w * 0.9;
    sy += (ry + ty) * w * 0.9;
  }
  const n = Math.hypot(sx, sy) || 1;
  return { x: sx / n, y: sy / n };
}

// ponto à frente do alvo em movimento, para interceptar em vez de só seguir atrás
function antecipar(o, p) {
  const d = Math.hypot(o.x - p.x, o.y - p.y);
  const k = (d / VEL) * 0.6;
  return { x: o.x + o.entrada.x * VEL * k, y: o.y + o.entrada.y * VEL * k };
}

function limitarAoLado(alvo, time) {
  return { x: time === "A" ? Math.min(alvo.x, LINHA - 8) : Math.max(alvo.x, LINHA + 8), y: alvo.y };
}

// Papéis: J1 e J3 defendem, J2 e J4 atacam. Todos correm atrás de quem estiver com a bandeira de sua equipe.
function decidirBot(jogo, p) {
  if (p.ia.atraso > 0) return { x: 0, y: 0 };
  const t = p.time;
  const e = outro(t);
  const meuLado = (x) => ladoDe(x) === t;
  const inimigos = jogo.jogadores.filter((o) => o.time === e);
  const baseMinha = BASE_BANDEIRA[t];
  const raio = RAIO_ESQUIVA[jogo.dificuldade];
  const defensor = p.id % 2 === 1;

  // 1) com a bandeira rival: volta para o próprio lado
  if (p.levando) {
    return direcao(jogo, p, { x: t === "A" ? LINHA - 60 : LINHA + 60, y: p.y }, raio);
  }
  // 2) a minha bandeira foi levada: todos perseguem o portador
  const minha = jogo.bandeiras[t];
  if (minha.estado === "levada" && minha.portador && meuLado(minha.portador.x)) {
    const a = limitarAoLado(antecipar(minha.portador, p), t);
    return direcao(jogo, p, a, raio);
  }
  // 3) invasores no meu lado
  const intrusos = inimigos.filter((o) => !o.preso && o.prot <= 0 && meuLado(o.x));
  if (intrusos.length && meuLado(p.x)) {
    intrusos.sort(
      (a, b) =>
        Math.hypot(a.x - baseMinha.x, a.y - baseMinha.y) + Math.hypot(a.x - p.x, a.y - p.y) * 0.6 -
        (Math.hypot(b.x - baseMinha.x, b.y - baseMinha.y) + Math.hypot(b.x - p.x, b.y - p.y) * 0.6)
    );
    const alvo = intrusos[0];
    const dAlvo = Math.hypot(alvo.x - p.x, alvo.y - p.y);
    const dBase = Math.hypot(p.x - baseMinha.x, p.y - baseMinha.y);
    // o defensor não se afasta demais da bandeira; o atacante só pega quem encostar nele
    if (defensor ? dAlvo < ALCANCE_DEFESA[jogo.dificuldade] && dBase < 190 : dAlvo < 100) {
      return direcao(jogo, p, limitarAoLado(antecipar(alvo, p), t), raio);
    }
  }

  const presosMeus = jogo.jogadores.filter((o) => o.time === t && o.preso);
  const prisaoMinha = PRISAO[t];
  const guardaNaPrisao = inimigos.some(
    (o) => !o.preso && ladoDe(o.x) === o.time && Math.hypot(o.x - prisaoMinha.x, o.y - prisaoMinha.y) < 90
  );
  if (defensor && presosMeus.length && !intrusos.length && !guardaNaPrisao) {
    return direcao(jogo, p, prisaoMinha, raio);
  }

  if (defensor) {
    // vigia a bandeira, acompanhando a altura dos atacantes rivais
    const livres = inimigos.filter((o) => !o.preso);
    const gy = livres.length ? livres.reduce((s, o) => s + o.y, 0) / livres.length : baseMinha.y;
    const alvo = { x: baseMinha.x + (t === "A" ? 70 : -70), y: Math.max(baseMinha.y - 120, Math.min(baseMinha.y + 120, gy)) };
    if (Math.hypot(alvo.x - p.x, alvo.y - p.y) < 8) return { x: 0, y: 0 };
    return direcao(jogo, p, alvo, raio);
  }

  // atacante
  const presos = jogo.jogadores.filter((o) => o.time === t && o.preso);
  const prisao = PRISAO[t];
  const guardaPerto = inimigos.some((o) => !o.preso && ladoDe(o.x) === o.time && Math.hypot(o.x - prisao.x, o.y - prisao.y) < 90);
  if (presos.length && !guardaPerto) return direcao(jogo, p, prisao, raio);
  const flagRival = jogo.bandeiras[e];
  if (flagRival.estado === "base") {
    const f = BASE_BANDEIRA[e];
    // primeiro vai a um ponto ao lado da bandeira (variando o lado a cada rodada), depois avança nela
    const ponto = { x: f.x + (t === "A" ? -90 : 90), y: Math.max(70, Math.min(H - 70, f.y + p.ia.lado * 150)) };
    if (p.ia.etapa === 0 && Math.hypot(ponto.x - p.x, ponto.y - p.y) < 40) p.ia.etapa = 1;
    return direcao(jogo, p, p.ia.etapa === 0 ? ponto : f, raio);
  }
  // a bandeira rival já está com a dupla: espera perto da divisória
  const alvo = { x: t === "A" ? LINHA - 70 : LINHA + 70, y: H / 2 };
  if (Math.hypot(alvo.x - p.x, alvo.y - p.y) < 10) return { x: 0, y: 0 };
  return direcao(jogo, p, alvo, raio);
}

function iaBot(jogo, p, dt) {
  const ia = p.ia;
  ia.t -= dt;
  if (ia.atraso > 0) ia.atraso -= dt;
  if (ia.t <= 0) {
    ia.t = aleatorio(0.08, 0.16);
    const v = decidirBot(jogo, p);
    ia.dx = v.x;
    ia.dy = v.y;
  }
  const k = Math.min(1, dt * 12);
  p.entrada.x += (ia.dx - p.entrada.x) * k;
  p.entrada.y += (ia.dy - p.entrada.y) * k;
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

  if (jogo.pausa > 0) {
    jogo.pausa -= dt;
    js.forEach((p) => {
      p.entrada.x = 0;
      p.entrada.y = 0;
    });
  } else {
    for (const p of js) {
      if (p.preso) {
        p.entrada.x = 0;
        p.entrada.y = 0;
        const pos = posicaoNaPrisao(p);
        p.x = pos.x;
        p.y = pos.y;
        p.presoT -= dt;
        if (p.presoT <= 0) soltar(jogo, p, PROT_LIBERTO);
        continue;
      }
      if (p.tipo === "humano") lerEntrada(p, teclas, toques[p.indiceHumano]);
      else iaBot(jogo, p, dt);
      p.prot = Math.max(0, p.prot - dt);
      const fator = (p.tipo === "bot" ? FATOR_BOT[jogo.dificuldade] * p.ia.fator * (p.id % 2 === 1 ? VEL_DEFENSOR[jogo.dificuldade] : 1) : 1) * (p.levando ? 1 - PERDA_VEL_BANDEIRA : 1);
      const vx = p.entrada.x * VEL * Math.min(1, fator);
      const vy = p.entrada.y * VEL * Math.min(1, fator);
      p.x = Math.max(LIM.x1, Math.min(LIM.x2, p.x + vx * dt));
      p.y = Math.max(LIM.y1, Math.min(LIM.y2, p.y + vy * dt));
      if (vx || vy) p.anim += dt;
    }

    // jogadores livres não se atravessam
    for (let i = 0; i < js.length; i++) {
      for (let k = i + 1; k < js.length; k++) {
        const a = js[i];
        const b = js[k];
        if (a.preso || b.preso) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minimo = PR * 1.4;
        if (d < minimo && d > 0.0001) {
          const f = (minimo - d) / 2;
          a.x -= (dx / d) * f;
          a.y -= (dy / d) * f;
          b.x += (dx / d) * f;
          b.y += (dy / d) * f;
        }
      }
    }

    jogo.frame = (jogo.frame || 0) + 1;
    for (let k = 0; k < js.length; k++) {
      const p = js[(k + jogo.frame) % js.length]; // ordem rotativa: ninguém tem prioridade fixa
      if (p.preso || jogo.fase !== "jogando" || jogo.pausa > 0) continue;
      const rival = outro(p.time);

      // quem está no próprio lado pega os invasores que encostarem nele
      if (ladoDe(p.x) === p.time) {
        for (const o of js) {
          if (o.time === p.time || o.preso || o.prot > 0 || ladoDe(o.x) !== p.time) continue;
          if (Math.hypot(o.x - p.x, o.y - p.y) < RAIO_PEGAR) prender(jogo, o);
        }
      }
      if (p.preso) continue;

      // pegar a bandeira rival (ela fica no lado rival)
      if (!p.levando && jogo.bandeiras[rival].estado === "base") {
        const b = BASE_BANDEIRA[rival];
        if (Math.hypot(b.x - p.x, b.y - p.y) < ALCANCE_BANDEIRA) {
          p.levando = true;
          jogo.bandeiras[rival] = { estado: "levada", portador: p };
          texto(jogo, p.x, p.y - SPRITE_H - 8, "Pegou a bandeira!", "#ffffff");
        }
      }

      // libertar os presos da própria equipe pisando no círculo
      const pr = PRISAO[p.time];
      if (Math.hypot(pr.x - p.x, pr.y - p.y) < pr.r * 0.8) {
        const presos = js.filter((o) => o.time === p.time && o.preso);
        if (presos.length) {
          presos.forEach((o) => soltar(jogo, o, PROT_LIBERTO));
          p.prot = Math.max(p.prot, PROT_LIBERTADOR);
          texto(jogo, pr.x, pr.y - 46, "Libertou!", "#7dff8a");
        }
      }

      // voltou ao próprio lado com a bandeira: ponto
      if (p.levando && ladoDe(p.x) === p.time) capturar(jogo, p);
    }
  }

  if (jogo.fase !== "jogando") return;
  // Tempo esgotado: mais pontos vence. Empatado, a próxima bandeira capturada decide (morte súbita).
  const [a, b] = jogo.pontos;
  if (jogo.tempo <= 0) {
    if (a !== b) encerrar(jogo, a > b ? "A" : "B");
    else jogo.morteSubita = true;
  }
}

/* ================================ DESENHO ================================ */

// Quadra desenhada por código (só usada se a imagem não for encontrada): mesma ideia da quadra.png
function desenharQuadraPadrao(ctx) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#38b6ff";
  ctx.fillRect(0, 0, LINHA - 10, H);
  ctx.fillStyle = "#ff3030";
  ctx.fillRect(LINHA + 10, 0, LINHA - 10, H);
  for (const t of ["A", "B"]) {
    const pr = PRISAO[t];
    ctx.fillStyle = t === "A" ? "#38b6ff" : "#ff3030";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// (x, y) = pé do mastro
function desenharBandeira(ctx, img, time, x, y, altura, relogio) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(relogio * 3 + (time === "A" ? 0 : 1.7)) * 0.025);
  if (img) {
    const w = altura * img.aspecto;
    ctx.drawImage(img.canvas, -w * 0.03, -altura, w, altura);
  } else {
    ctx.strokeStyle = "#eee";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -altura);
    ctx.stroke();
    ctx.fillStyle = time === "A" ? COR_A : COR_B;
    ctx.fillRect(0, -altura, altura * 0.55, altura * 0.3);
  }
  ctx.restore();
}

function desenharBandeiraNoChao(ctx, jogo, time, assets) {
  const b = BASE_BANDEIRA[time];
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 1, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (jogo.bandeiras[time].estado === "base") {
    desenharBandeira(ctx, assets.bandeiras[time], time, b.x, b.y, BANDEIRA_H, jogo.relogio);
  } else {
    // bandeira levada: marca o lugar vazio
    ctx.strokeStyle = time === "A" ? COR_A : COR_B;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(b.x, b.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function desenharJogador(ctx, jogo, p, sprite, assets) {
  const pes = p.y + PES;
  const cor = p.time === "A" ? COR_A : COR_B;
  ctx.save();
  if (p.preso) ctx.globalAlpha = 0.6;
  else if (p.prot > 0 && Math.floor(jogo.relogio * 8) % 2 === 0) ctx.globalAlpha = 0.5;

  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, pes - 1, PR + 1, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const balanco = Math.abs(Math.sin(p.anim * 12)) * (p.entrada.x || p.entrada.y ? 3 : 0);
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

  // bandeira rival nas mãos
  if (p.levando) {
    const rival = outro(p.time);
    desenharBandeira(ctx, assets.bandeiras[rival], rival, p.x + 11, pes - 2, BANDEIRA_LEVADA_H, jogo.relogio * 2);
  }

  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.fillStyle = "#fff";
  const ty = Math.max(12, pes - SPRITE_H - 4);
  if (p.preso) {
    const t = `PRESO ${Math.ceil(p.presoT)}s`;
    ctx.strokeText(t, p.x, ty);
    ctx.fillText(t, p.x, ty);
  } else if (p.tipo === "humano") {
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
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.fillStyle = e.cor;
      ctx.strokeText(e.texto, e.x, e.y - k * 34);
      ctx.fillText(e.texto, e.x, e.y - k * 34);
    }
    ctx.restore();
  }
}

function desenhar(ctx, jogo, assets, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (assets.quadra) ctx.drawImage(assets.quadra, 0, 0, W, H);
  else desenharQuadraPadrao(ctx);

  // ordena por profundidade (quem está mais embaixo aparece na frente)
  const itens = [];
  for (const t of ["A", "B"]) {
    itens.push({ y: BASE_BANDEIRA[t].y, desenhar: () => desenharBandeiraNoChao(ctx, jogo, t, assets) });
  }
  for (const p of jogo.jogadores) {
    itens.push({ y: p.y + PES, desenhar: () => desenharJogador(ctx, jogo, p, assets.sprites[p.id - 1], assets) });
  }
  itens.sort((a, c) => a.y - c.y);
  itens.forEach((it) => it.desenhar());
  desenharEfeitos(ctx, jogo);

  if (jogo.pausa > 0) {
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.fillStyle = "#ffe14d";
    ctx.strokeText("Ponto!", W / 2, H / 2);
    ctx.fillText("Ponto!", W / 2, H / 2);
  }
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
      className="bd-joy"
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
        className="bd-joy-knob"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

// Controles na tela de um humano: só o joystick (pegar, entregar e roubar é tudo automático).
function Pad({ jogador, toque, parte }) {
  return (
    <div className={`bd-pad bd-pad-j${jogador.id} bd-pad-${jogador.time === "A" ? "a" : "b"} bd-pad-${parte}`}>
      <span className="bd-pad-rotulo">J{jogador.id}</span>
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
    Equipe 1 = jogadores 1 e 2 (lado azul), Equipe 2 = jogadores 3 e 4 (lado vermelho).
    Quem faltar na lista vira bot. Sem a lista, o jogo pergunta quantos humanos serão.
  - onFim(vencedor, placar): chamado no botão "Continuar" ao fim da partida
    (vencedor "A" ou "B"; placar { A, B } = bandeiras capturadas por cada equipe).
  - onSair(): opcional; se vier, aparece o botão de sair no placar.
  - dificuldade: "facil" | "medio" | "dificil" (só afeta os bots).
*/
export default function Bandeirinha({ jogadores = [], onFim, onSair, dificuldade = "medio" }) {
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
  const assetsRef = useRef({ quadra: null, bandeiras: { A: null, B: null }, sprites: [] });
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
    const chave = [j.fase, j.pontos[0], j.pontos[1], Math.ceil(j.tempo), j.morteSubita].join("|");
    if (chave !== chaveRef.current) {
      chaveRef.current = chave;
      setUi(estadoUi(j));
    }
  }, []);

  // carrega imagens
  const spritesChave = participantes.map((j) => j.sprite).join("|");
  useEffect(() => {
    let ativo = true;
    const fontes = [IMAGENS.quadra, IMAGENS.azUL, IMAGENS.vermelha, ...jogoRef.current.jogadores.map((j) => j.sprite)];
    Promise.all(fontes.map(carregarImagem)).then(([quadra, azul, vermelha, ...sprites]) => {
      if (!ativo) return;
      assetsRef.current = {
        quadra: prepararQuadra(quadra),
        bandeiras: { A: prepararBandeira(azul, BANDEIRA_H * 2), B: prepararBandeira(vermelha, BANDEIRA_H * 2) },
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
      <div className="bd-container">
        <div className="bd-pergunta">
          <h2>Quantos jogadores humanos?</h2>
          <p>As vagas que sobrarem serão preenchidas por bots (sempre 4 jogando).</p>
          <div className="bd-pergunta-grade">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" className="bd-btn" onClick={() => setEscolhaHumanos(n)}>
                {n} {n === 1 ? "humano" : "humanos"}
              </button>
            ))}
          </div>
          {onSair && (
            <button type="button" className="bd-btn bd-btn-sec" onClick={onSair}>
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
      className={`bd-container${mostrarPads ? " bd-com-pads" : ""}`}
      style={{
        "--bd-esq": padsEsq.length ? "var(--bd-col)" : "0px",
        "--bd-dir": padsDir.length ? "var(--bd-col)" : "0px",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="bd-palco">
        <div className={`bd-lado bd-lado-esq bd-lado-${padsEsq.length}`}>{mostrarPads && renderPads(padsEsq)}</div>

        <div className="bd-centro">
          <div className="bd-placar">
            {onSair && (
              <button type="button" className="bd-icone" onClick={onSair} aria-label="Sair do jogo">
                ✕
              </button>
            )}
            <div className="bd-placar-meio">
              <div className="bd-time bd-time-a">
                {NOMES_EQUIPE.A} <span>{ui.placar[0]}</span>
              </div>
              <div className="bd-tempo">
                {ui.morteSubita ? "Morte súbita" : formatarTempo(ui.tempo)} · 🚩 até {PONTOS_VITORIA}
              </div>
              <div className="bd-time bd-time-b">
                <span>{ui.placar[1]}</span> {NOMES_EQUIPE.B}
              </div>
            </div>
            {!ehToque && humanos.length > 0 && (
              <button
                type="button"
                className="bd-icone"
                onClick={() => setPadsLigados((v) => !v)}
                aria-pressed={padsLigados}
                aria-label="Controles na tela"
                title="Controles na tela (para jogar com o mouse)"
              >
                🎮
              </button>
            )}
          </div>

          <div className="bd-campo-wrap">
            <canvas ref={canvasRef} className="bd-canvas" />

            {ui.fase === "inicio" && (
              <div className="bd-overlay">
                <h2>🚩 Bandeirinha</h2>
                <p>
                  <b className="bd-time-a">{NOMES_EQUIPE.A}</b> (J1 + J2, lado azul) contra{" "}
                  <b className="bd-time-b">{NOMES_EQUIPE.B}</b> (J3 + J4, lado vermelho)
                </p>
                <p className="bd-regras">
                  Pegue a bandeira do rival e volte ao seu lado para marcar ponto. No lado rival, quem for tocado por
                  um rival vai preso no círculo da sua cor; um colega livre que pisar no círculo liberta os presos.
                  Primeiro a 3 pontos vence; no fim do tempo, quem tiver mais.
                </p>
                {humanos.length > 0 ? (
                  <ul className={humanos.length > 2 ? "bd-lista-2col" : undefined}>
                    {humanos.map((j) => (
                      <li key={j.id}>
                        <b>J{j.id}</b>: {mostrarPads ? "controles na tela" : TECLAS[j.indiceHumano].rotulo}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Só bots na rua!</p>
                )}
                <p className="bd-bots-info">
                  {4 - humanos.length > 0
                    ? `${4 - humanos.length} vaga(s) preenchida(s) por bots`
                    : "Quatro jogadores humanos"}
                </p>
                <button type="button" className="bd-btn" onClick={iniciar}>
                  Jogar
                </button>
              </div>
            )}

            {ui.fase === "fim" && (
              <div className="bd-overlay">
                <h2>Fim de jogo!</h2>
                <p className="bd-resultado">
                  {ui.placar[0]} x {ui.placar[1]}
                </p>
                <p>
                  <b className={ui.vencedor === "A" ? "bd-time-a" : "bd-time-b"}>{NOMES_EQUIPE[ui.vencedor]}</b> venceu!
                </p>
                <div className="bd-botoes">
                  <button type="button" className="bd-btn" onClick={reiniciar}>
                    Jogar de novo
                  </button>
                  {onFim && (
                    <button type="button" className="bd-btn bd-btn-sec" onClick={finalizar}>
                      Continuar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`bd-lado bd-lado-dir bd-lado-${padsDir.length}`}>{mostrarPads && renderPads(padsDir)}</div>
      </div>
    </div>
  );
}