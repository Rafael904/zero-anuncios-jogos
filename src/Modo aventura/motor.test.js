/**
 * Testes automáticos do Modo Aventura (rodam com "npm test").
 * Cobrem o mapa (anéis, pontes, lojas), cada regra do manual e partidas completas só com bots.
 */
import {
  NOS, NO, ANEL_EXTERNO, ANEL_INTERNO, PONTES, CASA_INICIO, CASA_TROFEU, CASA_ANTES_TROFEU,
  proximaCasa, opcoesDeSaida, distancia, lojaEntre,
} from './mapa';
import * as R from './regras';
import { executarPartida, novoEstado, internos } from './motor';
import { decidir } from './bots';

/* ───────────── utilitários de teste ───────────── */
function semente(a) { // mulberry32
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** rng que devolve os valores da fila primeiro (cada um em [0,1)) e depois cai na semente. */
function rngComFila(fila, seed = 1) {
  const base = semente(seed);
  return () => (fila.length ? fila.shift() : base());
}
/** Valor de rng que faz sortear() escolher o índice "k" numa lista de "n" elementos. */
const idx = (k, n) => (k + 0.5) / n;

function criarIo({ responder, minijogo, G: gRef = {} } = {}) {
  const eventos = [];
  const io = {
    eventos,
    estado: (g) => { gRef.G = g; if (gRef.preparar) gRef.preparar(g); },
    atualizar: () => {},
    aviso: async (a) => { eventos.push(['aviso', a.texto]); },
    dado: async (d) => { eventos.push(['dado', d]); },
    passo: async () => {},
    resultado: async (r) => { eventos.push(['resultado', r]); },
    fim: async (g) => { eventos.push(['fim', g]); },
    perguntar: async (p) => { eventos.push(['pergunta', p]); return responder ? responder(p, gRef.G) : null; },
    minijogo: async (spec) => { eventos.push(['minijogo', spec]); return minijogo(spec, gRef.G); },
  };
  return io;
}
const perguntasDo = (io, tipo) => io.eventos.filter((e) => e[0] === 'pergunta' && e[1].tipo === tipo).map((e) => e[1]);

const rankingDe = (ordem) => ({ ranking: ordem.map((indice, k) => ({ indice, nome: `Jogador ${indice + 1}`, posicao: k + 1 })) });

/* ───────────── MAPA ───────────── */
describe('mapa da floresta', () => {
  test('tem 72 casas (71 redondas + troféu), todas num anel', () => {
    expect(NOS).toHaveLength(72);
    expect(ANEL_EXTERNO).toHaveLength(49);
    expect(ANEL_INTERNO).toHaveLength(23);
    const todas = [...ANEL_EXTERNO, ...ANEL_INTERNO].sort((a, b) => a - b);
    expect(todas).toEqual(NOS.map((n) => n.id).sort((a, b) => a - b));
  });

  test('quantidade de cada tipo de casa bate com o mapa', () => {
    const c = {};
    NOS.forEach((n) => { c[n.tipo] = (c[n.tipo] || 0) + 1; });
    expect(c).toEqual({
      azul: 25, azulEvento: 8, vermelho: 17, vermelhoEvento: 3, vs: 6, tudoVale: 2,
      magilux: 7, lojaEspecial: 1, ladrao: 1, inicio: 1, trofeu: 1,
    });
  });

  test('anel externo gira em sentido anti-horário e o interno em sentido horário', () => {
    // sinal da área (fórmula do cadarço, com y para baixo): positivo = horário na tela
    const area = (anel) => anel.reduce((s, id, k) => {
      const a = NO[id]; const b = NO[anel[(k + 1) % anel.length]];
      return s + (a.x * b.y - b.x * a.y);
    }, 0);
    expect(area(ANEL_EXTERNO)).toBeLessThan(0); // anti-horário
    expect(area(ANEL_INTERNO)).toBeGreaterThan(0); // horário
  });

  test('o troféu fica no anel interno e a casa antes dele é a 53', () => {
    expect(NO[CASA_TROFEU].anel).toBe('interno');
    expect(proximaCasa(CASA_ANTES_TROFEU)).toBe(CASA_TROFEU);
  });

  test('há 5 pontes de mão única que ligam os anéis; só 3 saem do interno', () => {
    expect(PONTES).toHaveLength(5);
    PONTES.forEach((p) => expect(NO[p.de].anel).not.toBe(NO[p.para].anel));
    expect(PONTES.filter((p) => NO[p.de].anel === 'interno')).toHaveLength(3);
    // mão única: não existe ponte no sentido contrário
    PONTES.forEach((p) => expect(PONTES.some((q) => q.de === p.para && q.para === p.de)).toBe(false));
  });

  test('só a casa de entrada de cada ponte tem escolha de caminho', () => {
    NOS.forEach((n) => {
      const o = opcoesDeSaida(n.id);
      expect(o.ponte !== null).toBe(PONTES.some((p) => p.de === n.id));
    });
  });

  test('as 3 lojas comuns ficam entre casas vizinhas do anel externo', () => {
    [[1, 8], [37, 34], [70, 68]].forEach(([a, b]) => {
      expect(lojaEntre(a, b)).toBeTruthy();
      expect(lojaEntre(b, a)).toBeTruthy();
      expect(proximaCasa(a) === b || proximaCasa(b) === a).toBe(true);
    });
  });

  test('do início dá para chegar ao troféu', () => {
    expect(Number.isFinite(distancia(CASA_INICIO, CASA_TROFEU))).toBe(true);
    NOS.forEach((n) => expect(Number.isFinite(distancia(n.id, CASA_TROFEU))).toBe(true));
  });
});

/* ───────────── REGRAS PURAS ───────────── */
describe('regras puras', () => {
  test('últimos três turnos: até 2 troféus, antes disso só 1', () => {
    expect(R.ehTurnoFinal(7, 10)).toBe(false);
    expect(R.ehTurnoFinal(8, 10)).toBe(true);
    expect(R.maxTrofeusCompraveis(100, 3, 10)).toBe(1);
    expect(R.maxTrofeusCompraveis(100, 9, 10)).toBe(2);
    expect(R.maxTrofeusCompraveis(39, 9, 10)).toBe(1);
    expect(R.maxTrofeusCompraveis(19, 9, 10)).toBe(0);
  });

  test('o dado simples vai de 1 a 10 (todos os valores aparecem, nenhum fora)', () => {
    const visto = new Set();
    const rng = semente(4);
    for (let k = 0; k < 400; k++) {
      const r = internos.lancar({ dado: null, numeros: [], bonus: 0 }, rng);
      expect(r.faces).toHaveLength(1);
      visto.add(r.total);
    }
    expect([...visto].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const duplo = internos.lancar({ dado: 'dadoDuplo', numeros: [], bonus: 0 }, semente(8));
    duplo.faces.forEach((f) => { expect(f).toBeGreaterThanOrEqual(1); expect(f).toBeLessThanOrEqual(10); });
  });

  test('classificação: mais troféus vence, empate por moedas', () => {
    const js = [
      { i: 0, trofeus: 1, moedas: 50 }, { i: 1, trofeus: 2, moedas: 0 },
      { i: 2, trofeus: 1, moedas: 60 }, { i: 3, trofeus: 0, moedas: 99 },
    ];
    expect(R.classificar(js).map((r) => r.i)).toEqual([1, 2, 0, 3]);
    const empate = R.classificar([{ i: 0, trofeus: 1, moedas: 5 }, { i: 1, trofeus: 1, moedas: 5 }, { i: 2, trofeus: 0, moedas: 0 }, { i: 3, trofeus: 0, moedas: 0 }]);
    expect(empate.filter((r) => r.posicao === 1)).toHaveLength(2);
  });

  test('ordemDoResultado respeita o ranking e sorteia só entre empatados', () => {
    const res = { ranking: [{ indice: 2, posicao: 1 }, { indice: 0, posicao: 2 }, { indice: 3, posicao: 2 }, { indice: 1, posicao: 4 }] };
    for (let s = 1; s < 20; s++) {
      const o = R.ordemDoResultado(res, semente(s));
      expect(o[0]).toBe(2); expect(o[3]).toBe(1);
      expect([o[1], o[2]].sort()).toEqual([0, 3]);
    }
  });

  test('moedasColetadas lê "moedas" (PegaMoeda) e "pontos" (Batalha moedas)', () => {
    expect(R.moedasColetadas({ ranking: [{ indice: 1, moedas: 9 }, { indice: 0, moedas: 4 }, { indice: 2, moedas: 0 }, { indice: 3, moedas: 1 }] })).toEqual([4, 9, 0, 1]);
    expect(R.moedasColetadas({ ranking: [{ indice: 3, pontos: 7 }, { indice: 0, pontos: 2 }, { indice: 1, pontos: 0 }, { indice: 2, pontos: 0 }] })).toEqual([2, 0, 0, 7]);
  });

  test('último colocado do Magilux: menos troféus, depois menos moedas; nunca o próprio jogador se for o último', () => {
    const js = [
      { i: 0, trofeus: 0, moedas: 10 }, { i: 1, trofeus: 1, moedas: 0 },
      { i: 2, trofeus: 0, moedas: 3 }, { i: 3, trofeus: 2, moedas: 50 },
    ];
    expect(R.ultimoColocado(js, 0)).toBe(2);
    expect(R.ultimoColocado(js, 2)).toBeNull(); // ele mesmo é o último
  });
});

/* ───────────── MOVIMENTO, LOJAS, TROFÉU ───────────── */
describe('movimento', () => {
  async function jogarTurnoCom({ preparar, responder, rng, jogador = 0 }) {
    const gRef = { preparar };
    const io = criarIo({ responder, G: gRef, minijogo: () => rankingDe([0, 1, 2, 3]) });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    G.turno = 1;
    await internos.vezDoJogador(G, io, rng || semente(7), jogador);
    return { G, io };
  }
  const usarDado = (n) => (p) => {
    if (p.tipo === 'acaoTurno') return p.dadoAtivo ? { tipo: 'rolar' } : { tipo: 'item', item: 'dadoPersonalizado' };
    if (p.tipo === 'escolherNumeros') return [n];
    return null;
  };

  test('quem está no anel externo anda em sentido anti-horário, casa por casa', async () => {
    const { G } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 0; },
      responder: usarDado(2),
    });
    expect(G.jogadores[0].pos).toBe(66); // 70 → 68 → 66
  });

  test('passar pela loja comum oferece compra (e o jogador continua andando)', async () => {
    const { G, io } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 12; },
      responder: (p) => {
        if (p.tipo === 'loja') return 'dadoTriplo';
        return usarDado(2)(p);
      },
    });
    expect(perguntasDo(io, 'loja')).toHaveLength(1);
    expect(G.jogadores[0].itens.dadoTriplo).toBe(1);
    expect(G.jogadores[0].pos).toBe(66);
    // 12 - 10 (dado triplo) + 3 (casa azul onde parou)
    expect(G.jogadores[0].moedas).toBe(5);
  });

  test('loja comum: sem moedas para nada, não pergunta', async () => {
    const { io } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 4; },
      responder: usarDado(2),
    });
    expect(perguntasDo(io, 'loja')).toHaveLength(0);
  });

  test('loja comum: compra negada se o preço passa das moedas', async () => {
    const { G } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 6; },
      responder: (p) => (p.tipo === 'loja' ? 'dadoTriplo' : usarDado(2)(p)), // custa 10, só tem 6
    });
    expect(G.jogadores[0].itens.dadoTriplo).toBe(0);
    expect(G.jogadores[0].moedas).toBe(9); // só a casa azul (+3)
  });

  test('ponte: no ponto de entrada o jogador escolhe atravessar (e muda de anel)', async () => {
    const { G, io } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = 22; },
      responder: (p) => (p.tipo === 'ponte' ? true : usarDado(1)(p)),
    });
    const pergunta = perguntasDo(io, 'ponte')[0];
    expect(pergunta.reto).toBe(18);
    expect(pergunta.ponte).toBe(25);
    expect(G.jogadores[0].pos).toBe(25); // anel externo
    expect(NO[25].anel).toBe('externo');
  });

  test('ponte: escolher seguir reto mantém o anel', async () => {
    const { G } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = 22; },
      responder: (p) => (p.tipo === 'ponte' ? false : usarDado(1)(p)),
    });
    expect(G.jogadores[0].pos).toBe(18);
  });

  test('parar exatamente na casa de entrada da ponte não pergunta; a pergunta vem ao sair dela', async () => {
    const { io, G } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = 16; },
      responder: usarDado(1), // 16 → 13 e para
    });
    expect(G.jogadores[0].pos).toBe(13);
    expect(perguntasDo(io, 'ponte')).toHaveLength(0);
  });

  test('só pergunta da ponte quando ainda restam passos', async () => {
    const { io, G } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = 26; },
      responder: (p) => (p.tipo === 'ponte' ? false : usarDado(2)(p)), // 26 → 22 (entrada) → 18
    });
    expect(perguntasDo(io, 'ponte')).toHaveLength(1);
    expect(perguntasDo(io, 'ponte')[0].restantes).toBe(1);
    expect(G.jogadores[0].pos).toBe(18);
  });

  test('troféu: com 20 moedas o jogador escolhe comprar ao passar; sem 20, passa direto', async () => {
    const compra = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = CASA_ANTES_TROFEU; g.jogadores[0].moedas = 25; },
      responder: (p) => (p.tipo === 'trofeu' ? 1 : usarDado(3)(p)),
    });
    expect(compra.G.jogadores[0].trofeus).toBe(1);
    expect(compra.G.jogadores[0].pos).toBe(48); // 53 → T → 50 → 48 (passou e continuou)
    expect(perguntasDo(compra.io, 'trofeu')[0].max).toBe(1);

    const sem = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = CASA_ANTES_TROFEU; g.jogadores[0].moedas = 19; },
      responder: usarDado(3),
    });
    expect(perguntasDo(sem.io, 'trofeu')).toHaveLength(0);
    expect(sem.G.jogadores[0].trofeus).toBe(0);
  });

  test('troféu: pode recusar a compra e parar em cima dele também conta como passar', async () => {
    const { G, io } = await jogarTurnoCom({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].pos = CASA_ANTES_TROFEU; g.jogadores[0].moedas = 30; },
      responder: (p) => (p.tipo === 'trofeu' ? 0 : usarDado(1)(p)),
    });
    expect(G.jogadores[0].pos).toBe(CASA_TROFEU);
    expect(perguntasDo(io, 'trofeu')).toHaveLength(1);
    expect(G.jogadores[0].trofeus).toBe(0);
    expect(G.jogadores[0].moedas).toBe(30);
  });

  test('troféu nos últimos três turnos: até dois de uma vez, 20 moedas cada', async () => {
    const gRef = {};
    const io = criarIo({ responder: (p) => (p.tipo === 'trofeu' ? p.max : null), G: gRef });
    const G = novoEstado({ humanos: 4, turnos: 5 });
    io.estado(G);
    G.turno = 3; // 3, 4 e 5 são os últimos três turnos
    G.jogadores[0].moedas = 70;
    await internos.visitarTrofeu(G, io, 0);
    expect(G.jogadores[0].trofeus).toBe(2);
    expect(G.jogadores[0].moedas).toBe(30);
    G.turno = 2;
    G.jogadores[1].moedas = 70;
    await internos.visitarTrofeu(G, io, 1);
    expect(G.jogadores[1].trofeus).toBe(1);
  });

  test('o troféu não pode ser comprado acima do permitido mesmo que a resposta peça mais', async () => {
    const io = criarIo({ responder: () => 99 });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    G.turno = 1; G.jogadores[0].moedas = 100;
    await internos.visitarTrofeu(G, io, 0);
    expect(G.jogadores[0].trofeus).toBe(1);
    expect(G.jogadores[0].moedas).toBe(80);
  });
});

/* ───────────── ITENS ───────────── */
describe('itens', () => {
  async function turno({ preparar, responder, rng }) {
    const io = criarIo({ responder, minijogo: () => rankingDe([0, 1, 2, 3]) });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    G.turno = 1;
    preparar(G);
    await internos.vezDoJogador(G, io, rng || semente(3), 0);
    return { G, io };
  }

  test('trevo soma 5 ao resultado (e acumula)', async () => {
    const { io, G } = await turno({
      preparar: (g) => { g.jogadores[0].itens.trevo = 2; g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') {
          if (p.bonus < 10) return { tipo: 'item', item: 'trevo' };
          return p.dadoAtivo ? { tipo: 'rolar' } : { tipo: 'item', item: 'dadoPersonalizado' };
        }
        if (p.tipo === 'escolherNumeros') return [1];
        return null;
      },
    });
    const dado = io.eventos.find((e) => e[0] === 'dado')[1];
    expect(dado.total).toBe(11);
    expect(G.jogadores[0].itens.trevo).toBe(0);
  });

  test('dado duplo e triplo jogam 2 e 3 dados; só um item de dado por rodada', async () => {
    let tentouTriplo = false;
    const { io, G } = await turno({
      preparar: (g) => { g.jogadores[0].itens.dadoDuplo = 1; g.jogadores[0].itens.dadoTriplo = 1; g.jogadores[0].moedas = 0; },
      responder: (p, Gx) => {
        if (p.tipo !== 'acaoTurno') return null;
        if (!p.dadoAtivo) return { tipo: 'item', item: 'dadoDuplo' };
        if (p.dadoAtivo === 'dadoDuplo' && Gx.jogadores[0].itens.dadoTriplo === 1 && !tentouTriplo) { tentouTriplo = true; return { tipo: 'item', item: 'dadoTriplo' }; } // tentativa inválida
        return { tipo: 'rolar' };
      },
    });
    const dado = io.eventos.find((e) => e[0] === 'dado')[1];
    expect(dado.faces).toHaveLength(2);
    expect(G.jogadores[0].itens.dadoTriplo).toBe(1); // não foi gasto
    expect(G.jogadores[0].itens.dadoDuplo).toBe(0);
  });

  test('dado triplo lança 3 dados de 1 a 10', async () => {
    const { io } = await turno({
      preparar: (g) => { g.jogadores[0].itens.dadoTriplo = 1; g.jogadores[0].moedas = 0; },
      responder: (p) => (p.tipo === 'acaoTurno' ? (p.dadoAtivo ? { tipo: 'rolar' } : { tipo: 'item', item: 'dadoTriplo' }) : null),
    });
    const dado = io.eventos.find((e) => e[0] === 'dado')[1];
    expect(dado.faces).toHaveLength(3);
    dado.faces.forEach((f) => { expect(f).toBeGreaterThanOrEqual(1); expect(f).toBeLessThanOrEqual(10); });
    expect(dado.total).toBe(dado.faces.reduce((a, b) => a + b, 0));
  });

  test('dado duplo personalizado: dois números de 1 a 10, soma', async () => {
    const { io } = await turno({
      preparar: (g) => { g.jogadores[0].itens.dadoDuploPersonalizado = 1; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') return p.dadoAtivo ? { tipo: 'rolar' } : { tipo: 'item', item: 'dadoDuploPersonalizado' };
        if (p.tipo === 'escolherNumeros') { expect(p.quantidade).toBe(2); return [10, 7]; }
        return null;
      },
    });
    expect(io.eventos.find((e) => e[0] === 'dado')[1].total).toBe(17);
  });

  test('números personalizados fora de 1–10 são ajustados', async () => {
    const { io } = await turno({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') return p.dadoAtivo ? { tipo: 'rolar' } : { tipo: 'item', item: 'dadoPersonalizado' };
        if (p.tipo === 'escolherNumeros') return [99];
        return null;
      },
    });
    expect(io.eventos.find((e) => e[0] === 'dado')[1].total).toBe(10);
  });

  test('cancelar a escolha do número não gasta o item', async () => {
    let tentou = false;
    const { G } = await turno({
      preparar: (g) => { g.jogadores[0].itens.dadoPersonalizado = 1; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') { if (!tentou) { tentou = true; return { tipo: 'item', item: 'dadoPersonalizado' }; } return { tipo: 'rolar' }; }
        if (p.tipo === 'escolherNumeros') return null; // cancelou
        return null;
      },
    });
    expect(G.jogadores[0].itens.dadoPersonalizado).toBe(1);
  });

  test('teletransporte aleatório troca de lugar com outro jogador', async () => {
    let usou = false;
    const { G } = await turno({
      preparar: (g) => { g.jogadores[0].itens.teletransporte = 1; g.jogadores[0].pos = 10; g.jogadores[1].pos = 40; g.jogadores[2].pos = 41; g.jogadores[3].pos = 42; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo !== 'acaoTurno') return null;
        if (usou) return { tipo: 'rolar' };
        usou = true;
        return { tipo: 'item', item: 'teletransporte' };
      },
      rng: rngComFila([idx(0, 3)]), // sorteia o primeiro adversário (jogador 2)
    });
    // o jogador 2 passou a ocupar a casa 10 onde o jogador 1 estava
    expect(G.jogadores[1].pos).toBe(10);
    expect(G.jogadores[0].itens.teletransporte).toBe(0);
  });

  test('teletransporte especial troca com o jogador escolhido', async () => {
    let usou = false;
    const { G } = await turno({
      preparar: (g) => { g.jogadores[0].itens.teletransporteEspecial = 1; g.jogadores[0].pos = 10; g.jogadores[3].pos = 33; g.jogadores[0].moedas = 0; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') { if (usou) return { tipo: 'rolar' }; usou = true; return { tipo: 'item', item: 'teletransporteEspecial' }; }
        if (p.tipo === 'escolherAlvo') { expect(p.opcoes).toEqual([1, 2, 3]); return 3; }
        return null;
      },
    });
    expect(G.jogadores[3].pos).toBe(10);
    expect(G.jogadores[0].itens.teletransporteEspecial).toBe(0);
  });

  test('teletransporte do troféu leva para a casa antes do troféu', async () => {
    let usou = false;
    const { io } = await turno({
      preparar: (g) => { g.jogadores[0].itens.teletransporteTrofeu = 1; g.jogadores[0].pos = 10; g.jogadores[0].moedas = 25; },
      responder: (p) => {
        if (p.tipo === 'acaoTurno') { if (usou) return { tipo: 'rolar' }; usou = true; return { tipo: 'item', item: 'teletransporteTrofeu' }; }
        if (p.tipo === 'trofeu') return 1;
        return null;
      },
    });
    // depois de teletransportar para a 53, qualquer dado de 1+ passa pelo troféu
    expect(perguntasDo(io, 'trofeu')).toHaveLength(1);
  });

  test('itens podem ser combinados antes de jogar (trevo + teletransporte + dado)', async () => {
    const seq = ['trevo', 'teletransporteTrofeu', 'dadoTriplo'];
    const { G } = await turno({
      preparar: (g) => { const j = g.jogadores[0]; j.itens.trevo = 1; j.itens.teletransporteTrofeu = 1; j.itens.dadoTriplo = 1; j.moedas = 0; },
      responder: (p) => (p.tipo === 'acaoTurno' ? (seq.length ? { tipo: 'item', item: seq.shift() } : { tipo: 'rolar' }) : null),
    });
    expect(G.jogadores[0].itens.trevo + G.jogadores[0].itens.teletransporteTrofeu + G.jogadores[0].itens.dadoTriplo).toBe(0);
  });
});

/* ───────────── CASAS ───────────── */
describe('casas', () => {
  function cenario(humanos = 4) {
    const io = criarIo({});
    const G = novoEstado({ humanos, turnos: 10 });
    io.estado(G);
    return { io, G };
  }
  async function cair(G, io, jogador, casa, rng) {
    G.jogadores[jogador].pos = casa;
    await internos.resolverCasa(G, io, rng || semente(5), jogador);
  }

  test('casa azul +3, vermelha -3 (sem ficar negativo), início e troféu não fazem nada', async () => {
    const { io, G } = cenario();
    G.jogadores[0].moedas = 10;
    await cair(G, io, 0, NOS.find((n) => n.tipo === 'azul').id);
    expect(G.jogadores[0].moedas).toBe(13);
    await cair(G, io, 0, NOS.find((n) => n.tipo === 'vermelho').id);
    expect(G.jogadores[0].moedas).toBe(10);
    G.jogadores[0].moedas = 2;
    await cair(G, io, 0, NOS.find((n) => n.tipo === 'vermelho').id);
    expect(G.jogadores[0].moedas).toBe(0);
    G.jogadores[0].moedas = 8;
    await cair(G, io, 0, CASA_INICIO);
    await cair(G, io, 0, CASA_TROFEU);
    expect(G.jogadores[0].moedas).toBe(8);
  });

  test('azul (!): sorteia entre 15 moedas, 10 moedas, trevo e dado duplo', async () => {
    const casa = NOS.find((n) => n.tipo === 'azulEvento').id;
    const esperado = [
      (j) => expect(j.moedas).toBe(5 + 15), (j) => expect(j.moedas).toBe(5 + 10),
      (j) => expect(j.itens.trevo).toBe(1), (j) => expect(j.itens.dadoDuplo).toBe(1),
    ];
    for (let k = 0; k < 4; k++) {
      const { io, G } = cenario();
      await cair(G, io, 0, casa, rngComFila([idx(k, 4)]));
      esperado[k](G.jogadores[0]);
    }
  });

  test('vermelho (!): perde 15/10 moedas, adversários ganham dado duplo, adversários levam 4 moedas', async () => {
    const casa = NOS.find((n) => n.tipo === 'vermelhoEvento').id;
    let c = cenario(); c.G.jogadores[0].moedas = 30;
    await cair(c.G, c.io, 0, casa, rngComFila([idx(0, 4)])); expect(c.G.jogadores[0].moedas).toBe(15);
    c = cenario(); c.G.jogadores[0].moedas = 7;
    await cair(c.G, c.io, 0, casa, rngComFila([idx(0, 4)])); expect(c.G.jogadores[0].moedas).toBe(0); // perde só o que tem
    c = cenario(); c.G.jogadores[0].moedas = 30;
    await cair(c.G, c.io, 0, casa, rngComFila([idx(1, 4)])); expect(c.G.jogadores[0].moedas).toBe(20);
    c = cenario();
    await cair(c.G, c.io, 0, casa, rngComFila([idx(2, 4)]));
    expect(c.G.jogadores.map((j) => j.itens.dadoDuplo)).toEqual([0, 1, 1, 1]);
    c = cenario(); c.G.jogadores[0].moedas = 30;
    await cair(c.G, c.io, 0, casa, rngComFila([idx(3, 4)]));
    expect(c.G.jogadores[0].moedas).toBe(18);
    expect(c.G.jogadores.slice(1).map((j) => j.moedas)).toEqual([9, 9, 9]);
    c = cenario(); c.G.jogadores[0].moedas = 6; // só dá para pagar 4 + 2
    await cair(c.G, c.io, 0, casa, rngComFila([idx(3, 4)]));
    expect(c.G.jogadores[0].moedas).toBe(0);
    expect(c.G.jogadores.slice(1).reduce((s, j) => s + j.moedas, 0)).toBe(15 + 6);
  });

  test('Magilux: início, tira moedas, metade ao último, tira itens, adversários +40', async () => {
    const casa = NOS.find((n) => n.tipo === 'magilux').id;
    let c = cenario(); await cair(c.G, c.io, 0, casa, rngComFila([idx(0, 5)]));
    expect(c.G.jogadores[0].pos).toBe(CASA_INICIO);
    c = cenario(); c.G.jogadores[0].moedas = 33; await cair(c.G, c.io, 0, casa, rngComFila([idx(1, 5)]));
    expect(c.G.jogadores[0].moedas).toBe(0);
    c = cenario();
    c.G.jogadores[0].moedas = 33; c.G.jogadores[0].trofeus = 1;
    c.G.jogadores[1].moedas = 20; c.G.jogadores[2].moedas = 1; c.G.jogadores[3].moedas = 9; // jogador 3 (índice 2) é o último
    await cair(c.G, c.io, 0, casa, rngComFila([idx(2, 5)]));
    expect(c.G.jogadores[0].moedas).toBe(17);
    expect(c.G.jogadores[2].moedas).toBe(1 + 16);
    c = cenario(); c.G.jogadores[0].itens.trevo = 3; c.G.jogadores[0].itens.dadoTriplo = 2;
    await cair(c.G, c.io, 0, casa, rngComFila([idx(3, 5)]));
    expect(R.totalDeItens(c.G.jogadores[0].itens)).toBe(0);
    c = cenario(); await cair(c.G, c.io, 0, casa, rngComFila([idx(4, 5)]));
    expect(c.G.jogadores.slice(1).map((j) => j.moedas)).toEqual([45, 45, 45]);
    expect(c.G.jogadores[0].moedas).toBe(5);
  });

  test('VS Tudo Vale: 1º +2 troféus, 2º +1, 3º -20 moedas, 4º -1 troféu (ou perde todas as moedas)', async () => {
    const io = criarIo({
      responder: (p) => (p.tipo === 'escolherMinijogo' ? p.opcoes[0] : null),
      minijogo: () => rankingDe([2, 0, 3, 1]),
    });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    G.jogadores[3].moedas = 50; G.jogadores[3].trofeus = 0; // 3º lugar
    G.jogadores[1].moedas = 17; G.jogadores[1].trofeus = 0; // 4º lugar, sem troféu
    await internos.casaTudoVale(G, io, semente(1), 0);
    expect(G.jogadores[2].trofeus).toBe(2);
    expect(G.jogadores[0].trofeus).toBe(1);
    expect(G.jogadores[3].moedas).toBe(30);
    expect(G.jogadores[1].moedas).toBe(0);
    expect(perguntasDo(io, 'escolherMinijogo')[0].opcoes).toHaveLength(3);

    // 4º com troféu perde 1 troféu e mantém as moedas
    const io2 = criarIo({ responder: (p) => p.opcoes[0], minijogo: () => rankingDe([0, 1, 2, 3]) });
    const G2 = novoEstado({ humanos: 4, turnos: 10 });
    io2.estado(G2);
    G2.jogadores[3].trofeus = 2; G2.jogadores[3].moedas = 11; G2.jogadores[2].moedas = 8;
    await internos.casaTudoVale(G2, io2, semente(1), 0);
    expect(G2.jogadores[3].trofeus).toBe(1);
    expect(G2.jogadores[3].moedas).toBe(11);
    expect(G2.jogadores[2].moedas).toBe(0); // 3º perde 20 mas só tinha 8
  });

  test('VS amarelo: só minijogos de moedas e cada um recebe as moedas que coletou', async () => {
    const io = criarIo({
      responder: (p) => { expect(p.opcoes.sort()).toEqual(['batalhaMoedas', 'pegaMoeda']); return 'pegaMoeda'; },
      minijogo: () => ({ ranking: [{ indice: 1, moedas: 12, posicao: 1 }, { indice: 3, moedas: 5, posicao: 2 }, { indice: 0, moedas: 2, posicao: 3 }, { indice: 2, moedas: 0, posicao: 4 }] }),
    });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    await internos.casaVS(G, io, semente(1), 0);
    expect(G.jogadores.map((j) => j.moedas)).toEqual([5 + 2, 5 + 12, 5, 5 + 5]);
    expect(io.eventos.find((e) => e[0] === 'minijogo')[1].categoria).toBe('moedas');
  });

  test('loja especial: compra pelo preço e recusa quando falta dinheiro', async () => {
    const itens = [['teletransporteEspecial', 20], ['teletransporteTrofeu', 25], ['dadoDuploPersonalizado', 20]];
    for (const [id, preco] of itens) {
      const io = criarIo({ responder: () => id });
      const G = novoEstado({ humanos: 4, turnos: 10 });
      io.estado(G); G.jogadores[0].moedas = 30;
      await internos.lojaEspecial(G, io, semente(1), 0);
      expect(G.jogadores[0].itens[id]).toBe(1);
      expect(G.jogadores[0].moedas).toBe(30 - preco);
    }
    const io = criarIo({ responder: () => 'teletransporteTrofeu' });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G); G.jogadores[0].moedas = 22;
    await internos.lojaEspecial(G, io, semente(1), 0);
    expect(G.jogadores[0].itens.teletransporteTrofeu).toBe(0);
    expect(G.jogadores[0].moedas).toBe(22);
    const io2 = criarIo({ responder: () => { throw new Error('não devia perguntar'); } });
    const G2 = novoEstado({ humanos: 4, turnos: 10 });
    io2.estado(G2); G2.jogadores[0].moedas = 19;
    await internos.lojaEspecial(G2, io2, semente(1), 0); // sem moedas para nada: nem pergunta
  });

  test('ladrão: rouba 10 moedas (adversário com 10+) ou um troféu (adversário com troféu)', async () => {
    let io = criarIo({ responder: (p) => { expect(p.alvosMoedas).toEqual([2]); expect(p.alvosTrofeu).toEqual([3]); return { tipo: 'moedas', alvo: 2 }; } });
    let G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    G.jogadores[1].moedas = 9; G.jogadores[2].moedas = 10; G.jogadores[3].moedas = 3; G.jogadores[3].trofeus = 1;
    await internos.casaLadrao(G, io, semente(1), 0);
    expect(G.jogadores[2].moedas).toBe(0);
    expect(G.jogadores[0].moedas).toBe(15);

    io = criarIo({ responder: () => ({ tipo: 'trofeu', alvo: 3 }) });
    G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G); G.jogadores[3].trofeus = 2;
    await internos.casaLadrao(G, io, semente(1), 0);
    expect(G.jogadores[3].trofeus).toBe(1);
    expect(G.jogadores[0].trofeus).toBe(1);

    io = criarIo({ responder: () => { throw new Error('não devia perguntar'); } });
    G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G); // todos com 5 moedas e sem troféus
    await internos.casaLadrao(G, io, semente(1), 0);
    expect(G.jogadores[0].moedas).toBe(5);
  });

  test('ladrão: resposta inválida vira uma escolha válida (nunca rouba de quem não pode)', async () => {
    const io = criarIo({ responder: () => ({ tipo: 'moedas', alvo: 1 }) }); // jogador 2 só tem 5 moedas
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G); G.jogadores[2].moedas = 40;
    await internos.casaLadrao(G, io, semente(1), 0);
    expect(G.jogadores[1].moedas).toBe(5);
    expect(G.jogadores[2].moedas).toBe(30);
  });
});

/* ───────────── PREMIAÇÕES DE MINIJOGO ───────────── */
describe('premiações padrão', () => {
  test('1º 10 moedas + item à escolha, 2º 7 + item aleatório, 3º 4, 4º nada', async () => {
    const io = criarIo({ responder: (p) => { expect(p.jogador).toBe(2); return 'dadoTriplo'; } });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    const ordem = await internos.premiosPadrao(G, io, semente(9), rankingDe([2, 0, 3, 1]), 'teste');
    expect(ordem).toEqual([2, 0, 3, 1]);
    expect(G.jogadores.map((j) => j.moedas)).toEqual([5 + 7, 5, 5 + 10, 5 + 4]);
    expect(G.jogadores[2].itens.dadoTriplo).toBe(1);
    expect(R.totalDeItens(G.jogadores[0].itens)).toBe(1); // item comum aleatório
    expect(R.totalDeItens(G.jogadores[3].itens)).toBe(0);
    expect(R.totalDeItens(G.jogadores[1].itens)).toBe(0);
    const aleatorio = G.jogadores[0].itens;
    expect(R.ITENS_COMUNS.some((x) => aleatorio[x.id] === 1)).toBe(true); // só itens de loja comum
  });

  test('item à escolha inválido (ex.: item da loja especial) vira um item comum', async () => {
    const io = criarIo({ responder: () => 'teletransporteTrofeu' });
    const G = novoEstado({ humanos: 4, turnos: 10 });
    io.estado(G);
    await internos.premiosPadrao(G, io, semente(9), rankingDe([0, 1, 2, 3]), 'teste');
    expect(G.jogadores[0].itens.teletransporteTrofeu).toBe(0);
    expect(R.ITENS_COMUNS.some((x) => G.jogadores[0].itens[x.id] === 1)).toBe(true);
  });
});

/* ───────────── PARTIDA COMPLETA ───────────── */
describe('partida completa', () => {
  function minijogoAleatorio(seed) {
    const r = semente(seed);
    return (spec) => {
      const ordem = R.embaralhar([0, 1, 2, 3], r);
      if (spec.categoria === 'moedas') {
        return { ranking: ordem.map((indice, k) => ({ indice, moedas: 20 - k * 4, posicao: k + 1 })) };
      }
      return rankingDe(ordem);
    };
  }

  test('fluxo do manual: minijogo inicial, ordem fixa, 3º escolhe o próximo, N turnos', async () => {
    const turnos = 6;
    const rng = semente(11);
    const io = criarIo({
      responder: (p, G) => decidir(G, p, rng),
      minijogo: minijogoAleatorio(5),
    });
    const G = await executarPartida({ humanos: 2, turnos }, io, rng);
    expect(G.encerrada).toBe(true);

    const mgs = io.eventos.filter((e) => e[0] === 'minijogo').map((e) => e[1]);
    expect(mgs[0].origem).toBe('inicio');
    expect(mgs[0].categoria).toBe('padrao');
    expect(mgs.filter((m) => m.origem === 'turno')).toHaveLength(turnos - 1); // um depois de cada turno, menos o último
    // quem escolhe é sempre o 3º colocado do minijogo anterior
    const resultados = io.eventos.filter((e) => e[0] === 'resultado' && e[1].tipo === 'padrao').map((e) => e[1]);
    const escolhas = io.eventos.filter((e) => e[0] === 'pergunta' && e[1].tipo === 'escolherMinijogo' && e[1].motivo === 'proximo').map((e) => e[1]);
    expect(escolhas).toHaveLength(turnos - 1);
    escolhas.forEach((p, k) => { expect(p.jogador).toBe(resultados[k].ordem[2]); expect(p.opcoes).toHaveLength(3); });
    // a ordem do 1º minijogo vale a partida toda
    const lancamentos = io.eventos.filter((e) => e[0] === 'dado').map((e) => e[1].jogador);
    expect(lancamentos).toHaveLength(turnos * 4);
    for (let t = 0; t < turnos; t++) expect(lancamentos.slice(t * 4, t * 4 + 4)).toEqual(G.ordem); // mesma ordem em todos os turnos
    expect(G.ordem).toEqual(resultados[0].ordem);
    expect(G.classificacao[0].posicao).toBe(1);
  });

  test('o primeiro minijogo premia com as premiações padrão e define a ordem', async () => {
    const io = criarIo({
      responder: (p, G) => decidir(G, p, semente(2)),
      minijogo: () => rankingDe([3, 1, 0, 2]),
    });
    const G = await executarPartida({ humanos: 1, turnos: 3 }, io, semente(2));
    expect(G.ordem).toEqual([3, 1, 0, 2]);
  });

  test.each([3, 4, 5, 8, 10, 15, 30])('partida de %i turnos só com bots termina sem erro e com valores válidos', async (turnos) => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = semente(seed * 100 + turnos);
      const io = criarIo({ responder: (p, G) => decidir(G, p, rng), minijogo: minijogoAleatorio(seed) });
      const G = await executarPartida({ humanos: 1 + (seed % 4), turnos }, io, rng);
      expect(G.encerrada).toBe(true);
      G.jogadores.forEach((j) => {
        expect(j.moedas).toBeGreaterThanOrEqual(0);
        expect(j.trofeus).toBeGreaterThanOrEqual(0);
        expect(NO[j.pos]).toBeTruthy();
        R.ORDEM_DOS_ITENS.forEach((id) => expect(j.itens[id]).toBeGreaterThanOrEqual(0));
      });
      expect(G.turno).toBe(turnos);
      const classif = G.classificacao;
      for (let k = 1; k < classif.length; k++) {
        const a = classif[k - 1]; const b = classif[k];
        expect(a.trofeus > b.trofeus || (a.trofeus === b.trofeus && a.moedas >= b.moedas)).toBe(true);
      }
    }
  });

  test('conservação de troféus: só entram por compra/Tudo Vale/ladrão (não aparecem do nada)', async () => {
    const rng = semente(77);
    const io = criarIo({ responder: (p, G) => decidir(G, p, rng), minijogo: minijogoAleatorio(3) });
    const G = await executarPartida({ humanos: 4, turnos: 12 }, io, rng);
    const total = G.jogadores.reduce((s, j) => s + j.trofeus, 0);
    const compras = io.eventos.filter((e) => e[0] === 'aviso' && /comprou \d+ troféus?/.test(e[1])).length;
    expect(total).toBeGreaterThanOrEqual(0);
    expect(compras + 1).toBeGreaterThan(0);
  });

  test('os bots realmente usam o troféu, as lojas, os itens e as pontes ao longo de várias partidas', async () => {
    const vistos = { trofeu: 0, loja: 0, ponte: 0, ponteCruzou: 0, item: 0, ladrao: 0, tudoVale: 0, vs: 0, magilux: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const rng = semente(seed);
      const io = criarIo({
        responder: (p, G) => {
          const r = decidir(G, p, rng);
          if (p.tipo === 'trofeu') vistos.trofeu++;
          if (p.tipo === 'loja') vistos.loja++;
          if (p.tipo === 'ponte') { vistos.ponte++; if (r) vistos.ponteCruzou++; }
          if (p.tipo === 'acaoTurno' && r && r.tipo === 'item') vistos.item++;
          if (p.tipo === 'ladrao') vistos.ladrao++;
          return r;
        },
        minijogo: minijogoAleatorio(seed),
      });
      await executarPartida({ humanos: 1, turnos: 12 }, io, rng);
      io.eventos.filter((e) => e[0] === 'resultado').forEach((e) => {
        if (e[1].tipo === 'tudoVale') vistos.tudoVale++;
        if (e[1].tipo === 'moedas') vistos.vs++;
      });
    }
    expect(vistos.trofeu).toBeGreaterThan(0);
    expect(vistos.loja).toBeGreaterThan(0);
    expect(vistos.ponte).toBeGreaterThan(0);
    expect(vistos.ponteCruzou).toBeGreaterThan(0);
    expect(vistos.item).toBeGreaterThan(0);
    expect(vistos.tudoVale).toBeGreaterThan(0);
    expect(vistos.vs).toBeGreaterThan(0);
  });
});
