/**
 * BOLICHE — minigame em React (100% front-end)
 *
 * Os 10 pinos ficam como no boliche comum (4 linhas: 1, 2, 3 e 4 pinos). Cada jogador, na sua vez, joga a bola
 * duas vezes seguidas (a 2ª jogada pega só os pinos que sobraram) e depois os pinos são reorganizados.
 * A pontuação é a soma dos pinos derrubados na 1ª e na 2ª jogada: vence quem somar mais.
 *
 * Como jogar: a mira vai de um lado para o outro — aperte ESPAÇO (ou ENTER, ou clique/toque no botão) para fixá-la;
 * depois a força sobe e desce — aperte de novo para lançar (mire na faixa verde).
 * Os humanos escolhidos no menu da categoria jogam, um de cada vez, no mesmo aparelho; as vagas que sobrarem viram bots.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem), usadas no placar.
 *   onFinish – chamada quando o jogo acaba: { vencedor, indice, bot, empate, vencedores, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';
import imgPino from './pino.png';
import imgBola from './Bola.png'; // a bola (se você renomear o arquivo, troque aqui)

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const LINHAS_PINOS = 4;            // 4 linhas = 10 pinos (1+2+3+4). Com 5 viram 15 pinos.
const REARMAR_APOS_STRIKE = true;  // strike na 1ª jogada: os pinos voltam para a 2ª (senão a 2ª jogada é pulada)
const CONTAGEM = 3;                // segundos antes da 1ª jogada
const REVELA = 2.4;                // segundos mostrando o resultado de cada jogada
const LIMITE_ESPERA = 12;          // se um humano não fizer nada por esse tempo, a jogada é fixada sozinha

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* ───────────── Pista e física (medidas em centímetros) ───────────── */
const META = 52.5;        // meia largura da pista
const COMP = 1800;        // da linha de falta até o pino da frente
const R_BOLA = 10.9;
const R_PINO = 6.5;       // pino em pé
const R_PINO_CAIDO = 10;  // pino deitado
const M_BOLA = 7;
const M_PINO = 1.5;
const ESP_X = 30.5;       // distância entre pinos na mesma linha
const ESP_Y = 26.4;       // distância entre as linhas
const V_MIN = 480;        // velocidade da bola com força 0 (cm/s)
const V_MAX = 1250;       // velocidade da bola com força 1
const MIRA_A = 55;        // a mira vai de -55 a +55 cm (além da pista: dá para jogar na canaleta)
const MIRA_W = 1.3;       // velocidade da mira
const FORCA_FREQ = 0.75;  // velocidade da barra de força (idas e vindas por segundo)
const ZONA_FORCA = [0.7, 0.95]; // faixa "boa" da força (a verde)
const SUB = 1 / 360;      // passo da física

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2; // ~ -3..3, centrada em 0
const mira = (t) => MIRA_A * Math.sin(MIRA_W * t);
const forca = (t) => { const f = (t * FORCA_FREQ) % 1; return f < 0.5 ? f * 2 : 2 - f * 2; };

function montarPinos() {
  const pinos = [];
  for (let r = 0; r < LINHAS_PINOS; r++) {
    for (let k = 0; k <= r; k++) {
      pinos.push({ x: (k - r / 2) * ESP_X, y: COMP + r * ESP_Y, vx: 0, vy: 0, caido: false, fora: false, ang: 0, tCaido: 0 });
    }
  }
  return pinos;
}

/* ───────────── Partida ───────────── */
function criarPartida(humanos) {
  return {
    humanos, fase: 'contagem', espera: CONTAGEM, contagem: CONTAGEM, fim: false,
    vez: 0, lance: 0, t: 0, mira: 0, forca: 0, pinos: montarPinos(), bola: null,
    simT: 0, acc: 0, derrubados: 0, msg: '', strike: false, ia: null,
    jogadores: [0, 1, 2, 3].map((i) => ({
      i, bot: i >= humanos, lances: [null, null], total: 0,
      precisao: 5 + Math.random() * 8, // erro de mira do bot (cm): menor = melhor
    })),
  };
}

function iniciarLance(g) {
  const jog = g.jogadores[g.vez];
  g.fase = 'mirar';
  g.t = 0;
  g.mira = 0;
  g.forca = 0;
  g.msg = '';
  if (jog.bot) {
    let alvo;
    if (g.lance === 0 || g.pinos.length === 0) alvo = (Math.random() < 0.5 ? -1 : 1) * 8; // a "casa" entre o pino da frente e o do lado
    else alvo = g.pinos.reduce((a, p) => (p.y < a.y ? p : a), g.pinos[0]).x;               // 2ª jogada: mira no pino mais à frente
    g.ia = {
      alvo: clamp(alvo + gauss() * jog.precisao, -MIRA_A, MIRA_A),
      tMira: 0.9 + Math.random() * 0.8,
      forca: clamp(0.8 + gauss() * 0.07, 0.35, 1),
      tForca: 0.6 + Math.random() * 0.5,
    };
  }
}

function lancar(g) {
  const d = Math.hypot(g.mira, COMP);
  let ux = g.mira / d;
  let uy = COMP / d;
  if (g.forca > 0.93) { // força demais: a bola escapa um pouco para o lado
    ux += (Math.random() - 0.5) * 0.012;
    const n = Math.hypot(ux, uy);
    ux /= n; uy /= n;
  }
  const v = V_MIN + (V_MAX - V_MIN) * g.forca;
  g.bola = { x: 0, y: 0, vx: ux * v, vy: uy * v, calha: false, ativa: true };
  g.fase = 'rolando';
  g.simT = 0;
  g.acc = 0;
}

// Fixa a mira / lança. Só vale na vez de um humano. Devolve true se algo aconteceu.
function acao(g) {
  if (!g || g.fim || g.jogadores[g.vez].bot) return false;
  if (g.fase === 'mirar') { g.mira = mira(g.t); g.fase = 'forca'; g.t = 0; return true; }
  if (g.fase === 'forca') { g.forca = forca(g.t); lancar(g); return true; }
  return false;
}

// Choque entre dois círculos (bola/pinos). Devolve a velocidade do impacto (0 se não bateram).
function choque(A, B, ra, rb, ma, mb, e) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const d2 = dx * dx + dy * dy;
  const r = ra + rb;
  if (d2 >= r * r || d2 === 0) return 0;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const ia = 1 / ma;
  const ib = 1 / mb;
  const folga = r - d;
  A.x -= nx * folga * (ia / (ia + ib)); A.y -= ny * folga * (ia / (ia + ib));
  B.x += nx * folga * (ib / (ia + ib)); B.y += ny * folga * (ib / (ia + ib));
  const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
  if (rel >= 0) return 0;
  const j = (-(1 + e) * rel) / (ia + ib);
  A.vx -= j * ia * nx; A.vy -= j * ia * ny;
  B.vx += j * ib * nx; B.vy += j * ib * ny;
  return -rel;
}

function derrubar(g, p) {
  if (p.caido) return;
  p.caido = true;
  p.tCaido = g.simT;
  p.ang = Math.atan2(-p.vy * 0.5, p.vx) + (Math.random() - 0.5) * 0.6;
}

function passoFisica(g, dt) {
  const b = g.bola;
  if (b.ativa) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (!b.calha && Math.abs(b.x) > META + 3) { b.calha = true; b.vx = 0; b.x = Math.sign(b.x) * (META + 13); } // caiu na canaleta
    if (b.y > COMP + 150) b.ativa = false; // caiu no fosso
  }
  for (const p of g.pinos) {
    if (p.fora) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const k = Math.exp(-(p.caido ? 9 : 30) * dt);
    p.vx *= k; p.vy *= k;
    if (Math.abs(p.x) > META + 28 || p.y > COMP + 110) { p.fora = true; p.caido = true; }
  }
  if (b.ativa && !b.calha) {
    for (const p of g.pinos) {
      if (p.fora) continue;
      const v = choque(b, p, R_BOLA, p.caido ? R_PINO_CAIDO : R_PINO, M_BOLA, M_PINO, 0.6);
      if (v > 60) derrubar(g, p);
    }
  }
  for (let i = 0; i < g.pinos.length; i++) {
    const A = g.pinos[i];
    if (A.fora) continue;
    for (let j = i + 1; j < g.pinos.length; j++) {
      const B = g.pinos[j];
      if (B.fora) continue;
      const v = choque(A, B, A.caido ? R_PINO_CAIDO : R_PINO, B.caido ? R_PINO_CAIDO : R_PINO, M_PINO, M_PINO, 0.3);
      if (v > 110) { derrubar(g, A); derrubar(g, B); }
    }
  }
}

const jogadaTerminou = (g) => {
  const b = g.bola;
  if (g.simT > 9) return true;
  if (b.ativa && b.y < COMP + 150 && !(b.calha && b.y > COMP + 20)) return false;
  return g.pinos.every((p) => p.fora || Math.hypot(p.vx, p.vy) < 10);
};

// Fecha a jogada: conta os pinos derrubados e anota na pontuação do jogador da vez
function fecharLance(g) {
  const jog = g.jogadores[g.vez];
  const n = g.pinos.filter((p) => p.caido || p.fora).length;
  const restavam = g.pinos.length;
  jog.lances[g.lance] = n;
  jog.total = (jog.lances[0] || 0) + (jog.lances[1] || 0);
  g.derrubados = n;
  g.strike = g.lance === 0 && n === restavam;
  if (g.strike) g.msg = 'STRIKE!';
  else if (g.lance === 1 && n === restavam) g.msg = 'SPARE!';
  else if (n === 0) g.msg = g.bola.calha ? 'Na canaleta!' : 'Nenhum pino…';
  else g.msg = `${n} ${n === 1 ? 'pino' : 'pinos'}`;
  g.fase = 'resultado';
  g.t = 0;
}

// Depois do resultado: 2ª jogada do mesmo jogador, ou pinos reorganizados e vez do próximo
function proximaJogada(g) {
  const jog = g.jogadores[g.vez];
  if (g.lance === 0 && !(g.strike && !REARMAR_APOS_STRIKE)) {
    g.lance = 1;
    g.pinos = g.strike ? montarPinos() : g.pinos.filter((p) => !(p.caido || p.fora));
    iniciarLance(g);
    return;
  }
  if (g.lance === 0) jog.lances[1] = 0;
  g.lance = 0;
  g.pinos = montarPinos();
  g.vez += 1;
  if (g.vez >= g.jogadores.length) { g.fim = true; g.fase = 'fim'; return; }
  iniciarLance(g);
}

// Avança o jogo por dt segundos. A tela é redesenhada a cada quadro, então sempre devolve true.
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.fase === 'contagem') {
    g.espera -= dt;
    g.contagem = Math.max(0, Math.ceil(g.espera));
    if (g.espera <= 0) iniciarLance(g);
    return true;
  }
  const jog = g.jogadores[g.vez];
  g.t += dt;
  if (g.fase === 'mirar' || g.fase === 'forca') {
    const mira1 = g.fase === 'mirar';
    if (jog.bot) {
      const lim = mira1 ? g.ia.tMira : g.ia.tForca;
      const s = clamp(g.t / lim, 0, 1);
      const f = s * s * (3 - 2 * s);
      if (mira1) g.mira = mira(g.t) * (1 - f) + g.ia.alvo * f; else g.forca = forca(g.t) * (1 - f) + g.ia.forca * f;
      if (g.t >= lim + 0.25) {
        if (mira1) { g.fase = 'forca'; g.t = 0; } else lancar(g);
      }
    } else {
      if (mira1) g.mira = mira(g.t); else g.forca = forca(g.t);
      if (g.t > LIMITE_ESPERA) acao(g); // humano parado: fixa sozinho para o jogo não travar
    }
  } else if (g.fase === 'rolando') {
    g.acc += Math.min(dt, 0.05);
    while (g.acc >= SUB && !g.fim) {
      passoFisica(g, SUB);
      g.acc -= SUB;
      g.simT += SUB;
      if (jogadaTerminou(g)) { fecharLance(g); break; }
    }
  } else if (g.fase === 'resultado' && g.t >= REVELA) {
    proximaJogada(g);
  }
  return true;
}

function resultado(g) {
  const ranking = g.jogadores
    .map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, pontos: p.total, lances: p.lances }))
    .sort((a, b) => b.pontos - a.pontos || a.indice - b.indice);
  ranking.forEach((r) => { r.posicao = 1 + ranking.filter((o) => o.pontos > r.pontos).length; });
  const vencedores = ranking.filter((r) => r.pontos === ranking[0].pontos);
  return {
    vencedor: vencedores.map((v) => v.nome).join(' e '),
    indice: vencedores[0].indice,
    bot: vencedores[0].bot,
    empate: vencedores.length > 1,
    vencedores: vencedores.map((v) => v.indice),
    ranking,
  };
}
/* @fim-logica */

/* ───────────── Recorte das imagens ───────────── */
// As imagens do pino e da bola vêm com o "quadriculado de transparência" desenhado dentro do arquivo.
// Estas medidas (feitas em cima das suas imagens) dizem onde está o contorno de cada uma, e o jogo recorta por elas.
// Se você trocar as imagens, é preciso medir de novo.
const PINO = {
  eixo: 308.5, y0: 53, passo: 4, margem: 76,
  meia: [
    9.0, 19.9, 28.2, 32.0, 33.6, 35.2, 36.9, 38.7, 40.4, 41.6, 42.2, 42.4,
    42.3, 41.9, 40.9, 39.6, 38.4, 37.8, 37.4, 37.2, 36.9, 36.7, 36.4, 36.1,
    35.3, 34.3, 33.3, 32.6, 32.2, 31.9, 31.7, 31.6, 31.5, 31.3, 30.8, 29.9,
    28.8, 28.0, 27.6, 27.5, 27.5, 27.5, 27.5, 27.5, 27.5, 27.6, 28.0, 28.9,
    30.3, 32.1, 34.1, 35.9, 37.2, 37.9, 38.5, 39.8, 41.8, 44.2, 46.4, 47.9,
    48.7, 49.3, 50.3, 52.1, 54.4, 56.6, 58.0, 58.8, 59.3, 59.6, 60.0, 60.9,
    62.4, 64.1, 65.8, 67.4, 68.6, 69.3, 69.7, 69.9, 70.0, 70.0, 70.0, 70.0,
    70.0, 70.0, 70.0, 70.0, 70.0, 70.0, 70.0, 70.0, 70.0, 69.9, 69.8, 69.7,
    69.5, 69.4, 69.1, 68.4, 67.3, 66.0, 64.7, 63.5, 62.3, 61.0, 59.7, 58.4,
    57.1, 55.7, 54.1, 52.5, 50.8, 49.1, 47.3, 45.5, 43.7, 41.8, 39.9, 37.8,
    35.6, 33.3, 30.9, 28.5, 25.6, 21.6, 17.5, 0.0,
  ], // meia largura do pino (em px da imagem) a cada "passo" linhas, de cima para baixo
};
const BOLA = { cx: 424.0, cy: 263.0, r: 213.5 }; // círculo da bola (px da imagem)

const carregar = (src) => new Promise((ok, erro) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = erro;
  i.src = src;
});

function recortarPino(img) {
  const esc = 0.5;
  const altura = PINO.passo * (PINO.meia.length - 1);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(PINO.margem * 2 * esc);
  cv.height = Math.ceil(altura * esc);
  const ctx = cv.getContext('2d');
  ctx.scale(esc, esc);
  ctx.translate(-(PINO.eixo - PINO.margem), -PINO.y0);
  ctx.beginPath();
  PINO.meia.forEach((m, i) => { ctx[i === 0 ? 'moveTo' : 'lineTo'](PINO.eixo - m, PINO.y0 + i * PINO.passo); });
  for (let i = PINO.meia.length - 1; i >= 0; i--) ctx.lineTo(PINO.eixo + PINO.meia[i], PINO.y0 + i * PINO.passo);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, 0, 0);
  return cv;
}

function recortarBola(img) {
  const lado = 256;
  const esc = lado / (2 * BOLA.r);
  const cv = document.createElement('canvas');
  cv.width = lado;
  cv.height = lado;
  const ctx = cv.getContext('2d');
  ctx.beginPath();
  ctx.arc(lado / 2, lado / 2, lado / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, lado / 2 - BOLA.cx * esc, lado / 2 - BOLA.cy * esc, img.width * esc, img.height * esc);
  return cv;
}

/* ───────────── Sprites dos jogadores (placar): remove o fundo ligado às bordas e recorta ───────────── */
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

// urls = personagens (placar, em HTML); pino/bola = imagens já recortadas, prontas para o canvas
function useImagens(sprites) {
  const [urls, setUrls] = useState([]);
  const [itens, setItens] = useState({});
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [p, b] = await Promise.all([imgPino, imgBola].map((s) => carregar(s).catch(() => null)));
      if (vivo) setItens({ pino: p ? recortarPino(p) : null, bola: b ? recortarBola(b) : null });
      const u = await Promise.all(sprites.slice(0, 4).map(prepararSprite));
      if (vivo) setUrls(u);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, itens];
}

/* ───────────── Desenho da pista (canvas, visão de trás da linha de falta) ───────────── */
const TL = 900;    // tamanho do desenho (px lógicos): 900 × 1200
const TA = 1200;
const Y_PERTO = 1110; // onde fica a linha de falta na tela
const Y_LONGE = 300;  // onde ficam os pinos
const S_PERTO = 6.2;  // px por cm perto da linha de falta
const S_LONGE = 3.5;  // px por cm nos pinos (a pista "afina" com a distância)
const ALT_PINO = 38;  // altura de um pino (cm)

// Leva uma posição da pista (x, y em cm) para a tela. A área dos pinos é "esticada" para ficar bem visível.
const mY = (y) => (y <= COMP ? 0.8 * Math.pow(Math.max(0, y) / COMP, 0.9) : 0.8 + 0.2 * Math.min(1, (y - COMP) / 110));
function proj(x, y) {
  const m = mY(y);
  const s = S_PERTO + (S_LONGE - S_PERTO) * m;
  return { x: TL / 2 + x * s, y: Y_PERTO - (Y_PERTO - Y_LONGE) * m, s };
}

function poligono(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](p.x, p.y));
  ctx.closePath();
}

function desenharPista(ctx) {
  const fundo = ctx.createLinearGradient(0, 0, 0, TA);
  fundo.addColorStop(0, '#05050d');
  fundo.addColorStop(1, '#14142e');
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, TL, TA);
  const fim = COMP + 110;
  // canaletas
  [-1, 1].forEach((lado) => {
    const a = proj(lado * META, 0);
    const b = proj(lado * (META + 24), 0);
    const c = proj(lado * (META + 24), fim);
    const d = proj(lado * META, fim);
    poligono(ctx, [a, b, { x: b.x, y: TA }, { x: a.x, y: TA }]);
    ctx.fillStyle = '#1d1d33';
    ctx.fill();
    poligono(ctx, [a, b, c, d]);
    const g = ctx.createLinearGradient(a.x, 0, b.x, 0);
    g.addColorStop(lado < 0 ? 1 : 0, '#0b0b16');
    g.addColorStop(lado < 0 ? 0 : 1, '#2a2a46');
    ctx.fillStyle = g;
    ctx.fill();
  });
  // madeira
  const e0 = proj(-META, 0);
  const d0 = proj(META, 0);
  const e1 = proj(-META, fim);
  const d1 = proj(META, fim);
  poligono(ctx, [e0, d0, { x: d0.x, y: TA }, { x: e0.x, y: TA }]);
  ctx.fillStyle = '#d29a52';
  ctx.fill();
  poligono(ctx, [e0, d0, d1, e1]);
  const madeira = ctx.createLinearGradient(0, Y_PERTO, 0, Y_LONGE);
  madeira.addColorStop(0, '#e0a95e');
  madeira.addColorStop(0.7, '#c98d45');
  madeira.addColorStop(1, '#a8702f');
  ctx.fillStyle = madeira;
  ctx.fill();
  // tábuas
  ctx.strokeStyle = 'rgba(95, 55, 15, 0.35)';
  ctx.lineWidth = 1.5;
  for (let x = -45; x <= 45; x += 7.5) {
    const a = proj(x, 0);
    const b = proj(x, fim);
    ctx.beginPath();
    ctx.moveTo(a.x, TA);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // setas de mira e pontos
  ctx.fillStyle = 'rgba(70, 35, 8, 0.55)';
  for (let k = -3; k <= 3; k++) {
    const ponta = proj(k * 9, 520 + Math.abs(k) * 25);
    const e = proj(k * 9 - 3.2, 440 + Math.abs(k) * 25);
    const d = proj(k * 9 + 3.2, 440 + Math.abs(k) * 25);
    poligono(ctx, [ponta, d, e]);
    ctx.fill();
  }
  // área dos pinos (um pouco mais clara) e fosso
  poligono(ctx, [proj(-META, COMP - 25), proj(META, COMP - 25), d1, e1]);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fill();
  poligono(ctx, [proj(-META - 24, COMP + 70), proj(META + 24, COMP + 70), proj(META + 24, fim + 40), proj(-META - 24, fim + 40)]);
  const fosso = ctx.createLinearGradient(0, proj(0, COMP + 60).y, 0, proj(0, fim).y);
  fosso.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fosso.addColorStop(1, 'rgba(0, 0, 0, 0.92)');
  ctx.fillStyle = fosso;
  ctx.fill();
  // linha de falta
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(e0.x, e0.y);
  ctx.lineTo(d0.x, d0.y);
  ctx.stroke();
}

function desenharPino(ctx, p, g, imgs) {
  const pr = proj(p.x, p.y);
  const h = ALT_PINO * pr.s;
  const spr = imgs.pino;
  const w = spr ? h * (spr.width / spr.height) : h * 0.3;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(pr.x, pr.y, (p.caido ? 11 : 7.5) * pr.s, 2.6 * pr.s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!p.caido) {
    if (spr) ctx.drawImage(spr, pr.x - w / 2, pr.y - h + 2 * pr.s, w, h);
    else { ctx.fillStyle = '#fff'; ctx.fillRect(pr.x - w / 2, pr.y - h, w, h); }
    return;
  }
  const t = clamp((g.simT - p.tCaido) / 0.28, 0, 1);
  const rot = (p.ang + Math.PI / 2) * (1 - Math.pow(1 - t, 2));
  ctx.save();
  ctx.translate(pr.x, pr.y - (1 - t) * h * 0.45 - 3.5 * pr.s * t);
  ctx.rotate(rot);
  if (spr) ctx.drawImage(spr, -w / 2, -h / 2, w, h);
  else { ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2, -h / 2, w, h); }
  ctx.restore();
}

function desenhar(ctx, k, g, imgs, cor) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  desenharPista(ctx);

  // guia da mira
  if (g.fase === 'mirar' || g.fase === 'forca') {
    const a = proj(0, 0);
    const alvo = proj(g.mira, COMP - 40);
    ctx.save();
    ctx.setLineDash([16, 14]);
    ctx.strokeStyle = cor;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 30);
    ctx.lineTo(alvo.x, alvo.y);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = cor;
    ctx.strokeStyle = '#0a0a1a';
    ctx.lineWidth = 4;
    poligono(ctx, [{ x: alvo.x, y: alvo.y - 6 }, { x: alvo.x - 20, y: alvo.y - 40 }, { x: alvo.x + 20, y: alvo.y - 40 }]);
    ctx.stroke();
    ctx.fill();
  }

  // pinos (os do fundo primeiro) e bola
  const pinos = [...g.pinos].filter((p) => !p.fora).sort((a, b) => b.y - a.y);
  const bola = g.bola && g.bola.ativa && g.fase === 'rolando' ? g.bola : null;
  const bolaParada = g.fase === 'mirar' || g.fase === 'forca' ? { x: 0, y: 0 } : null;
  const b = bola || bolaParada;
  let bolaDesenhada = false;
  const desenharBola = () => {
    if (!b || bolaDesenhada) return;
    bolaDesenhada = true;
    const pr = proj(b.x, Math.max(0, b.y));
    const r = R_BOLA * pr.s;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(pr.x, pr.y, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    if (imgs.bola) ctx.drawImage(imgs.bola, pr.x - r, pr.y - r * 1.55, r * 2, r * 2);
    else { ctx.fillStyle = '#c80000'; ctx.beginPath(); ctx.arc(pr.x, pr.y - r * 0.55, r, 0, Math.PI * 2); ctx.fill(); }
  };
  for (const p of pinos) {
    if (b && b.y > p.y && !bolaDesenhada) desenharBola(); // a bola passa na frente dos pinos que ficaram para trás dela
    desenharPino(ctx, p, g, imgs);
  }
  desenharBola();
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`bo-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`bo-avatar bo-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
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
    <div className="bo-fim" role="dialog" aria-modal="true" aria-label="Fim do jogo">
      <div className="bo-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="bo-titulo">{titulo}</h2>
        <p className="bo-sub">{v.pontos} {v.pontos === 1 ? 'pino' : 'pinos'} derrubados</p>
        <ol className="bo-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.lances[0] ?? 0} + {x.lances[1] ?? 0} = <b>{x.pontos}</b></small>
            </li>
          ))}
        </ol>
        <div className="bo-acoes">
          <button type="button" className="bo-btn bo-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="bo-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="bo-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function Boliche({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado do jogo (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const canvasRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, itens] = useImagens(sprites);
  const itensRef = useRef({});
  itensRef.current = itens;

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };
  const agir = () => { if (acao(jogo.current)) redesenhar(); };

  // Ajusta a resolução do canvas ao tamanho da pista na tela
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const ajustar = () => {
      const largura = cv.getBoundingClientRect().width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.max(1, Math.round(largura * dpr));
      cv.height = Math.max(1, Math.round((cv.width * TA) / TL));
    };
    ajustar();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(ajustar);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [fase]);

  // Laço principal: simula e desenha a cada quadro
  useEffect(() => {
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.05, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fase === 'jogando' && avancar(g, dt)) redesenhar();
      const cv = canvasRef.current;
      if (cv) desenhar(cv.getContext('2d'), cv.width / TL, g, itensRef.current, PERSONAGENS[Math.min(g.vez, 3)].cor);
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

  // Teclado (PC): ESPAÇO ou ENTER fixam a mira e lançam (vale para quem estiver na vez)
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    const tecla = (e) => {
      if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      e.preventDefault();
      if (!e.repeat) agir();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const g = jogo.current;
  const jog = g.jogadores[Math.min(g.vez, 3)];
  const cor = PERSONAGENS[jog.i].cor;
  const humanoNaVez = !jog.bot && (g.fase === 'mirar' || g.fase === 'forca');
  let aviso = '';
  if (g.fase === 'contagem') aviso = 'Prepare-se!';
  else if (g.fase === 'mirar') aviso = jog.bot ? `${jog.i + 1}º jogador (bot) está mirando…` : 'Mire: aperte ESPAÇO para fixar a direção';
  else if (g.fase === 'forca') aviso = jog.bot ? `${jog.i + 1}º jogador (bot) está escolhendo a força…` : 'Força: aperte ESPAÇO na faixa verde!';
  else if (g.fase === 'rolando') aviso = 'Rolando…';
  else if (g.fase === 'resultado') aviso = g.msg;
  const rotuloBotao = g.fase === 'mirar' ? 'Fixar mira' : g.fase === 'forca' ? 'Lançar!' : jog.bot ? 'Vez do bot…' : 'Aguarde…';
  return (
    <div className="bo">
      <div className="bo-jogo">
        <header className="bo-hud">
          <button type="button" className="bo-btn bo-btn--mini" onClick={voltar}>Menu</button>
          <span className="bo-vez" style={{ color: cor }}>
            {g.fase === 'contagem' ? 'Boliche' : `Vez de ${PERSONAGENS[jog.i].nome}${jog.bot ? ' (bot)' : ''} · ${g.lance + 1}ª jogada`}
          </span>
          <div className="bo-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className={`bo-card${p.i === g.vez && g.fase !== 'contagem' ? ' atual' : ''}`} style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="bo-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span key={p.total} className="bo-pontos">{p.total}</span>
                <small className="bo-lances">{p.lances[0] === null ? '–' : p.lances[0]} + {p.lances[1] === null ? '–' : p.lances[1]}</small>
              </div>
            ))}
          </div>
        </header>

        <div className="bo-palco" onPointerDown={humanoNaVez ? agir : undefined} style={{ cursor: humanoNaVez ? 'pointer' : 'default' }}>
          <canvas ref={canvasRef} className="bo-canvas" />
          {g.fase === 'contagem' && <div key={g.contagem} className="bo-grande">{g.contagem}</div>}
          {g.fase === 'resultado' && <div key={`${g.vez}-${g.lance}`} className={`bo-grande bo-grande--msg${g.strike || g.msg === 'SPARE!' ? ' destaque' : ''}`}>{g.msg}</div>}
        </div>

        <div className="bo-controles">
          <div className="bo-forca" aria-hidden="true">
            <span className="bo-forca__zona" style={{ left: `${ZONA_FORCA[0] * 100}%`, width: `${(ZONA_FORCA[1] - ZONA_FORCA[0]) * 100}%` }} />
            <i className="bo-forca__marca" style={{ left: `${(g.fase === 'forca' ? g.forca : 0) * 100}%`, opacity: g.fase === 'forca' ? 1 : 0.25 }} />
          </div>
          <p className="bo-aviso" aria-live="polite">{aviso}</p>
          <button
            type="button"
            tabIndex={-1}
            className="bo-acao"
            style={{ '--cor': cor }}
            disabled={!humanoNaVez}
            onPointerDown={(e) => { e.preventDefault(); agir(); }}
          >
            {rotuloBotao}
          </button>
        </div>
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={voltar} onExit={onExit} />
      )}
    </div>
  );
}