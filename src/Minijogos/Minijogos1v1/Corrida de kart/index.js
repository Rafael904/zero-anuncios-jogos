/**
 * CORRIDA DE KART — minigame em React (100% front-end)
 *
 * Os 4 karts largam juntos na pista (pista.png) e vence quem completar 3 voltas primeiro.
 *   • Na grama o kart fica muito mais lento.
 *   • Barreiras invisíveis seguram o kart perto da pista: não dá para cortar caminho pela grama.
 * Os humanos escolhidos no menu da categoria jogam; as vagas que sobrarem viram bots.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens dos personagens (Jogador1.png a Jogador4.png), usadas no placar.
 *   onFinish – chamada quando a corrida acaba: { vencedor, indice, bot, tempo, voltas, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';
import imgPista from './pista.png';
import carroAzul from './carroAzul.png';
import carroVermelho from './carroVermelho.png';
import carroLaranja from './carroLaranja.png';
import carroRoxo from './carroRoxo.png';

// Kart de cada jogador: azul = Jogador 1, vermelho = 2, laranja = 3, roxo = 4
const KARTS = [carroAzul, carroVermelho, carroLaranja, carroRoxo];

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const VOLTAS = 3;      // voltas para vencer
const CONTAGEM = 3;    // segundos de contagem antes da largada
const VEL_MAX = 500;   // velocidade máxima na pista (unidades do mundo por segundo)
const VEL_RE = 150;    // velocidade máxima de ré
const ACEL = 520;      // aceleração
const FREIO = 950;     // força do freio
const GIRO = 2.6;      // quanto o kart vira (rad/s)
const GRAMA = 0.4;     // na grama o kart só chega a 40% da velocidade máxima
const MARGEM = 45;     // grama que ainda dá para pisar além da pista; depois disso é a barreira invisível
const FINAL = 1.5;     // segundos de corrida depois que o primeiro cruza a linha de chegada

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* Teclas: cada jogador usa 4 teclas (esquerda, direita, acelerar, frear/ré). e.code = tecla física */
const TECLAS = [
  { KeyA: 'esq', KeyD: 'dir', KeyW: 'acel', KeyS: 'freio' },
  { ArrowLeft: 'esq', ArrowRight: 'dir', ArrowUp: 'acel', ArrowDown: 'freio' },
  { KeyJ: 'esq', KeyL: 'dir', KeyI: 'acel', KeyK: 'freio' },
  { KeyF: 'esq', KeyH: 'dir', KeyT: 'acel', KeyG: 'freio', Numpad4: 'esq', Numpad6: 'dir', Numpad8: 'acel', Numpad5: 'freio' },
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

/* ───────────── Pista ───────────── */
// O mundo usa as coordenadas (pixels) da imagem pista.png: 2000 × 1414.
const LARGURA = 2000;
const ALTURA = 1414;

// Linha central da pista, medida em cima da pista.png, na direção da corrida (o ponto 0 é a linha de largada).
// Cada ponto: [x, y, largura até a borda esquerda, largura até a borda direita] (esquerda = esquerda de quem anda).
const PISTA = [
  [1199, 1250, 110, 122], [1229, 1252, 113, 120], [1258, 1255, 116, 118], [1288, 1258, 118, 115], [1318, 1261, 122, 112],
  [1348, 1264, 124, 109], [1378, 1267, 127, 106], [1407, 1270, 129, 104], [1437, 1272, 131, 101], [1467, 1273, 132, 100],
  [1497, 1274, 135, 100], [1527, 1273, 137, 101], [1557, 1272, 138, 104], [1587, 1268, 138, 108], [1616, 1263, 136, 113],
  [1645, 1256, 131, 119], [1674, 1247, 126, 125], [1702, 1236, 120, 130], [1728, 1223, 115, 133], [1754, 1207, 114, 134],
  [1777, 1188, 116, 134], [1799, 1167, 118, 131], [1816, 1143, 122, 127], [1830, 1116, 126, 124], [1839, 1088, 127, 120],
  [1844, 1058, 128, 118], [1846, 1029, 128, 117], [1846, 999, 128, 117], [1845, 969, 127, 117], [1843, 939, 126, 119],
  [1840, 909, 124, 120], [1838, 879, 121, 123], [1835, 849, 119, 126], [1833, 819, 116, 128], [1832, 789, 114, 129],
  [1831, 759, 113, 130], [1830, 730, 112, 131], [1831, 700, 112, 131], [1831, 670, 112, 130], [1832, 640, 114, 129],
  [1834, 610, 116, 128], [1837, 580, 118, 126], [1840, 550, 122, 123], [1844, 520, 125, 120], [1847, 491, 128, 118],
  [1850, 461, 129, 116], [1852, 431, 130, 115], [1852, 401, 130, 116], [1850, 371, 128, 118], [1845, 342, 125, 122],
  [1837, 313, 122, 125], [1826, 285, 120, 127], [1813, 258, 119, 128], [1796, 233, 120, 128], [1776, 211, 122, 126],
  [1754, 191, 125, 124], [1727, 177, 126, 123], [1698, 170, 126, 122], [1668, 170, 125, 122], [1639, 177, 124, 122],
  [1611, 188, 124, 122], [1585, 202, 124, 122], [1561, 220, 127, 119], [1539, 241, 129, 116], [1520, 263, 132, 114],
  [1503, 288, 133, 112], [1487, 314, 134, 110], [1474, 340, 133, 110], [1462, 368, 132, 112], [1451, 396, 130, 115],
  [1441, 424, 127, 118], [1431, 452, 124, 121], [1421, 481, 120, 124], [1412, 509, 118, 127], [1401, 537, 114, 129],
  [1390, 565, 113, 130], [1378, 592, 113, 130], [1364, 618, 114, 129], [1347, 643, 118, 127], [1327, 666, 122, 124],
  [1305, 686, 126, 120], [1281, 703, 130, 117], [1254, 717, 131, 116], [1227, 729, 130, 117], [1198, 738, 126, 120],
  [1169, 746, 122, 124], [1140, 751, 118, 128], [1110, 754, 114, 131], [1080, 757, 111, 133], [1050, 758, 110, 133],
  [1020, 758, 110, 133], [990, 756, 111, 132], [960, 754, 113, 130], [931, 752, 116, 127], [901, 749, 117, 125],
  [871, 747, 118, 124], [841, 747, 118, 126], [811, 750, 117, 129], [782, 756, 113, 134], [753, 763, 109, 139],
  [723, 769, 104, 144], [694, 773, 100, 148], [664, 774, 98, 151], [634, 768, 100, 154], [608, 754, 104, 156],
  [586, 734, 110, 157], [568, 710, 118, 154], [555, 683, 124, 145], [546, 655, 129, 135], [541, 625, 133, 125],
  [539, 595, 134, 118], [541, 566, 132, 116], [548, 536, 130, 116], [561, 509, 128, 118], [581, 487, 126, 120],
  [606, 470, 125, 120], [633, 459, 125, 120], [662, 452, 123, 121], [692, 447, 122, 123], [722, 445, 119, 124],
  [752, 443, 117, 126], [782, 442, 115, 127], [812, 442, 114, 129], [842, 441, 112, 132], [871, 439, 110, 134],
  [901, 437, 107, 138], [931, 433, 104, 142], [961, 428, 106, 145], [990, 420, 168, 146], [1018, 410, 173, 150],
  [1044, 396, 178, 146], [1067, 377, 183, 142], [1083, 352, 183, 139], [1089, 322, 123, 136], [1087, 293, 120, 130],
  [1079, 264, 118, 132], [1067, 237, 118, 132], [1050, 212, 118, 130], [1030, 189, 120, 128], [1007, 171, 122, 126],
  [979, 159, 125, 121], [950, 153, 127, 119], [920, 150, 128, 117], [890, 149, 128, 117], [860, 149, 129, 116],
  [830, 150, 128, 117], [800, 151, 127, 117], [771, 153, 125, 118], [741, 154, 124, 119], [711, 156, 122, 121],
  [681, 158, 121, 122], [651, 159, 120, 124], [621, 160, 119, 125], [591, 161, 118, 125], [561, 161, 118, 125],
  [531, 160, 120, 124], [501, 158, 122, 122], [471, 155, 125, 119], [442, 151, 129, 116], [412, 146, 134, 112],
  [383, 142, 140, 108], [353, 139, 146, 103], [323, 139, 150, 99], [293, 143, 152, 95], [265, 153, 154, 95],
  [241, 171, 153, 96], [221, 193, 151, 101], [204, 218, 147, 106], [191, 245, 141, 112], [180, 273, 135, 117],
  [172, 301, 130, 121], [165, 331, 125, 123], [161, 360, 122, 124], [158, 390, 120, 126], [157, 420, 119, 125],
  [157, 450, 118, 126], [158, 480, 117, 127], [160, 510, 116, 129], [162, 540, 114, 131], [166, 569, 111, 134],
  [169, 599, 108, 137], [172, 629, 112, 141], [176, 659, 121, 144], [179, 688, 133, 147], [182, 718, 148, 150],
  [185, 748, 166, 152], [186, 778, 178, 153], [187, 808, 186, 154], [187, 838, 192, 154], [186, 868, 197, 153],
  [184, 898, 203, 151], [181, 927, 211, 149], [176, 957, 220, 145], [170, 986, 229, 141], [164, 1016, 237, 135],
  [158, 1045, 244, 128], [153, 1075, 248, 120], [152, 1105, 254, 114], [156, 1134, 274, 109], [169, 1161, 305, 110],
  [191, 1180, 339, 114], [218, 1194, 366, 120], [246, 1204, 374, 128], [275, 1212, 353, 133], [304, 1220, 310, 137],
  [333, 1227, 246, 137], [363, 1233, 189, 136], [392, 1239, 148, 132], [421, 1244, 122, 129], [451, 1249, 109, 124],
  [481, 1253, 112, 120], [510, 1256, 116, 116], [540, 1259, 118, 113], [570, 1261, 120, 111], [600, 1262, 121, 109],
  [630, 1263, 122, 108], [660, 1263, 122, 108], [690, 1263, 122, 108], [720, 1262, 121, 109], [750, 1261, 120, 110],
  [780, 1260, 119, 112], [810, 1258, 118, 113], [840, 1257, 116, 115], [869, 1255, 114, 116], [899, 1253, 113, 118],
  [929, 1252, 111, 120], [959, 1250, 110, 122], [989, 1249, 109, 123], [1019, 1248, 108, 124], [1049, 1247, 107, 125],
  [1079, 1247, 106, 126], [1109, 1247, 106, 126], [1139, 1247, 107, 125], [1169, 1248, 108, 124],
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const N = PISTA.length;
const CX = PISTA.map((p) => p[0]);
const CY = PISTA.map((p) => p[1]);
const HL = PISTA.map((p) => p[2]);
const HR = PISTA.map((p) => p[3]);
const SEG = CX.map((x, i) => Math.hypot(CX[(i + 1) % N] - x, CY[(i + 1) % N] - CY[i]));
const CS = SEG.map((_, i) => SEG.slice(0, i).reduce((a, b) => a + b, 0)); // distância acumulada até cada ponto
const L = SEG.reduce((a, b) => a + b, 0);                                 // comprimento de uma volta
const ANG = CX.map((x, i) => Math.atan2(CY[(i + 1) % N] - CY[i], CX[(i + 1) % N] - x));

// Velocidade segura em cada curva (os bots usam para saber onde frear)
const raioCurva = (i) => {
  const a = (i - 2 + N) % N;
  const c = (i + 2) % N;
  const ab = Math.hypot(CX[i] - CX[a], CY[i] - CY[a]);
  const bc = Math.hypot(CX[c] - CX[i], CY[c] - CY[i]);
  const ca = Math.hypot(CX[a] - CX[c], CY[a] - CY[c]);
  const area2 = Math.abs((CX[i] - CX[a]) * (CY[c] - CY[a]) - (CY[i] - CY[a]) * (CX[c] - CX[a]));
  return area2 < 1e-6 ? 5000 : Math.min(5000, (ab * bc * ca) / (2 * area2));
};
const VSEG = CX.map((_, i) => {
  const r = raioCurva(i);
  return Math.min(VEL_MAX, (GIRO * r) / (1 + (0.35 * GIRO * r) / VEL_MAX));
});
const VALVO = VSEG.map((_, i) => { // já considera a distância de frenagem até a curva
  let m = VSEG[i];
  let d = 0;
  for (let j = 1; j <= 25; j++) {
    d += SEG[(i + j - 1) % N];
    m = Math.min(m, Math.sqrt(VSEG[(i + j) % N] ** 2 + 2 * 650 * d));
  }
  return m;
});

// Ponto da pista a "s" unidades da linha de largada, deslocado "lat" para a esquerda
function pontoNaPista(s, lat) {
  const ss = ((s % L) + L) % L;
  let j = 0;
  while (j < N - 1 && CS[j + 1] <= ss) j++;
  const j2 = (j + 1) % N;
  const t = (ss - CS[j]) / SEG[j];
  const ang = ANG[j];
  return {
    x: CX[j] + (CX[j2] - CX[j]) * t + Math.sin(ang) * lat,
    y: CY[j] + (CY[j2] - CY[j]) * t - Math.cos(ang) * lat,
    ang,
    j,
  };
}

// Onde (x, y) está em relação à pista. Só olha os trechos perto de "dica" (o último trecho conhecido):
// assim um trecho que passa colado, do outro lado de uma faixa de grama, nunca é confundido com o seu.
function projetar(x, y, dica) {
  let m = null;
  for (let k = -10; k <= 10; k++) {
    const j = (dica + k + N) % N;
    const j2 = (j + 1) % N;
    const dx = CX[j2] - CX[j];
    const dy = CY[j2] - CY[j];
    const t = clamp(((x - CX[j]) * dx + (y - CY[j]) * dy) / (dx * dx + dy * dy), 0, 1);
    const px = CX[j] + dx * t;
    const py = CY[j] + dy * t;
    const d2 = (x - px) ** 2 + (y - py) ** 2;
    if (!m || d2 < m.d2) m = { j, j2, t, d2, px, py, dx, dy };
  }
  const len = Math.hypot(m.dx, m.dy);
  const nx = m.dy / len; // normal para a esquerda
  const ny = -m.dx / len;
  const lat = (x - m.px) * nx + (y - m.py) * ny;
  const hl = HL[m.j] + (HL[m.j2] - HL[m.j]) * m.t;
  const hr = HR[m.j] + (HR[m.j2] - HR[m.j]) * m.t;
  return {
    j: m.j, s: CS[m.j] + m.t * SEG[m.j], lat, nx, ny, px: m.px, py: m.py, hl, hr,
    fora: lat >= 0 ? lat - hl : -lat - hr, // quanto passou da borda da pista (negativo = dentro)
  };
}

/* ───────────── Partida ───────────── */
function criarPartida(humanos) {
  const grade = [[-110, 62], [-110, -62], [-270, 62], [-270, -62]]; // [distância atrás da linha, lado]
  return {
    humanos, relogio: 0, espera: CONTAGEM, contagem: CONTAGEM,
    fim: false, primeiro: null, fimEm: 0, tempo: 0, efeitos: [],
    karts: grade.map(([s, lat], i) => {
      const pt = pontoNaPista(s, lat);
      const pr = projetar(pt.x, pt.y, pt.j);
      return {
        i, bot: i >= humanos, x: pt.x, y: pt.y, ang: pt.ang, v: 0, giro: 0,
        s: pr.s, idx: pr.j, prog: s, volta: 1, pos: i + 1, naGrama: false, tempoFim: null,
        fator: 0.82 + Math.random() * 0.05, // bots são mais lentos e menos agressivos que os humanos
        ent: { esq: false, dir: false, acel: false, freio: false, ax: 0 },
        ia: { t: 0, faixa: 0, parado: 0, reversa: 0, lado: 1 },
      };
    }),
  };
}

// Teclado/toque: acao = 'esq' | 'dir' | 'acel' | 'freio'
function comando(g, i, acao, ativo) {
  const p = g && g.karts[i];
  if (p && !p.bot) p.ent[acao] = ativo;
}

/* ───────────── Bots ───────────── */
// Segue a linha central (com uma "faixa" própria), olha um pouco à frente, freia antes das curvas
// e, se ficar preso, dá ré por um instante.
function pensar(g, p, dt) {
  const a = p.ia;
  const e = p.ent;
  e.esq = false; e.dir = false; e.acel = false; e.freio = false; e.ax = 0;
  if (p.tempoFim !== null) return;
  a.parado = Math.abs(p.v) < 30 ? a.parado + dt : 0;
  if (a.parado > 1.1 && a.reversa <= 0) { a.reversa = 0.9; a.lado = Math.random() < 0.5 ? -1 : 1; }
  if (a.reversa > 0) {
    a.reversa -= dt;
    e.freio = true;
    e.ax = a.lado;
    return;
  }
  a.t -= dt;
  if (a.t <= 0) { a.t = 2 + Math.random() * 3; a.faixa = Math.random() * 1.2 - 0.6; }
  const jt = (p.idx + Math.max(2, Math.round((150 + Math.abs(p.v) * 0.3) / 30))) % N;
  const off = p.naGrama ? 0 : clamp(a.faixa * 0.7 * (a.faixa > 0 ? HL[jt] : HR[jt]), -70, 70);
  const tx = CX[jt] + Math.sin(ANG[jt]) * off;
  const ty = CY[jt] - Math.cos(ANG[jt]) * off;
  const diff = Math.atan2(Math.sin(Math.atan2(ty - p.y, tx - p.x) - p.ang), Math.cos(Math.atan2(ty - p.y, tx - p.x) - p.ang));
  e.ax = clamp(diff * 2.4, -1, 1);
  const vt = VALVO[(p.idx + 1) % N] * p.fator;
  if (p.v < vt - 10) e.acel = true;
  else if (p.v > vt + 50) e.freio = true;
  // hesitação leve: os bots às vezes desaceleram um pouco sem perder o controle
  if (Math.random() < 0.006) e.freio = true;
}

/* ───────────── Simulação ───────────── */
function mover(g, p, dt) {
  const e = p.ent;
  const livre = p.tempoFim === null; // quem já terminou só vai parando
  const acel = livre && e.acel;
  const freio = livre && e.freio;
  const vmax = VEL_MAX * (p.naGrama ? GRAMA : 1);
  if (acel && p.v < vmax) p.v = Math.min(vmax, p.v + ACEL * (p.naGrama ? 0.7 : 1) * dt);
  if (freio) {
    p.v -= (p.v > 0 ? FREIO : ACEL * 0.6) * dt;
    if (p.v < -VEL_RE) p.v = -VEL_RE;
  }
  if (!acel && !freio) p.v -= p.v * 0.7 * dt;                              // sem pedal, o kart vai perdendo velocidade
  if (p.v > vmax) p.v -= (p.v - vmax) * Math.min(1, 4 * dt);               // entrou na grama: perde velocidade rápido

  const quer = livre ? clamp((e.dir ? 1 : 0) - (e.esq ? 1 : 0) + e.ax, -1, 1) : 0;
  p.giro += (quer - p.giro) * Math.min(1, 12 * dt);
  const rapidez = Math.min(1, Math.abs(p.v) / 150) * (1 - 0.35 * Math.min(1, Math.abs(p.v) / VEL_MAX)); // parado não vira; rápido vira menos
  p.ang += GIRO * p.giro * rapidez * (p.v >= 0 ? 1 : -1) * dt;

  const passo = p.v * dt;
  let nx = p.x + Math.cos(p.ang) * passo;
  let ny = p.y + Math.sin(p.ang) * passo;
  let pr = projetar(nx, ny, p.idx);
  if (pr.fora > MARGEM) { // BARREIRA INVISÍVEL: encosta nela e desliza, perdendo velocidade
    const lat = (pr.lat >= 0 ? 1 : -1) * (pr.lat >= 0 ? pr.hl : pr.hr) + (pr.lat >= 0 ? 1 : -1) * MARGEM;
    nx = pr.px + pr.nx * lat;
    ny = pr.py + pr.ny * lat;
    pr = projetar(nx, ny, p.idx);
    p.v *= 1 - Math.min(1, 1.5 * dt);
  }
  let ds = pr.s - p.s;
  if (ds > L / 2) ds -= L;
  else if (ds < -L / 2) ds += L;
  if (Math.abs(ds) > 160) { p.v *= 0.5; return; } // salto para outro trecho da pista (não deveria acontecer): barreira de segurança
  p.x = nx; p.y = ny; p.s = pr.s; p.idx = pr.j;
  p.prog += ds; // progresso total (andar de ré desconta, então não dá para "colar" voltas)
  p.naGrama = pr.fora > 6;
  if (p.naGrama && Math.abs(p.v) > 90 && Math.random() < 0.6) {
    g.efeitos.push({ tipo: 'poeira', x: p.x - Math.cos(p.ang) * 46, y: p.y - Math.sin(p.ang) * 46, t: 0, dur: 0.5, r: 12 + Math.random() * 10 });
  }
}

// Avança a corrida por dt segundos. Devolve true se o placar (volta, posição, tempo) mudou.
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
  for (const p of g.karts) {
    if (p.bot) pensar(g, p, dt);
    mover(g, p, dt);
    if (p.tempoFim === null && p.prog >= VOLTAS * L) {
      p.tempoFim = g.relogio;
      if (g.primeiro === null) { g.primeiro = p.i; g.fimEm = g.relogio + FINAL; }
      mudou = true;
    }
    const volta = Math.min(VOLTAS, Math.floor(Math.max(0, p.prog) / L) + 1);
    if (volta !== p.volta) { p.volta = volta; mudou = true; }
  }
  // karts não se atravessam
  for (let a = 0; a < g.karts.length; a++) {
    for (let b = a + 1; b < g.karts.length; b++) {
      const ka = g.karts[a];
      const kb = g.karts[b];
      const dx = kb.x - ka.x;
      const dy = kb.y - ka.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 76) {
        const o = (76 - d) / 2;
        ka.x -= (dx / d) * o; ka.y -= (dy / d) * o;
        kb.x += (dx / d) * o; kb.y += (dy / d) * o;
        ka.v *= 0.99; kb.v *= 0.99;
      }
    }
  }
  const ordem = [...g.karts].sort((x, y) => {
    if (x.tempoFim !== null || y.tempoFim !== null) {
      if (x.tempoFim === null) return 1;
      if (y.tempoFim === null) return -1;
      return x.tempoFim - y.tempoFim;
    }
    return y.prog - x.prog;
  });
  ordem.forEach((p, k) => { if (p.pos !== k + 1) { p.pos = k + 1; mudou = true; } });
  g.efeitos = g.efeitos.filter((e) => (e.t += dt) < e.dur);
  if (g.primeiro !== null && (g.relogio >= g.fimEm || g.karts.every((p) => p.tempoFim !== null))) {
    g.fim = true; g.tempo = g.relogio; mudou = true;
  } else if (g.relogio > 300) { // segurança: ninguém terminou em 5 minutos
    g.fim = true; g.tempo = g.relogio; mudou = true;
  }
  return mudou;
}

function resultado(g) {
  const ordem = [...g.karts].sort((x, y) => {
    if (x.tempoFim !== null || y.tempoFim !== null) {
      if (x.tempoFim === null) return 1;
      if (y.tempoFim === null) return -1;
      return x.tempoFim - y.tempoFim;
    }
    return y.prog - x.prog;
  });
  const ranking = ordem.map((p, k) => ({
    indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, posicao: k + 1,
    terminou: p.tempoFim !== null, tempo: p.tempoFim, voltas: Math.max(0, p.prog) / L,
  }));
  return { vencedor: ranking[0].nome, indice: ranking[0].indice, bot: ranking[0].bot, tempo: ranking[0].tempo || g.tempo, voltas: VOLTAS, ranking };
}

const formatar = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
const formatarTempo = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
/* @fim-logica */

/* ───────────── Imagens: remove o fundo ligado às bordas e recorta ───────────── */
// Serve para fundo transparente, branco ou "quadriculado" desenhado. maxLado = tamanho máximo da imagem pronta.
function prepararImagem(src, maxLado = 128) {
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

// urls = personagens (para o placar, em HTML); karts = imagens dos 4 karts (para o canvas)
function useImagens(sprites) {
  const [urls, setUrls] = useState([]);
  const [karts, setKarts] = useState([]);
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const k = await Promise.all(KARTS.map((s) => prepararImagem(s, 256).then((u) => carregar(u).catch(() => null))));
      if (vivo) setKarts(k);
      const u = await Promise.all(sprites.slice(0, 4).map((s) => prepararImagem(s)));
      if (vivo) setUrls(u);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, karts];
}

/* ───────────── Desenho (canvas por cima da pista.png) ───────────── */
const KART_C = 124; // comprimento do kart desenhado (unidades do mundo)

function desenhar(ctx, k, g, karts) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);

  // poeira da grama
  for (const e of g.efeitos) {
    const t = e.t / e.dur;
    ctx.fillStyle = `rgba(190, 215, 140, ${0.45 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * (1 + t * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of g.karts) {
    const cor = PERSONAGENS[p.i].cor;
    ctx.save(); // sombra
    ctx.translate(p.x + 7, p.y + 10);
    ctx.rotate(p.ang);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 0, KART_C * 0.48, KART_C * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + Math.PI); // a imagem do kart está com a frente para a esquerda
    const img = karts[p.i];
    if (img) {
      const h = KART_C * (img.height / img.width);
      ctx.drawImage(img, -KART_C / 2, -h / 2, KART_C, h);
    } else {
      ctx.fillStyle = cor;
      ctx.fillRect(-KART_C / 2, -34, KART_C, 68);
    }
    ctx.restore();

    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0a0a1a';
    const nome = p.bot ? 'Bot' : `J${p.i + 1}`;
    ctx.strokeText(nome, p.x, p.y - 56);
    ctx.fillStyle = cor;
    ctx.fillText(nome, p.x, p.y - 56);
  }
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`ck-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`ck-avatar ck-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
  );
}

// Botão de toque: segura para continuar (virar, acelerar, frear)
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
      className={`ck-btn ck-btn--${acao}${on ? ' on' : ''}`}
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
    <div className="ck-fim" role="dialog" aria-modal="true" aria-label="Fim da corrida">
      <div className="ck-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="ck-titulo">{titulo}</h2>
        <p className="ck-sub">{VOLTAS} voltas em {formatarTempo(v.tempo)}</p>
        <ol className="ck-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.terminou ? formatarTempo(x.tempo) : `volta ${Math.min(VOLTAS, Math.floor(x.voltas) + 1)}/${VOLTAS}`}</small>
            </li>
          ))}
        </ol>
        <div className="ck-acoes">
          <button type="button" className="ck-btn-menu ck-btn-menu--jogar" onClick={onDeNovo}>Correr de novo</button>
          <button type="button" className="ck-btn-menu" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="ck-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function CorridaKart({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado da corrida (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const canvasRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, karts] = useImagens(sprites);
  const kartsRef = useRef([]);
  kartsRef.current = karts;

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };

  // Ajusta a resolução do canvas ao tamanho da pista na tela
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

  // Laço principal: simula a corrida e desenha a cada quadro
  useEffect(() => {
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.033, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fase === 'jogando' && avancar(g, dt)) redesenhar();
      const cv = canvasRef.current;
      if (cv) desenhar(cv.getContext('2d'), cv.width / LARGURA, g, kartsRef.current);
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
    const limpar = () => jogo.current.karts.forEach((p) => { p.ent.esq = false; p.ent.dir = false; p.ent.acel = false; p.ent.freio = false; });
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
  const comandoDe = (i, acao) => (ativo) => comando(jogo.current, i, acao, ativo);
  return (
    <div className="ck">
      <div className="ck-jogo">
        <header className="ck-hud">
          <button type="button" className="ck-btn-menu ck-btn-menu--mini" onClick={voltar}>Menu</button>
          <span className="ck-tempo">{formatar(g.relogio)}</span>
          <div className="ck-placar">
            {g.karts.map((p) => (
              <div key={p.i} className="ck-card" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="ck-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span className="ck-pos">{p.pos}º</span>
                <small className="ck-volta">{p.tempoFim !== null ? 'Fim!' : `Volta ${p.volta}/${VOLTAS}`}</small>
                {!p.bot && <small className="ck-teclas">{n === 1 ? DICA_SOLO : DICAS[p.i]}</small>}
              </div>
            ))}
          </div>
        </header>

        <div className="ck-palco" style={{ backgroundImage: `url(${imgPista})` }}>
          <canvas ref={canvasRef} className="ck-canvas" />
          {g.espera > 0 && <div key={g.contagem} className="ck-contagem">{g.contagem}</div>}
          {g.espera <= 0 && g.relogio < 1 && <div className="ck-contagem ck-contagem--ja">Já!</div>}
          {g.primeiro !== null && !g.fim && <div className="ck-contagem ck-contagem--ja">Bandeirada!</div>}
        </div>
        <p className="ck-dica">Cima acelera · baixo freia e dá ré · esquerda/direita viram · fora da pista é grama (bem mais lento!)</p>

        <div className="ck-pads" data-n={g.humanos}>
          {g.karts.filter((p) => !p.bot).map((p) => (
            <div key={p.i} className={`ck-ctl ck-ctl--spawn-${p.i + 1}`} style={{ '--cor': PERSONAGENS[p.i].cor }}>
              <span className="ck-ctl__id">J{p.i + 1}</span>
              <div className="ck-ctl__mov">
                <Botao acao="esq" rotulo="Virar à esquerda" onAcao={comandoDe(p.i, 'esq')} />
                <Botao acao="dir" rotulo="Virar à direita" onAcao={comandoDe(p.i, 'dir')} />
              </div>
              <div className="ck-ctl__acao">
                <Botao acao="freio" rotulo="Frear e dar ré" onAcao={comandoDe(p.i, 'freio')} />
                <Botao acao="acel" rotulo="Acelerar" onAcao={comandoDe(p.i, 'acel')} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={voltar} onExit={onExit} />
      )}
    </div>
  );
}
