/**
 * Os 4 jogadores correm pelo tabuleiro (fundo.png) juntando o que está espalhado:
 *   moeda = +1   |   pilha de moedas = +5   |   bomba = -3 (o placar não fica abaixo de 0)
 * Quando um item é pego, outro do mesmo tipo aparece em outro lugar. Passado o tempo, vence quem tiver mais moedas.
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
import fundo from './fundo.png';
import imgMoeda from '../../../itens/moeda.png';
import imgPilha from '../../../itens/moedas.png';
import imgBomba from '../../../itens/bomba.png';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const TEMPO = 40;      // duração da partida (s)
const CONTAGEM = 3;    // segundos de contagem antes de começar
const VEL = 440;       // velocidade dos jogadores (unidades do mundo por segundo)
const QTD = { moeda: 5, pilha: 1, bomba:  2}; // quantos itens de cada tipo ficam espalhados
const VALOR = { moeda: 1, pilha: 5, bomba: -3 };
const ATRASO = { moeda: 0.8, pilha: 5, bomba: 2.5 }; // segundos até aparecer outro item do mesmo tipo

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' },
  { nome: 'Jogador 2', cor: '#ff4d4d' },
  { nome: 'Jogador 3', cor: '#ffb020' },
  { nome: 'Jogador 4', cor: '#a66bff' },
];

/* ───────────── Tabuleiro ───────────── */
// O mundo usa as coordenadas (pixels) da imagem fundo.png: 2000 × 1414.
const LARGURA = 2000;
const ALTURA = 1414;
const LIM = { x0: 70, x1: 1930, y0: 130, y1: 1330 }; // por onde o centro dos jogadores pode andar
const RAIO_ITEM = { moeda: 34, pilha: 44, bomba: 38 };
const RAIO_JOGADOR = 46;
// Onde cada jogador começa (um canto para cada)
const INICIO = [[330, 330], [1670, 330], [330, 1100], [1670, 1100]];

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

// Sorteia um lugar livre para um item novo (longe de jogadores e de outros itens)
function novoItem(g, tipo) {
  let x = 0;
  let y = 0;
  for (let t = 0; t < 40; t++) {
    x = 110 + Math.random() * 1780;
    y = 170 + Math.random() * 1130;
    const folga = tipo === 'bomba' ? 300 : 200;
    if (g.jogadores.some((p) => Math.hypot(p.x - x, p.y - y) < folga)) continue;
    if (g.itens.some((o) => Math.hypot(o.x - x, o.y - y) < 130)) continue;
    break;
  }
  return { tipo, x, y, r: RAIO_ITEM[tipo], t0: g.relogio, fase: Math.random() * 6.28 };
}

function criarPartida(humanos) {
  const g = {
    humanos, relogio: 0, espera: CONTAGEM, contagem: CONTAGEM, restante: TEMPO,
    fim: false, tempo: 0, itens: [], pendentes: [], efeitos: [],
    jogadores: INICIO.map(([x, y], i) => ({
      i, bot: i >= humanos, x, y, vx: 0, vy: 0, dir: i % 2 === 0 ? 1 : -1,
      pontos: 0, flash: 0,
      fator: 0.9 + Math.random() * 0.08, // bots são um pouco mais lentos que os humanos
      ent: { esq: false, dir: false, cima: false, baixo: false, ax: 0, ay: 0 },
      ia: { t: 0, alvo: null, cego: 0, vagar: { x: 0, y: 0, t: 0 }, ref: { x, y, t: 0 } },
    })),
  };
  Object.keys(QTD).forEach((tipo) => {
    for (let k = 0; k < QTD[tipo]; k++) g.itens.push(novoItem(g, tipo));
  });
  return g;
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

/* ───────────── Bots ───────────── */
// Vai atrás da moeda/pilha mais vantajosa (valor ÷ distância), desiste do que um rival pega antes,
// evita itens colados em bombas e contorna as bombas pelo caminho. Às vezes se distrai (e leva bomba)
// e, se ficar preso, anda numa direção aleatória por um instante.
function pensar(g, p, dt) {
  const a = p.ia;
  a.t -= dt;
  a.cego = Math.max(0, a.cego - dt);
  a.ref.t += dt;
  if (a.ref.t >= 1) {
    if (Math.hypot(p.x - a.ref.x, p.y - a.ref.y) < 60) {
      const ang = Math.random() * Math.PI * 2;
      a.vagar = { x: Math.cos(ang), y: Math.sin(ang), t: 0.7 };
      a.alvo = null;
    }
    a.ref = { x: p.x, y: p.y, t: 0 };
  }
  if (a.vagar.t > 0) {
    a.vagar.t -= dt;
    p.ent.ax = a.vagar.x;
    p.ent.ay = a.vagar.y;
    return;
  }
  if (a.t <= 0 || !a.alvo || !g.itens.includes(a.alvo)) {
    a.t = 0.15 + Math.random() * 0.2;
    if (Math.random() < 0.06) a.cego = 0.5; // distração: por meio segundo não desvia das bombas
    let melhor = null;
    let m = -Infinity;
    for (const it of g.itens) {
      if (it.tipo === 'bomba') continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      let s = VALOR[it.tipo] / (d + 150);
      if (g.jogadores.some((o) => o !== p && Math.hypot(o.x - it.x, o.y - it.y) < d * 0.5)) s *= 0.4;
      if (g.itens.some((b) => b.tipo === 'bomba' && Math.hypot(b.x - it.x, b.y - it.y) < 140)) s *= 0.15;
      s *= 0.85 + Math.random() * 0.3;
      if (s > m) { m = s; melhor = it; }
    }
    a.alvo = melhor;
  }
  let dx = 0;
  let dy = 0;
  if (a.alvo) {
    const d = Math.hypot(a.alvo.x - p.x, a.alvo.y - p.y) || 1;
    dx = (a.alvo.x - p.x) / d;
    dy = (a.alvo.y - p.y) / d;
  }
  const AV = 190; // distância em que o bot começa a contornar uma bomba
  let rx = 0;
  let ry = 0;
  if (a.cego <= 0) {
    for (const b of g.itens) {
      if (b.tipo !== 'bomba') continue;
      const bx = p.x - b.x;
      const by = p.y - b.y;
      const d = Math.hypot(bx, by);
      if (d >= AV || d === 0) continue;
      const f = (AV - d) / AV;
      if (d < 130) { // muito perto: afasta
        const q = ((130 - d) / 130) * 2.2;
        rx += (bx / d) * q;
        ry += (by / d) * q;
      }
      if (-bx * dx - by * dy > 0) { // a bomba está no caminho: contorna pelo lado
        const s = dx * -by - dy * -bx >= 0 ? -1 : 1;
        rx += -dy * s * f * 2.4;
        ry += dx * s * f * 2.4;
      }
    }
  }
  const fx = dx + rx;
  const fy = dy + ry;
  const m = Math.hypot(fx, fy);
  p.ent.ax = m > 0.05 ? fx / Math.max(1, m) : 0;
  p.ent.ay = m > 0.05 ? fy / Math.max(1, m) : 0;
}

/* ───────────── Simulação ───────────── */
function mover(p, dt) {
  const e = p.ent;
  let mx = (e.dir ? 1 : 0) - (e.esq ? 1 : 0) + e.ax;
  let my = (e.baixo ? 1 : 0) - (e.cima ? 1 : 0) + e.ay;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  const v = VEL * (p.bot ? p.fator : 1);
  const k = Math.min(1, 14 * dt);
  p.vx += (mx * v - p.vx) * k;
  p.vy += (my * v - p.vy) * k;
  p.x = clamp(p.x + p.vx * dt, LIM.x0, LIM.x1);
  p.y = clamp(p.y + p.vy * dt, LIM.y0, LIM.y1);
  if (Math.abs(p.vx) > 30) p.dir = Math.sign(p.vx);
}

function coletar(g, p, k) {
  const it = g.itens[k];
  const valor = VALOR[it.tipo];
  if (valor > 0) {
    p.pontos += valor;
    p.flash = 0.15;
    g.efeitos.push({ tipo: 'brilho', x: it.x, y: it.y, t: 0, dur: 0.35, cor: '#ffe27a' });
    g.efeitos.push({ tipo: 'texto', x: it.x, y: it.y - 40, t: 0, dur: 0.9, texto: `+${valor}`, cor: '#ffd84d' });
  } else {
    const perda = Math.min(p.pontos, -valor);
    p.pontos -= perda;
    p.flash = 0.4;
    g.efeitos.push({ tipo: 'explosao', x: it.x, y: it.y, t: 0, dur: 0.55, cor: '#ff7a1a' });
    g.efeitos.push({ tipo: 'texto', x: it.x, y: it.y - 40, t: 0, dur: 1, texto: `-${perda}`, cor: '#ff5b4d' });
  }
  g.itens.splice(k, 1);
  // daqui a pouco aparece outro item do mesmo tipo, em outro lugar (as pilhas demoram mais)
  g.pendentes.push({ tipo: it.tipo, em: g.relogio + ATRASO[it.tipo] * (0.8 + Math.random() * 0.4) });
}

// Avança a partida por dt segundos. Devolve true se o placar/tempo/contagem mudou (para redesenhar o topo).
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
    if (p.bot) pensar(g, p, dt);
    mover(p, dt);
    p.flash = Math.max(0, p.flash - dt);
    for (let k = g.itens.length - 1; k >= 0; k--) {
      const it = g.itens[k];
      if (Math.hypot(p.x - it.x, p.y - it.y) < RAIO_JOGADOR + it.r) {
        coletar(g, p, k);
        mudou = true;
      }
    }
  }
  for (let k = g.pendentes.length - 1; k >= 0; k--) {
    if (g.pendentes[k].em <= g.relogio) g.itens.push(novoItem(g, g.pendentes.splice(k, 1)[0].tipo));
  }
  g.efeitos = g.efeitos.filter((e) => (e.t += dt) < e.dur);
  if (g.restante <= 0) {
    g.restante = 0;
    g.fim = true;
    g.tempo = TEMPO;
    mudou = true;
  }
  return mudou;
}

function resultado(g) {
  const ranking = g.jogadores
    .map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, moedas: p.pontos }))
    .sort((a, b) => b.moedas - a.moedas || a.indice - b.indice);
  ranking.forEach((r) => { r.posicao = 1 + ranking.filter((o) => o.moedas > r.moedas).length; });
  const vencedores = ranking.filter((r) => r.moedas === ranking[0].moedas);
  return {
    vencedor: vencedores.map((v) => v.nome).join(' e '),
    indice: vencedores[0].indice,
    bot: vencedores[0].bot,
    empate: vencedores.length > 1,
    vencedores: vencedores.map((v) => v.indice),
    tempo: g.tempo,
    ranking,
  };
}

const formatar = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/* @fim-logica */

/* ───────────── Imagens: remove o fundo ligado às bordas e recorta ───────────── */
// limite: acima desse valor (nos 3 canais) o pixel claro e sem cor conta como fundo.
// Serve para fundo transparente, branco ou o "quadriculado" que vem desenhado em alguns PNGs.
function prepararImagem(src, limite = 235) {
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

// Versão do personagem com contorno na cor do jogador (para aparecer sobre o fundo) + silhueta branca do "piscar"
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

// Carrega e prepara os personagens (urls = para o HTML, arte = para o canvas) e os 3 itens
function useImagens(sprites) {
  const [urls, setUrls] = useState([]);
  const [arte, setArte] = useState([]);
  const [itens, setItens] = useState({});
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [m, p, b] = await Promise.all([imgMoeda, imgPilha, imgBomba].map((s) => prepararImagem(s, 222).then((u) => carregar(u).catch(() => null))));
      if (vivo) setItens({ moeda: m, pilha: p, bomba: b });
      const u = await Promise.all(sprites.slice(0, 4).map((s) => prepararImagem(s)));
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
  return [urls, arte, itens];
}

/* ───────────── Desenho do tabuleiro (canvas) ───────────── */
const ALT_ITEM = { moeda: 78, pilha: 106, bomba: 96 }; // altura de cada item desenhado (unidades do mundo)
const SPRITE_H = 160;                                   // altura do personagem desenhado

function desenhar(ctx, k, g, arte, itens) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, 0);

  // itens
  for (const it of g.itens) {
    const img = itens[it.tipo];
    const h0 = ALT_ITEM[it.tipo];
    const idade = g.relogio - it.t0;
    const surge = idade < 0.3 ? 1 - Math.pow(1 - idade / 0.3, 3) * 1.0 : 1; // "pop" ao aparecer
    const sobe = Math.sin(g.relogio * 4 + it.fase) * 6;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + h0 * 0.42, h0 * 0.36 * surge, h0 * 0.1 * surge, 0, 0, Math.PI * 2);
    ctx.fill();
    if (it.tipo === 'bomba') { // aviso vermelho pulsando embaixo da bomba
      ctx.fillStyle = `rgba(255, 60, 40, ${0.22 + 0.14 * Math.sin(g.relogio * 6 + it.fase)})`;
      ctx.beginPath();
      ctx.ellipse(it.x, it.y + h0 * 0.4, h0 * 0.62, h0 * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!img) continue;
    const h = h0 * surge;
    let w = h * (img.width / img.height);
    if (it.tipo === 'moeda') w *= 0.55 + 0.45 * Math.abs(Math.cos(g.relogio * 2.4 + it.fase)); // moeda girando
    ctx.drawImage(img, it.x - w / 2, it.y - h / 2 - sobe, w, h);
  }

  // jogadores (quem está mais embaixo aparece na frente)
  const ordem = [...g.jogadores].sort((a, b) => a.y - b.y);
  for (const p of ordem) {
    const cor = PERSONAGENS[p.i].cor;
    const pe = p.y + 55; // os pés ficam abaixo do centro do corpo
    ctx.fillStyle = `${cor}99`;
    ctx.beginPath();
    ctx.ellipse(p.x, pe + 2, 44, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const a = arte[p.i];
    const andando = Math.hypot(p.vx, p.vy) > 60;
    const pula = andando ? Math.abs(Math.sin(g.relogio * 20)) * 8 : 0;
    ctx.save();
    ctx.translate(p.x, pe - pula);
    ctx.scale(p.dir, 1);
    if (a) {
      const w = SPRITE_H * a.aspecto;
      ctx.drawImage(a.img, -w / 2, -SPRITE_H, w, SPRITE_H);
      if (p.flash > 0) {
        ctx.globalAlpha = Math.min(0.85, p.flash * 4);
        ctx.drawImage(a.flash, -w / 2, -SPRITE_H, w, SPRITE_H);
      }
    } else {
      ctx.fillStyle = cor;
      ctx.beginPath();
      ctx.arc(0, -SPRITE_H / 2, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.font = '700 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0a0a1a';
    const nome = p.bot ? 'Bot' : `J${p.i + 1}`;
    const ty = Math.max(34, pe - SPRITE_H - 12);
    ctx.strokeText(nome, p.x, ty);
    ctx.fillStyle = cor;
    ctx.fillText(nome, p.x, ty);
  }

  // efeitos: brilho das moedas, explosão das bombas e textos "+1" / "-3"
  for (const e of g.efeitos) {
    const t = e.t / e.dur;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = 1 - t;
    if (e.tipo === 'texto') {
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#1a0f05';
      ctx.strokeText(e.texto, 0, -70 * t);
      ctx.fillStyle = e.cor;
      ctx.fillText(e.texto, 0, -70 * t);
    } else {
      const bomba = e.tipo === 'explosao';
      const n = bomba ? 14 : 8;
      const r0 = bomba ? 30 : 24;
      const r1 = bomba ? 30 + 170 * t : 24 + 80 * t;
      ctx.lineCap = 'round';
      ctx.strokeStyle = e.cor;
      ctx.lineWidth = (bomba ? 16 : 9) * (1 - t) + 3;
      for (let j = 0; j < n; j++) {
        const ang = (j / n) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.stroke();
      }
      if (bomba) {
        ctx.fillStyle = '#ffd84d';
        ctx.beginPath();
        ctx.arc(0, 0, 70 * (1 - t), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/* ───────────── Interface ───────────── */
function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`pm-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`pm-avatar pm-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
  );
}

// Direcional de toque (joystick): arraste o dedo; quanto mais longe do centro, mais rápido o jogador anda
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
      className={`pm-pad pm-pad--spawn-${numero}`}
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
      <span className="pm-pad__id">J{numero}</span>
      <i className="pm-pad__bola" style={{ transform: `translate(${bola[0] * 70}%, ${bola[1] * 70}%)` }} />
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
    <div className="pm-fim" role="dialog" aria-modal="true" aria-label="Fim da partida">
      <div className="pm-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="pm-titulo">{titulo}</h2>
        <p className="pm-sub">{v.moedas} {v.moedas === 1 ? 'moeda' : 'moedas'}</p>
        <ol className="pm-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.moedas} {x.moedas === 1 ? 'moeda' : 'moedas'}</small>
            </li>
          ))}
        </ol>
        <div className="pm-acoes">
          <button type="button" className="pm-btn pm-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="pm-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="pm-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function PegaMoeda({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado da partida (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const canvasRef = useRef(null);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, arte, itens] = useImagens(sprites);
  const imgsRef = useRef({ arte: [], itens: {} });
  imgsRef.current = { arte, itens };

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };

  // Ajusta a resolução do canvas ao tamanho do tabuleiro na tela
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

  // Laço principal: simula a partida e desenha o tabuleiro a cada quadro
  useEffect(() => {
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.033, (agora - ultimo) / 1000);
      ultimo = agora;
      if (fase === 'jogando' && avancar(g, dt)) redesenhar();
      const cv = canvasRef.current;
      if (cv) desenhar(cv.getContext('2d'), cv.width / LARGURA, g, imgsRef.current.arte, imgsRef.current.itens);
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
  return (
    <div className="pm">
      <div className="pm-jogo">
        <header className="pm-hud">
          <button type="button" className="pm-btn pm-btn--mini" onClick={voltar}>Menu</button>
          <span className={`pm-tempo${g.restante <= 10 && g.espera <= 0 ? ' urgente' : ''}`}>{formatar(Math.ceil(g.restante))}</span>
          <div className="pm-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className="pm-card" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="pm-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span key={p.pontos} className="pm-pontos">{p.pontos}</span>
                {!p.bot && <small className="pm-teclas">{n === 1 ? DICA_SOLO : DICAS[p.i]}</small>}
              </div>
            ))}
          </div>
        </header>

        <div className="pm-palco" style={{ backgroundImage: `url(${fundo})` }}>
          <canvas ref={canvasRef} className="pm-canvas" />
          {g.espera > 0 && <div key={g.contagem} className="pm-contagem">{g.contagem}</div>}
          {g.espera <= 0 && g.relogio < 1 && <div className="pm-contagem pm-contagem--ja">Já!</div>}
        </div>

        <div className="pm-pads" data-n={g.humanos}>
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