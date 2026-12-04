import React, { useCallback, useEffect, useRef, useState } from "react";
import "./style.css";

// Personagens
import Jogador1 from "../../../Personagens/Jogador1.png";
import Jogador2 from "../../../Personagens/Jogador2.png";
import Jogador3 from "../../../Personagens/Jogador3.png";
import Jogador4 from "../../../Personagens/Jogador4.png";

/* ===================== IMAGENS DO CAMPO E DA BOLA ======================= */
// O campo e a bola ficam na mesma pasta deste jogo. Em vez de importar um nome fixo (se o
// arquivo tiver outro nome a compilação do projeto inteiro quebra), procuramos na pasta por
// arquivos com "campo"/"field" e "bola"/"ball" no nome. Se não achar, o campo e a bola são
// desenhados por código e o jogo continua jogável.
function imagensDaPasta() {
  try {
    const contexto = require.context("./", false, /\.(png|jpe?g|webp|gif|svg)$/i);
    return contexto.keys().map((chave) => {
      const modulo = contexto(chave);
      return {
        nome: chave.replace(/^\.\//, "").toLowerCase(),
        src: typeof modulo === "string" ? modulo : modulo && modulo.default,
      };
    });
  } catch (e) {
    return [];
  }
}

const IMAGENS_DA_PASTA = imagensDaPasta();

function acharImagem(regex) {
  const achada = IMAGENS_DA_PASTA.find((i) => i.src && regex.test(i.nome));
  return achada ? achada.src : null;
}

const CAMPO_PADRAO = acharImagem(/campo|field|gramado|estadio|pitch/);
const BOLA_PADRAO = acharImagem(/bola|ball/);

/* ============================ CONFIGURAÇÕES ============================ */

const SPRITES_PADRAO = [Jogador1, Jogador2, Jogador3, Jogador4];

const W = 800; // largura lógica do campo
const H = 450; // altura lógica do campo

const PR = 20; // raio do jogador (colisão)
const BR = 14; // raio da bola
const SPRITE_H = 60; // altura desenhada do sprite
const PES = 10; // distância do centro de colisão até os pés do sprite

// Medidas conferidas na imagem do campo (linhas de fundo e laterais já na escala 800x450)
const MARGEM_X = 26; // linha de fundo (onde ficam os gols)
const TOPO = 22; // linha lateral de cima
const BASE = 424; // linha lateral de baixo
const GOL_Y1 = 165; // início da boca do gol (o gol é desenhado por código com essa medida)
const GOL_Y2 = 285; // fim da boca do gol
const GOL_FUNDO = 3; // fundo da rede

// Limites de movimento dos jogadores
const LIM = { x1: MARGEM_X + PR + 4, x2: W - MARGEM_X - PR - 4, y1: TOPO + 30, y2: BASE - 8 };

const VEL = 215; // velocidade máxima dos jogadores (px/s)
const FORCA_CHUTE = 600; // velocidade da bola após um chute
const VEL_MAX_BOLA = 760;
const TEMPO_PARTIDA = 60; // segundos
const FATOR_BOT = { facil: 0.65, medio: 0.82, dificil: 0.95 };
const ERRO_BOT = { facil: 0.3, medio: 0.125, dificil: 0.05 }; // erro de pontaria dos bots (rad)

const COR_A = "#3d8bff";
const COR_B = "#ff4040";
const NOMES_EQUIPE = { A: "Equipe 1", B: "Equipe 2" };

const TECLAS = [
  { cima: "KeyW", baixo: "KeyS", esq: "KeyA", dir: "KeyD", chute: "Space", rotulo: "W A S D + Espaço" },
  { cima: "ArrowUp", baixo: "ArrowDown", esq: "ArrowLeft", dir: "ArrowRight", chute: "Enter", rotulo: "Setas + Enter" },
  { cima: "KeyI", baixo: "KeyK", esq: "KeyJ", dir: "KeyL", chute: "KeyU", rotulo: "I J K L + U" },
  { cima: "Numpad8", baixo: "Numpad5", esq: "Numpad4", dir: "Numpad6", chute: "Numpad0", rotulo: "Numpad 8 4 5 6 + 0" },
];
const TECLAS_BLOQUEADAS = new Set(TECLAS.flatMap((t) => [t.cima, t.baixo, t.esq, t.dir, t.chute]));

/* ============================== UTILITÁRIOS ============================ */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function normalizar(x, y) {
  const d = Math.hypot(x, y);
  return d > 0 ? { x: x / d, y: y / d } : { x: 0, y: 0 };
}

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

// Remove o fundo branco (ou transparente) dos sprites e corta as sobras
function prepararSprite(img) {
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
  return { canvas: reduzir(out, SPRITE_H * 2), aspecto: cw / ch };
}

// A imagem da bola vem como um retângulo com o "fundo xadrez" de transparência embutido.
// Em vez de espremer a imagem inteira num quadrado, recortamos um círculo no centro
// (só a bola) e usamos esse recorte.
function prepararBola(img) {
  if (!img) return null;
  const lado = Math.min(img.naturalWidth, img.naturalHeight) * 0.9;
  const cx = img.naturalWidth / 2;
  const cy = img.naturalHeight / 2;
  const tam = 256;
  const c = document.createElement("canvas");
  c.width = tam;
  c.height = tam;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.beginPath();
  ctx.arc(tam / 2, tam / 2, tam / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, tam, tam);
  return reduzir(c, 64);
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
    return {
      id: i + 1,
      tipo,
      sprite: dado.sprite || SPRITES_PADRAO[i],
      indiceHumano,
    };
  });
}

/* ================================ JOGO ================================= */

const POSICOES_INICIAIS = [
  { x: 230, y: 150 },
  { x: 230, y: 300 },
  { x: 570, y: 150 },
  { x: 570, y: 300 },
];

function reposicionar(jogo) {
  jogo.bola = { x: W / 2, y: H / 2, vx: 0, vy: 0, rot: 0 };
  jogo.parado = 0;
  jogo.jogadores.forEach((p, i) => {
    p.x = POSICOES_INICIAIS[i].x;
    p.y = POSICOES_INICIAIS[i].y;
    p.vx = 0;
    p.vy = 0;
    p.cd = 0;
    p.persegue = false;
  });
}

function criarJogo(jogadoresCfg, dificuldade) {
  const jogo = {
    fase: "inicio", // inicio | jogando | gol | fim
    tempo: TEMPO_PARTIDA,
    ouro: false,
    placar: [0, 0],
    pausa: 0,
    ultimoGol: null,
    golLado: null, // "esq" | "dir": em qual gol a bola entrou
    parado: 0, // há quanto tempo a bola está parada (segurança contra bola encalhada)
    fator: FATOR_BOT[dificuldade] ?? FATOR_BOT.medio,
    erroMira: ERRO_BOT[dificuldade] ?? ERRO_BOT.medio,
    bola: null,
    jogadores: jogadoresCfg.map((c, i) => ({
      ...c,
      time: i < 2 ? "A" : "B",
      x: 0, y: 0, vx: 0, vy: 0, cd: 0, persegue: false, mira: null,
    })),
  };
  reposicionar(jogo);
  return jogo;
}

function estadoUi(jogo) {
  return {
    fase: jogo.fase,
    placar: [...jogo.placar],
    tempo: Math.ceil(jogo.tempo),
    ouro: jogo.ouro,
    ultimoGol: jogo.ultimoGol,
  };
}

function marcarGol(jogo, time) {
  jogo.placar[time === "A" ? 0 : 1] += 1;
  jogo.fase = "gol";
  jogo.pausa = 2;
  jogo.ultimoGol = time;
  jogo.golLado = time === "A" ? "dir" : "esq";
}

function tentarChute(jogo, p, dirX, dirY) {
  const b = jogo.bola;
  const d = Math.hypot(b.x - p.x, b.y - p.y);
  if (p.cd > 0 || d > PR + BR + 10) return;
  const dir = normalizar(dirX, dirY);
  if (dir.x === 0 && dir.y === 0) return;
  b.vx = dir.x * FORCA_CHUTE + p.vx * 0.3;
  b.vy = dir.y * FORCA_CHUTE + p.vy * 0.3;
  p.cd = 0.35;
}

/* ---------------------------------- IA ---------------------------------- */

// Ajusta a direção do chute para a bola nunca ser empurrada contra a parede. Era isso que
// travava a partida: os bots ficavam empurrando a bola contra a lateral/canto, um de cada
// lado, e ninguém conseguia tirá-la de lá.
function corrigirParede(b, x, y) {
  const perto = 48;
  const naAlturaDoGol = b.y > GOL_Y1 - 25 && b.y < GOL_Y2 + 25;
  if (b.y < TOPO + perto) y = Math.max(y, 0.45);
  if (b.y > BASE - perto) y = Math.min(y, -0.45);
  if (!naAlturaDoGol) {
    if (b.x < MARGEM_X + perto) x = Math.max(x, 0.45);
    if (b.x > W - MARGEM_X - perto) x = Math.min(x, -0.45);
  }
  return normalizar(x, y);
}

// Distância de um ponto (px, py) até o segmento (ax, ay) -> (bx, by)
function distanciaSegmento(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// Escolhe em que ponto do gol mirar: o canto/centro com mais folga em relação aos adversários
// (sem isso os bots só chutavam no meio e a defesa, parada ali, bloqueava quase tudo)
function escolherMira(jogo, p, b) {
  const golX = p.time === "A" ? W : 0;
  const adversarios = jogo.jogadores.filter((q) => q.time !== p.time);
  const folga = (y) =>
    Math.min(...adversarios.map((q) => distanciaSegmento(q.x, q.y, b.x, b.y, golX, y)));
  const atual = p.mira == null ? H / 2 : p.mira;
  let melhor = atual;
  let melhorFolga = folga(atual) + 12; // pequena vantagem para a mira atual (evita ficar trocando)
  [H / 2, GOL_Y1 + 28, GOL_Y2 - 28].forEach((y) => {
    const f = folga(y);
    if (f > melhorFolga) {
      melhor = y;
      melhorFolga = f;
    }
  });
  p.mira = melhor;
  return melhor;
}

function iaBot(jogo, p) {
  const b = jogo.bola;
  const gol = { x: p.time === "A" ? W : 0, y: escolherMira(jogo, p, b) };
  const parceiro = jogo.jogadores.find((q) => q.time === p.time && q !== p);

  const dMim = Math.hypot(b.x - p.x, b.y - p.y);
  const dPar = parceiro ? Math.hypot(b.x - parceiro.x, b.y - parceiro.y) : Infinity;
  const efMim = dMim - (p.persegue ? 30 : 0);
  const efPar = parceiro
    ? dPar - (parceiro.persegue ? 30 : 0) - (parceiro.tipo === "humano" ? 45 : 0)
    : Infinity;
  p.persegue = efMim < efPar || (efMim === efPar && parceiro && p.id < parceiro.id);

  const u = normalizar(gol.x - b.x, gol.y - b.y); // direção bola -> gol adversário
  const k = corrigirParede(b, u.x, u.y); // direção em que o bot quer chutar
  const paraBola = normalizar(b.x - p.x, b.y - p.y);
  const aFrente = (p.x - b.x) * k.x + (p.y - b.y) * k.y > 6; // bot está na frente da bola

  let alvo;
  if (p.persegue) {
    if (aFrente) {
      // contorna a bola para ficar atrás dela
      alvo = { x: b.x - k.x * 60, y: b.y + (p.y >= b.y ? 1 : -1) * 60 };
    } else {
      alvo = { x: b.x - k.x * (PR + BR - 6), y: b.y - k.y * (PR + BR - 6) };
    }
  } else {
    // apoio / defesa
    const homeX = p.time === "A" ? 0.22 * W : 0.78 * W;
    alvo = { x: homeX + (b.x - homeX) * 0.35, y: H / 2 + (b.y - H / 2) * 0.7 };
  }
  alvo.x = clamp(alvo.x, LIM.x1, LIM.x2);
  alvo.y = clamp(alvo.y, LIM.y1, LIM.y2);

  const dx = alvo.x - p.x;
  const dy = alvo.y - p.y;
  const dist = Math.hypot(dx, dy);
  const forca = dist < 5 ? 0 : Math.min(1, dist / 30);
  const dir = normalizar(dx, dy);

  let chute = false;
  let dirX = k.x;
  let dirY = k.y;
  if (p.persegue && p.cd <= 0 && dMim < PR + BR + 8) {
    const alinhado = paraBola.x * k.x + paraBola.y * k.y > 0.35; // a bola está na direção do chute
    const encalhada = Math.hypot(b.vx, b.vy) < 40;
    if (alinhado && Math.random() < 0.3) {
      chute = true;
    } else if (!alinhado && encalhada && Math.random() < 0.3) {
      // do lado errado da bola (ou ela está presa na parede): chuta de lado para destravar
      const s = corrigirParede(b, paraBola.x * 0.8 + k.x * 0.5, paraBola.y * 0.8 + k.y * 0.5);
      dirX = s.x;
      dirY = s.y;
      chute = true;
    }
    if (chute) {
      const erro = (Math.random() - 0.5) * 2 * jogo.erroMira;
      const bx = dirX;
      const by = dirY;
      dirX = bx * Math.cos(erro) - by * Math.sin(erro);
      dirY = bx * Math.sin(erro) + by * Math.cos(erro);
    }
  }
  return { ix: dir.x * forca, iy: dir.y * forca, chute, dirX, dirY };
}

/* ------------------------------ ATUALIZAÇÃO ----------------------------- */

// Depois do gol a bola continua rolando para dentro da rede e para no fundo dela
function deslizarBolaNaRede(jogo, dt) {
  const b = jogo.bola;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const atrito = Math.pow(0.05, dt);
  b.vx *= atrito;
  b.vy *= atrito;
  b.rot += ((Math.hypot(b.vx, b.vy) * dt) / BR) * (b.vx >= 0 ? 1 : -1);
  const esq = jogo.golLado === "esq";
  const xMin = esq ? GOL_FUNDO + BR : W - MARGEM_X;
  const xMax = esq ? MARGEM_X : W - GOL_FUNDO - BR;
  if (b.x < xMin) { b.x = xMin; b.vx = Math.abs(b.vx) * 0.3; }
  if (b.x > xMax) { b.x = xMax; b.vx = -Math.abs(b.vx) * 0.3; }
  if (b.y < GOL_Y1 + BR) { b.y = GOL_Y1 + BR; b.vy = Math.abs(b.vy) * 0.3; }
  if (b.y > GOL_Y2 - BR) { b.y = GOL_Y2 - BR; b.vy = -Math.abs(b.vy) * 0.3; }
}

// `toques` é uma lista com o estado dos controles na tela de cada humano ({ x, y, chute })
function atualizar(jogo, dt, teclas, toques) {
  if (jogo.fase === "inicio" || jogo.fase === "fim") return;

  if (jogo.fase === "gol") {
    jogo.pausa -= dt;
    deslizarBolaNaRede(jogo, dt);
    if (jogo.pausa <= 0) {
      if (jogo.ouro) {
        jogo.fase = "fim";
      } else {
        reposicionar(jogo);
        jogo.fase = "jogando";
      }
    }
    return;
  }

  // relógio
  if (!jogo.ouro) {
    jogo.tempo = Math.max(0, jogo.tempo - dt);
    if (jogo.tempo === 0) {
      if (jogo.placar[0] !== jogo.placar[1]) {
        jogo.fase = "fim";
        return;
      }
      jogo.ouro = true; // empate: gol de ouro
    }
  }

  const b = jogo.bola;

  // jogadores
  for (const p of jogo.jogadores) {
    let ix = 0, iy = 0, chute = false;
    let dirX = 0, dirY = 0;

    if (p.tipo === "humano") {
      const t = TECLAS[p.indiceHumano];
      if (t) {
        if (teclas.has(t.esq)) ix -= 1;
        if (teclas.has(t.dir)) ix += 1;
        if (teclas.has(t.cima)) iy -= 1;
        if (teclas.has(t.baixo)) iy += 1;
        chute = teclas.has(t.chute);
      }
      const tq = toques && toques[p.indiceHumano];
      if (tq) {
        ix += tq.x;
        iy += tq.y;
        chute = chute || tq.chute;
      }
      const mag = Math.hypot(ix, iy);
      if (mag > 1) {
        ix /= mag;
        iy /= mag;
      }
      const mov = normalizar(ix, iy);
      const paraBola = normalizar(b.x - p.x, b.y - p.y);
      if (mov.x === 0 && mov.y === 0) {
        // sem direção apertada: chuta rumo ao gol adversário (mira assistida)
        const g = normalizar((p.time === "A" ? W : 0) - b.x, H / 2 - b.y);
        dirX = paraBola.x + g.x * 0.5;
        dirY = paraBola.y + g.y * 0.5;
      } else {
        dirX = paraBola.x + mov.x * 0.7;
        dirY = paraBola.y + mov.y * 0.7;
      }
    } else {
      const r = iaBot(jogo, p);
      ix = r.ix;
      iy = r.iy;
      chute = r.chute;
      dirX = r.dirX;
      dirY = r.dirY;
    }

    p.cd = Math.max(0, p.cd - dt);
    if (chute) tentarChute(jogo, p, dirX, dirY);

    const vmax = VEL * (p.tipo === "bot" ? jogo.fator : 1);
    const k = Math.min(1, 10 * dt);
    p.vx += (ix * vmax - p.vx) * k;
    p.vy += (iy * vmax - p.vy) * k;
    p.x = clamp(p.x + p.vx * dt, LIM.x1, LIM.x2);
    p.y = clamp(p.y + p.vy * dt, LIM.y1, LIM.y2);
  }

  // jogador x jogador
  const js = jogo.jogadores;
  for (let i = 0; i < js.length; i++) {
    for (let j = i + 1; j < js.length; j++) {
      const dx = js[j].x - js[i].x;
      const dy = js[j].y - js[i].y;
      const d = Math.hypot(dx, dy);
      const min = PR * 2 - 6;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        js[i].x -= nx * push; js[i].y -= ny * push;
        js[j].x += nx * push; js[j].y += ny * push;
      }
    }
  }
  for (const p of js) {
    p.x = clamp(p.x, LIM.x1, LIM.x2);
    p.y = clamp(p.y, LIM.y1, LIM.y2);
  }

  // bola
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const atrito = Math.pow(0.35, dt);
  b.vx *= atrito;
  b.vy *= atrito;

  // jogador x bola
  for (const p of js) {
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = PR + BR;
    if (d < min) {
      const nx = d > 0 ? dx / d : 1;
      const ny = d > 0 ? dy / d : 0;
      b.x = p.x + nx * min;
      b.y = p.y + ny * min;
      const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
      if (rel < 0) {
        b.vx -= 1.6 * rel * nx;
        b.vy -= 1.6 * rel * ny;
      }
    }
  }

  const vel = Math.hypot(b.vx, b.vy);
  if (vel > VEL_MAX_BOLA) {
    b.vx = (b.vx / vel) * VEL_MAX_BOLA;
    b.vy = (b.vy / vel) * VEL_MAX_BOLA;
  }
  b.rot += (Math.hypot(b.vx, b.vy) * dt / BR) * (b.vx >= 0 ? 1 : -1);

  // segurança: bola parada por muito tempo (fora do pontapé inicial) ganha um empurrão
  if (Math.hypot(b.vx, b.vy) < 12 && Math.hypot(b.x - W / 2, b.y - H / 2) > 20) jogo.parado += dt;
  else jogo.parado = 0;
  if (jogo.parado > 3) {
    const d = normalizar(W / 2 - b.x, H / 2 - b.y);
    b.vx = d.x * 220 + (Math.random() - 0.5) * 80;
    b.vy = d.y * 220 + (Math.random() - 0.5) * 80;
    jogo.parado = 0;
  }

  // paredes
  if (b.y - BR < TOPO) { b.y = TOPO + BR; b.vy = Math.abs(b.vy) * 0.8; }
  if (b.y + BR > BASE) { b.y = BASE - BR; b.vy = -Math.abs(b.vy) * 0.8; }

  const naBoca = b.y > GOL_Y1 + BR * 0.5 && b.y < GOL_Y2 - BR * 0.5;
  if (b.x - BR < MARGEM_X) {
    if (naBoca) {
      if (b.x < MARGEM_X) { marcarGol(jogo, "B"); return; }
    } else {
      b.x = MARGEM_X + BR;
      b.vx = Math.abs(b.vx) * 0.8;
    }
  }
  if (b.x + BR > W - MARGEM_X) {
    if (naBoca) {
      if (b.x > W - MARGEM_X) { marcarGol(jogo, "A"); return; }
    } else {
      b.x = W - MARGEM_X - BR;
      b.vx = -Math.abs(b.vx) * 0.8;
    }
  }

  // bola encostada na parede não "atravessa" o jogador: quem cede é o jogador
  for (const p of js) {
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const d = Math.hypot(dx, dy);
    const min = PR + BR;
    if (d < min - 0.5) {
      const nx = d > 0 ? dx / d : 0;
      const ny = d > 0 ? dy / d : 1;
      p.x = clamp(b.x + nx * min, LIM.x1, LIM.x2);
      p.y = clamp(b.y + ny * min, LIM.y1, LIM.y2);
    }
  }
}

/* ------------------------------- DESENHO -------------------------------- */

// Campo desenhado por código (usado só se a imagem do campo não for encontrada)
function desenharCampoPadrao(ctx) {
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? "#2f8a3a" : "#37963f";
    ctx.fillRect((W / 16) * i, 0, W / 16 + 1, H);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2;
  ctx.strokeRect(MARGEM_X, TOPO, W - 2 * MARGEM_X, BASE - TOPO);
  ctx.beginPath();
  ctx.moveTo(W / 2, TOPO);
  ctx.lineTo(W / 2, BASE);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(MARGEM_X, 95, 125, 260);
  ctx.strokeRect(W - MARGEM_X - 125, 95, 125, 260);
  ctx.strokeRect(MARGEM_X, 150, 45, 150);
  ctx.strokeRect(W - MARGEM_X - 45, 150, 45, 150);
}

// Os gols são desenhados por cima do campo com a mesma medida usada na regra do gol
// (o gol pequeno da imagem não combinava com a área em que a bola contava como gol)
function desenharGols(ctx) {
  [[GOL_FUNDO, MARGEM_X], [W - MARGEM_X, W - GOL_FUNDO]].forEach(([x1, x2]) => {
    ctx.fillStyle = "#0f3d16";
    ctx.fillRect(x1, GOL_Y1, x2 - x1, GOL_Y2 - GOL_Y1);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = GOL_Y1; y <= GOL_Y2; y += 8) {
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
    }
    for (let x = x1; x <= x2; x += 6) {
      ctx.moveTo(x, GOL_Y1);
      ctx.lineTo(x, GOL_Y2);
    }
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.strokeRect(x1, GOL_Y1, x2 - x1, GOL_Y2 - GOL_Y1);
  });
}

function desenharJogador(ctx, p, sprite) {
  const pes = p.y + PES;
  const cor = p.time === "A" ? COR_A : COR_B;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(p.x, pes - 1, PR, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (sprite) {
    const h = SPRITE_H;
    const w = h * sprite.aspecto;
    ctx.drawImage(sprite.canvas, p.x - w / 2, pes - h, w, h);
  } else {
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PR, 0, Math.PI * 2);
    ctx.fill();
  }

  if (p.tipo === "humano") {
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.fillStyle = "#fff";
    const ty = Math.max(12, pes - SPRITE_H - 4);
    ctx.strokeText(`J${p.id}`, p.x, ty);
    ctx.fillText(`J${p.id}`, p.x, ty);
  }
}

function desenharBola(ctx, b, img) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.rot);
  if (img) {
    ctx.drawImage(img, -BR, -BR, BR * 2, BR * 2);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, BR, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#222";
    ctx.stroke();
    ctx.fillStyle = "#222";
    ctx.beginPath();
    ctx.arc(0, 0, BR * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(BR * 0.75, -BR * 0.1, BR * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function desenhar(ctx, jogo, assets, dpr) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (assets.campo) {
    ctx.drawImage(assets.campo, 0, 0, W, H);
  } else {
    desenharCampoPadrao(ctx);
  }
  desenharGols(ctx);

  const b = jogo.bola;

  // sombra da bola
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + BR - 2, BR * 0.9, BR * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // ordena por profundidade (quem está mais embaixo aparece na frente)
  const itens = jogo.jogadores.map((p) => ({
    y: p.y + PES,
    desenhar: () => desenharJogador(ctx, p, assets.sprites[p.id - 1]),
  }));
  itens.push({ y: b.y + BR * 0.6, desenhar: () => desenharBola(ctx, b, assets.bola) });
  itens.sort((a, c) => a.y - c.y);
  itens.forEach((it) => it.desenhar());
}

/* ============================ CONTROLES DE TOQUE ======================== */

// Joystick virtual (funciona com toque e com mouse). Cada humano tem o seu.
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
      className="fut-joy"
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
        className="fut-joy-knob"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function BotaoChute({ onEstado }) {
  const [pressionado, setPressionado] = useState(false);
  const mudar = (valor) => {
    setPressionado(valor);
    onEstado(valor);
  };
  return (
    <button
      type="button"
      className={`fut-chute${pressionado ? " fut-chute-on" : ""}`}
      aria-label="Chutar"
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
      CHUTAR
    </button>
  );
}

// Controles na tela de um humano. `parte` permite separar o joystick (esquerda) do botão de
// chute (direita) quando só há um humano, que é a posição natural para jogar no celular.
function Pad({ jogador, toque, parte }) {
  return (
    <div className={`fut-pad fut-pad-j${jogador.id} fut-pad-${jogador.time === "A" ? "a" : "b"} fut-pad-${parte}`}>
      <span className="fut-pad-rotulo">J{jogador.id}</span>
      {parte !== "chute" && (
        <Joystick
          rotulo={`Mover o jogador ${jogador.id}`}
          onMover={(v) => {
            toque.x = v.x;
            toque.y = v.y;
          }}
        />
      )}
      {parte !== "joystick" && (
        <BotaoChute
          onEstado={(v) => {
            toque.chute = v;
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
    Equipe 1 = jogadores 1 e 2, Equipe 2 = jogadores 3 e 4. Quem faltar na lista vira bot.
  - onFim(vencedor, placar): chamado no botão "Continuar" ao fim da partida (vencedor "A" ou "B").
  - onSair(): opcional; se vier, aparece o botão de sair no placar.
  - dificuldade: "facil" | "medio" | "dificil" (só afeta os bots).
  - imagemCampo / imagemBola: opcionais, caso queira indicar as imagens explicitamente.
*/
export default function Futebol({
  jogadores = [],
  onFim,
  onSair,
  dificuldade = "medio",
  imagemCampo,
  imagemBola,
}) {
  // Se o jogo for aberto sem a lista de jogadores, ele mesmo pergunta quantos humanos serão
  // (antes disso a partida começava sempre com 4 bots)
  const informado = Array.isArray(jogadores) && jogadores.length > 0;
  const [escolhaHumanos, setEscolhaHumanos] = useState(null);
  const perguntar = !informado && escolhaHumanos === null;
  const listaJogadores = informado
    ? jogadores
    : [0, 1, 2, 3].map((i) => ({ id: i + 1, tipo: i < (escolhaHumanos || 0) ? "humano" : "bot" }));
  const participantes = normalizarJogadores(listaJogadores);
  const assinatura = participantes.map((j) => (j.tipo === "humano" ? "H" : "B")).join("");

  // O jogo é recriado se a configuração de humanos/bots mudar (antes ela era lida só uma vez
  // e qualquer mudança depois da montagem era ignorada)
  const jogoRef = useRef(null);
  if (!jogoRef.current || jogoRef.current.assinatura !== assinatura) {
    jogoRef.current = criarJogo(participantes, dificuldade);
    jogoRef.current.assinatura = assinatura;
  }

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const assetsRef = useRef({ campo: null, bola: null, sprites: [] });
  const teclasRef = useRef(new Set());
  const toquesRef = useRef([0, 1, 2, 3].map(() => ({ x: 0, y: 0, chute: false })));
  const chaveRef = useRef("");
  const onFimRef = useRef(onFim);
  onFimRef.current = onFim;

  const [ui, setUi] = useState(() => estadoUi(jogoRef.current));
  const [ehToque] = useState(detectarToque);
  const [padsLigados, setPadsLigados] = useState(ehToque);

  const sincronizar = useCallback(() => {
    const j = jogoRef.current;
    const chave = [j.fase, j.placar[0], j.placar[1], Math.ceil(j.tempo), j.ouro, j.ultimoGol].join("|");
    if (chave !== chaveRef.current) {
      chaveRef.current = chave;
      setUi(estadoUi(j));
    }
  }, []);

  // carrega imagens
  const spritesChave = participantes.map((j) => j.sprite).join("|");
  useEffect(() => {
    let ativo = true;
    const fontes = [
      imagemCampo || CAMPO_PADRAO,
      imagemBola || BOLA_PADRAO,
      ...jogoRef.current.jogadores.map((j) => j.sprite),
    ];
    Promise.all(fontes.map(carregarImagem)).then(([campo, bola, ...sprites]) => {
      if (!ativo) return;
      assetsRef.current = { campo, bola: prepararBola(bola), sprites: sprites.map(prepararSprite) };
    });
    return () => {
      ativo = false;
    };
  }, [spritesChave, imagemCampo, imagemBola]);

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
      t.chute = false;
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
    onFimRef.current?.(a > b ? "A" : "B", { A: a, B: b });
  };

  const humanos = jogoRef.current.jogadores.filter((j) => j.tipo === "humano");
  const mostrarPads = padsLigados && humanos.length > 0;
  const dividido = humanos.length === 1; // um humano só: joystick à esquerda, chute à direita
  const padsEsq = dividido
    ? [{ j: humanos[0], parte: "joystick" }]
    : humanos.filter((j) => j.time === "A").map((j) => ({ j, parte: "tudo" }));
  const padsDir = dividido
    ? [{ j: humanos[0], parte: "chute" }]
    : humanos.filter((j) => j.time === "B").map((j) => ({ j, parte: "tudo" }));
  const renderPads = (lista) =>
    lista.map(({ j, parte }) => (
      <Pad key={`${j.id}-${parte}`} jogador={j} parte={parte} toque={toquesRef.current[j.indiceHumano]} />
    ));

  const formatarTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const vencedor = ui.placar[0] > ui.placar[1] ? "A" : "B";

  if (perguntar) {
    return (
      <div className="fut-container">
        <div className="fut-pergunta">
          <h2>Quantos jogadores humanos?</h2>
          <p>As vagas que sobrarem serão preenchidas por bots (sempre 4 em campo).</p>
          <div className="fut-pergunta-grade">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" className="fut-btn" onClick={() => setEscolhaHumanos(n)}>
                {n} {n === 1 ? "humano" : "humanos"}
              </button>
            ))}
          </div>
          {onSair && (
            <button type="button" className="fut-btn fut-btn-sec" onClick={onSair}>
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
      className={`fut-container${mostrarPads ? " fut-com-pads" : ""}`}
      style={{
        "--fut-esq": padsEsq.length ? "var(--fut-col)" : "0px",
        "--fut-dir": padsDir.length ? "var(--fut-col)" : "0px",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="fut-palco">
        <div className={`fut-lado fut-lado-esq fut-lado-${padsEsq.length}`}>
          {mostrarPads && renderPads(padsEsq)}
        </div>

        <div className="fut-centro">
          <div className="fut-placar">
            {onSair && (
              <button type="button" className="fut-icone" onClick={onSair} aria-label="Sair do jogo">
                ✕
              </button>
            )}
            <div className="fut-placar-meio">
              <div className="fut-time fut-time-a">
                {NOMES_EQUIPE.A} <span>{ui.placar[0]}</span>
              </div>
              <div className="fut-tempo">{ui.ouro ? "Gol de ouro" : formatarTempo(ui.tempo)}</div>
              <div className="fut-time fut-time-b">
                <span>{ui.placar[1]}</span> {NOMES_EQUIPE.B}
              </div>
            </div>
            {!ehToque && humanos.length > 0 && (
              <button
                type="button"
                className="fut-icone"
                onClick={() => setPadsLigados((v) => !v)}
                aria-pressed={padsLigados}
                aria-label="Controles na tela"
                title="Controles na tela (para jogar com o mouse)"
              >
                🎮
              </button>
            )}
          </div>

          <div className="fut-campo-wrap">
            <canvas ref={canvasRef} className="fut-canvas" />

            {ui.fase === "inicio" && (
              <div className="fut-overlay">
                <h2>⚽ Futebol 2x2</h2>
                <p>
                  <b className="fut-time-a">{NOMES_EQUIPE.A}</b> (J1 + J2) contra{" "}
                  <b className="fut-time-b">{NOMES_EQUIPE.B}</b> (J3 + J4)
                </p>
                {humanos.length > 0 ? (
                  <ul className={humanos.length > 2 ? "fut-lista-2col" : undefined}>
                    {humanos.map((j) => (
                      <li key={j.id}>
                        <b>J{j.id}</b>:{" "}
                        {mostrarPads
                          ? "controles na tela"
                          : TECLAS[j.indiceHumano].rotulo}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Só bots em campo!</p>
                )}
                <p className="fut-bots-info">
                  {4 - humanos.length > 0
                    ? `${4 - humanos.length} vaga(s) preenchida(s) por bots`
                    : "Quatro jogadores humanos"}
                </p>
                <button type="button" className="fut-btn" onClick={iniciar}>
                  Jogar
                </button>
              </div>
            )}

            {ui.fase === "gol" && (
              <div className="fut-overlay fut-overlay-gol">
                <h1>GOOOL!</h1>
                <p>{NOMES_EQUIPE[ui.ultimoGol]}</p>
              </div>
            )}

            {ui.fase === "fim" && (
              <div className="fut-overlay">
                <h2>Fim de jogo!</h2>
                <p className="fut-resultado">
                  {ui.placar[0]} x {ui.placar[1]}
                </p>
                <p>
                  <b className={vencedor === "A" ? "fut-time-a" : "fut-time-b"}>{NOMES_EQUIPE[vencedor]}</b>{" "}
                  venceu!
                </p>
                <div className="fut-botoes">
                  <button type="button" className="fut-btn" onClick={reiniciar}>
                    Jogar de novo
                  </button>
                  {onFim && (
                    <button type="button" className="fut-btn fut-btn-sec" onClick={finalizar}>
                      Continuar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={`fut-lado fut-lado-dir fut-lado-${padsDir.length}`}>
          {mostrarPads && renderPads(padsDir)}
        </div>
      </div>
    </div>
  );
}
