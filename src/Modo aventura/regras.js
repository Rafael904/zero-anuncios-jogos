/**
 * REGRAS DO MODO AVENTURA — valores e funções puras, copiados do manual do jogo.
 * Nada aqui depende de React nem de imagens, então tudo pode ser testado em Node/Jest.
 */

/* ───────────── Partida ───────────── */
export const MAX_JOGADORES = 4;
export const MOEDAS_INICIAIS = 5;
export const TURNOS_MIN = 3;
export const TURNOS_MAX = 30;
export const TURNOS_PADRAO = 10;
export const PRECO_TROFEU = 20;
export const ULTIMOS_TURNOS = 3;          // "últimos três turnos"
export const TROFEUS_POR_COMPRA_FINAL = 2; // nos últimos turnos dá para comprar até dois de uma vez
export const TROFEUS_POR_COMPRA = 1;

/** Premiações padrão dos minijogos (posição 1 = índice 0). */
export const PREMIOS_PADRAO = [
  { moedas: 10, item: 'escolha' },      // 1º: 10 moedas + item de loja comum à escolha
  { moedas: 7, item: 'aleatorio' },     // 2º: 7 moedas + item de loja comum aleatório
  { moedas: 4, escolheProximo: true },  // 3º: 4 moedas + escolhe o próximo minijogo
  { moedas: 0 },                        // 4º: nada
];

/** Casa "VS Tudo Vale". */
export const TUDO_VALE = {
  ganha: [2, 1, 0, 0],   // troféus ganhos: 1º +2, 2º +1
  perdeMoedas3: 20,      // 3º: -20 moedas
  perdeTrofeu4: 1,       // 4º: -1 troféu (sem troféu: perde todas as moedas)
};

export const OPCOES_DE_MINIJOGO = 3; // "três opções aleatórias"

/* ───────────── Casas ───────────── */
export const VALOR_AZUL = 3;
export const VALOR_VERMELHO = 3;
export const EVENTOS_AZUL = ['moedas15', 'moedas10', 'trevo', 'dadoDuplo'];
export const EVENTOS_VERMELHO = ['perde15', 'perde10', 'adversariosDadoDuplo', 'adversariosLevam4'];
export const EVENTOS_MAGILUX = ['inicio', 'tiraMoedas', 'metadeUltimo', 'tiraItens', 'adversarios40'];
export const MOEDAS_DO_ADVERSARIO_EVENTO = 4; // vermelho (!): cada adversário ganha 4 moedas dele
export const MOEDAS_MAGILUX_ADVERSARIOS = 40;
export const MOEDAS_ROUBO = 10;               // ladrão: rouba 10 moedas (adversário com pelo menos 10)
export const PRECO_ROUBO_TROFEU = 50;         // ladrão: cobra 50 moedas para roubar um troféu

/* ───────────── Itens ───────────── */
// tipo: 'dado' (no máximo um por rodada) | 'bonus' | 'teleporte'
export const ITENS = {
  trevo: { nome: 'Trevo', desc: 'Adiciona 5 ao resultado do dado.', tipo: 'bonus' },
  dadoDuplo: { nome: 'Dado duplo', desc: 'Jogue com 2 dados.', tipo: 'dado' },
  dadoTriplo: { nome: 'Dado triplo', desc: 'Jogue com 3 dados.', tipo: 'dado' },
  dadoPersonalizado: { nome: 'Dado personalizado', desc: 'Escolha um número de 1 a 10 para andar de casas.', tipo: 'dado' },
  dadoDuploPersonalizado: { nome: 'Dado duplo personalizado', desc: 'Jogue com 2 dados personalizados.', tipo: 'dado' },
  teletransporte: { nome: 'Teletransporte', desc: 'Troque de lugar com um jogador aleatório.', tipo: 'teleporte' },
  teletransporteEspecial: { nome: 'Teletransporte especial', desc: 'Troque de lugar com um jogador à escolha.', tipo: 'teleporte' },
  teletransporteTrofeu: { nome: 'Teletransporte do troféu', desc: 'Teletransporta para uma casa antes do troféu.', tipo: 'teleporte' },
};
export const ORDEM_DOS_ITENS = [
  'trevo', 'dadoDuplo', 'dadoTriplo', 'dadoPersonalizado', 'dadoDuploPersonalizado',
  'teletransporte', 'teletransporteEspecial', 'teletransporteTrofeu',
];
export const NUMERO_PERSONALIZADO = { min: 1, max: 10 };
export const BONUS_TREVO = 5;
export const DADO_MAX = 10; // o dado do jogador vai de 1 a 10 (dado duplo/triplo: 2 ou 3 dados de 1 a 10)

/** Lojas comuns (passando por elas). */
export const ITENS_COMUNS = [
  { id: 'dadoDuplo', preco: 5 },
  { id: 'dadoTriplo', preco: 10 },
  { id: 'dadoPersonalizado', preco: 10 },
  { id: 'trevo', preco: 5 },
  { id: 'teletransporte', preco: 7 },
];
/** Loja especial (só quem cai na casa verde com (!) em frente a ela). */
export const ITENS_ESPECIAIS = [
  { id: 'teletransporteEspecial', preco: 20 },
  { id: 'teletransporteTrofeu', preco: 25 },
  { id: 'dadoDuploPersonalizado', preco: 20 },
];

export const precoDe = (lista, id) => (lista.find((x) => x.id === id) || {}).preco;

/* ───────────── Minijogos ───────────── */
// categoria 'padrao': usados no início, depois de cada turno e na casa VS Tudo Vale.
// categoria 'moedas': usados na casa amarela VS (premiação = moedas coletadas).
export const IDS_DE_MINIJOGOS_PADRAO = ['arena', 'boliche', 'calcular', 'corridaKart', 'labirinto', 'pegaMoeda', 'batalhaMoedas'];
export const IDS_DE_MINIJOGOS_MOEDAS = ['pegaMoeda', 'batalhaMoedas'];

/* ───────────── Funções puras ───────────── */
export const nomeDoJogador = (j) => (j.bot ? `Bot ${j.i + 1}` : `Jogador ${j.i + 1}`);

export function sortear(lista, rng = Math.random) {
  return lista[Math.floor(rng() * lista.length)];
}

export function embaralhar(lista, rng = Math.random) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sortearVarios(lista, n, rng = Math.random) {
  return embaralhar(lista, rng).slice(0, Math.min(n, lista.length));
}

/** Itens zerados de um jogador. */
export function inventarioVazio() {
  const inv = {};
  ORDEM_DOS_ITENS.forEach((id) => { inv[id] = 0; });
  return inv;
}

export const totalDeItens = (inv) => ORDEM_DOS_ITENS.reduce((s, id) => s + (inv[id] || 0), 0);

/** Os "últimos três turnos": dá para comprar até dois troféus de uma vez. */
export function ehTurnoFinal(turno, totalDeTurnos) {
  return turno > totalDeTurnos - ULTIMOS_TURNOS;
}

/** Quantos troféus o jogador pode escolher comprar agora (0 = só passa direto). */
export function maxTrofeusCompraveis(moedas, turno, totalDeTurnos) {
  const limite = ehTurnoFinal(turno, totalDeTurnos) ? TROFEUS_POR_COMPRA_FINAL : TROFEUS_POR_COMPRA;
  return Math.max(0, Math.min(limite, Math.floor(moedas / PRECO_TROFEU)));
}

/**
 * Transforma o resultado de um minijogo ({ ranking: [{ indice, posicao? ... }] }) numa lista de
 * 4 índices de jogador, do 1º ao 4º lugar. Quando o minijogo devolve empate (mesma "posicao"),
 * o desempate entre os empatados é sorteado, para não favorecer sempre o mesmo jogador.
 */
export function ordemDoResultado(res, rng = Math.random) {
  const lista = ((res && res.ranking) || []).map((r, k) => ({ indice: r.indice, pos: r.posicao !== undefined ? r.posicao : k + 1 }));
  const grupos = {};
  lista.forEach((r) => { (grupos[r.pos] = grupos[r.pos] || []).push(r.indice); });
  const ordem = [];
  Object.keys(grupos).map(Number).sort((a, b) => a - b).forEach((pos) => {
    embaralhar(grupos[pos], rng).forEach((i) => { if (!ordem.includes(i)) ordem.push(i); });
  });
  // garante os 4 jogadores (caso o minijogo devolva menos)
  for (let i = 0; i < MAX_JOGADORES; i++) if (!ordem.includes(i)) ordem.push(i);
  return ordem.slice(0, MAX_JOGADORES);
}

/** Moedas coletadas por jogador em minijogos de moedas: [m0, m1, m2, m3]. */
export function moedasColetadas(res) {
  const m = [0, 0, 0, 0];
  ((res && res.ranking) || []).forEach((r) => {
    const v = r.moedas !== undefined ? r.moedas : r.pontos;
    m[r.indice] = Math.max(0, Number(v) || 0);
  });
  return m;
}

/** Classificação por troféus e, no empate, por moedas. Quem empata nos dois divide a posição. */
export function classificar(jogadores) {
  const lista = jogadores
    .map((j) => ({ i: j.i, trofeus: j.trofeus, moedas: j.moedas }))
    .sort((a, b) => b.trofeus - a.trofeus || b.moedas - a.moedas || a.i - b.i);
  lista.forEach((r) => {
    r.posicao = 1 + lista.filter((o) => o.trofeus > r.trofeus || (o.trofeus === r.trofeus && o.moedas > r.moedas)).length;
  });
  return lista;
}

/**
 * "Último colocado" da casa do Magilux: quem tem menos troféus e, no empate, menos moedas.
 * Em empate, o beneficiário é um adversário (não o próprio jogador). Se o próprio jogador for
 * estritamente o último, não há para quem dar (devolve null).
 */
export function ultimoColocado(jogadores, doJogador) {
  const chave = (j) => j.trofeus * 100000 + j.moedas;
  const outros = jogadores.filter((j) => j.i !== doJogador);
  const pior = outros.reduce((p, j) => (chave(j) < chave(p) ? j : p), outros[0]);
  const eu = jogadores.find((j) => j.i === doJogador);
  if (chave(eu) < chave(pior)) return null;
  return pior.i;
}
