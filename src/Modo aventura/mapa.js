/**
 * MAPA DA FLORESTA — dados do tabuleiro do Modo Aventura.
 *
 * Todas as coordenadas estão em pixels da imagem MapaFloresta.png (1492 x 1054),
 * medidas diretamente sobre o mapa. O tabuleiro é desenhado por cima dessa imagem usando
 * porcentagens, então ele acompanha qualquer tamanho de tela.
 *
 * Estrutura do mapa (conforme as regras):
 *  - ANEL EXTERNO: caminho que contorna a floresta. Quem está nele anda em SENTIDO ANTI-HORÁRIO.
 *  - ANEL INTERNO: caminho em volta da grande árvore (a casa do troféu fica nele). Quem está nele anda em SENTIDO HORÁRIO.
 *  - PONTES: ligações de mão única entre os anéis, no sentido da seta. Na casa de entrada da ponte
 *    o jogador escolhe entre atravessar ou seguir reto (único ponto do mapa com escolha de caminho).
 */
export const LARGURA = 1492;
export const ALTURA = 1054;

export const CASA_INICIO = 70;   // casa verde lisa (início da partida)
export const CASA_TROFEU = 71;   // no lugar de uma casa redonda, há um troféu
export const CASA_ANTES_TROFEU = 53; // casa imediatamente antes do troféu (usada pelo Teletransporte do troféu)
export const CASA_LOJA_ESPECIAL = 3; // casa verde com (!) em frente à loja especial
export const CASA_LADRAO = 30;       // casa verde com (!) em frente à casa do ladrão

// tipos: inicio | azul | azulEvento | vermelho | vermelhoEvento | vs | tudoVale | magilux | lojaEspecial | ladrao | trofeu
export const NOS = [
  { id: 0, tipo: 'azulEvento', x: 721, y: 201, anel: 'externo' },
  { id: 1, tipo: 'vermelho', x: 630, y: 222, anel: 'externo' },
  { id: 2, tipo: 'azul', x: 436, y: 223, anel: 'externo' },
  { id: 3, tipo: 'lojaEspecial', x: 820, y: 224, anel: 'externo' },
  { id: 4, tipo: 'tudoVale', x: 899, y: 225, anel: 'externo' },
  { id: 5, tipo: 'vermelho', x: 496, y: 226, anel: 'externo' },
  { id: 6, tipo: 'azulEvento', x: 963, y: 226, anel: 'externo' },
  { id: 7, tipo: 'vermelhoEvento', x: 1025, y: 227, anel: 'externo' },
  { id: 8, tipo: 'magilux', x: 560, y: 229, anel: 'externo' },
  { id: 9, tipo: 'azulEvento', x: 1083, y: 235, anel: 'externo' },
  { id: 10, tipo: 'azulEvento', x: 379, y: 236, anel: 'externo' },
  { id: 11, tipo: 'magilux', x: 1129, y: 265, anel: 'externo' },
  { id: 12, tipo: 'vermelho', x: 343, y: 271, anel: 'externo' },
  { id: 13, tipo: 'vermelho', x: 721, y: 293, anel: 'interno' },
  { id: 14, tipo: 'magilux', x: 1129, y: 306, anel: 'externo' },
  { id: 15, tipo: 'vermelhoEvento', x: 343, y: 312, anel: 'externo' },
  { id: 16, tipo: 'azul', x: 623, y: 317, anel: 'interno' },
  { id: 17, tipo: 'vs', x: 812, y: 323, anel: 'interno' },
  { id: 18, tipo: 'vermelho', x: 569, y: 337, anel: 'interno' },
  { id: 19, tipo: 'azulEvento', x: 1088, y: 339, anel: 'externo' },
  { id: 20, tipo: 'vs', x: 382, y: 346, anel: 'externo' },
  { id: 21, tipo: 'azul', x: 878, y: 356, anel: 'interno' },
  { id: 22, tipo: 'vermelho', x: 539, y: 375, anel: 'interno' },
  { id: 23, tipo: 'azul', x: 945, y: 377, anel: 'interno' },
  { id: 24, tipo: 'azul', x: 1097, y: 391, anel: 'externo' },
  { id: 25, tipo: 'vermelho', x: 404, y: 393, anel: 'externo' },
  { id: 26, tipo: 'azul', x: 542, y: 426, anel: 'interno' },
  { id: 27, tipo: 'azulEvento', x: 346, y: 441, anel: 'externo' },
  { id: 28, tipo: 'azul', x: 1110, y: 441, anel: 'externo' },
  { id: 29, tipo: 'vermelho', x: 957, y: 448, anel: 'interno' },
  { id: 30, tipo: 'ladrao', x: 276, y: 458, anel: 'externo' },
  { id: 31, tipo: 'azul', x: 528, y: 472, anel: 'interno' },
  { id: 32, tipo: 'vermelho', x: 1144, y: 479, anel: 'externo' },
  { id: 33, tipo: 'vermelho', x: 226, y: 491, anel: 'externo' },
  { id: 34, tipo: 'vermelho', x: 1213, y: 493, anel: 'externo' },
  { id: 35, tipo: 'magilux', x: 975, y: 496, anel: 'interno' },
  { id: 36, tipo: 'vs', x: 478, y: 510, anel: 'interno' },
  { id: 37, tipo: 'vs', x: 1270, y: 520, anel: 'externo' },
  { id: 38, tipo: 'azul', x: 986, y: 544, anel: 'interno' },
  { id: 39, tipo: 'magilux', x: 472, y: 557, anel: 'interno' },
  { id: 40, tipo: 'azul', x: 1284, y: 571, anel: 'externo' },
  { id: 41, tipo: 'azul', x: 979, y: 594, anel: 'interno' },
  { id: 42, tipo: 'magilux', x: 204, y: 599, anel: 'externo' },
  { id: 43, tipo: 'azul', x: 496, y: 603, anel: 'interno' },
  { id: 44, tipo: 'vermelho', x: 1271, y: 620, anel: 'externo' },
  { id: 45, tipo: 'tudoVale', x: 930, y: 638, anel: 'interno' },
  { id: 46, tipo: 'vermelho', x: 537, y: 642, anel: 'interno' },
  { id: 47, tipo: 'azul', x: 234, y: 648, anel: 'externo' },
  { id: 48, tipo: 'azul', x: 610, y: 649, anel: 'interno' },
  { id: 49, tipo: 'azulEvento', x: 1229, y: 656, anel: 'externo' },
  { id: 50, tipo: 'azul', x: 676, y: 662, anel: 'interno' },
  { id: 51, tipo: 'azul', x: 1165, y: 664, anel: 'externo' },
  { id: 52, tipo: 'azul', x: 876, y: 666, anel: 'interno' },
  { id: 53, tipo: 'vermelho', x: 810, y: 675, anel: 'interno' },
  { id: 54, tipo: 'vs', x: 1106, y: 685, anel: 'externo' },
  { id: 55, tipo: 'vs', x: 316, y: 686, anel: 'externo' },
  { id: 56, tipo: 'azul', x: 382, y: 700, anel: 'externo' },
  { id: 57, tipo: 'vermelho', x: 428, y: 734, anel: 'externo' },
  { id: 58, tipo: 'azul', x: 1097, y: 735, anel: 'externo' },
  { id: 59, tipo: 'azul', x: 431, y: 783, anel: 'externo' },
  { id: 60, tipo: 'vermelhoEvento', x: 1102, y: 785, anel: 'externo' },
  { id: 61, tipo: 'azul', x: 1084, y: 824, anel: 'externo' },
  { id: 62, tipo: 'azul', x: 464, y: 830, anel: 'externo' },
  { id: 63, tipo: 'azul', x: 1019, y: 851, anel: 'externo' },
  { id: 64, tipo: 'magilux', x: 528, y: 857, anel: 'externo' },
  { id: 65, tipo: 'azulEvento', x: 952, y: 868, anel: 'externo' },
  { id: 66, tipo: 'azul', x: 881, y: 878, anel: 'externo' },
  { id: 67, tipo: 'vermelho', x: 595, y: 878, anel: 'externo' },
  { id: 68, tipo: 'vermelho', x: 814, y: 898, anel: 'externo' },
  { id: 69, tipo: 'azul', x: 664, y: 900, anel: 'externo' },
  { id: 70, tipo: 'inicio', x: 737, y: 902, anel: 'externo' },
  { id: 71, tipo: 'trofeu', x: 742, y: 670, anel: 'interno' },
];

// Ordem de movimento (cada casa leva à seguinte; a última volta à primeira).
export const ANEL_EXTERNO = [70, 68, 66, 65, 63, 61, 60, 58, 54, 51, 49, 44, 40, 37, 34, 32, 28, 24, 19, 14, 11, 9, 7, 6, 4, 3, 0, 1, 8, 5, 2, 10, 12, 15, 20, 25, 27, 30, 33, 42, 47, 55, 56, 57, 59, 62, 64, 67, 69]; // anti-horário
export const ANEL_INTERNO = [13, 17, 21, 23, 29, 35, 38, 41, 45, 52, 53, 71, 50, 48, 46, 43, 39, 36, 31, 26, 22, 18, 16]; // horário

// Pontes de mão única: o jogador está em "de", escolhe atravessar e chega em "para".
// "seta" é a direção desenhada na placa da ponte; "x,y" é o centro da ponte no mapa.
export const PONTES = [
  { de: 13, para: 0,  seta: 'cima',     x: 721, y: 243 }, // ponte do topo
  { de: 22, para: 25, seta: 'esquerda', x: 470, y: 388 }, // ponte esquerda de cima
  { de: 24, para: 23, seta: 'esquerda', x: 1020, y: 392 }, // ponte direita de cima
  { de: 45, para: 54, seta: 'direita',  x: 1020, y: 652 }, // ponte direita de baixo
  { de: 57, para: 46, seta: 'direita',  x: 482, y: 694 }, // ponte esquerda de baixo
];

// Lojas comuns: não são casas. O jogador pode comprar quando PASSA pelo trecho entre duas casas.
// Trecho do canto superior direito, percorrido em SENTIDO HORÁRIO (da esquerda para a direita).
// Quem chega à casa 0 pela ponte do topo escolhe: seguir à esquerda (anel externo normal) ou entrar neste trecho.
// O trecho termina na casa 24, que só tem a ponte como saída (leva ao anel interno).
export const TRECHO_HORARIO = [0, 3, 4, 6, 7, 9, 11, 14, 19, 24];
// "arestas" são os pares de casas vizinhas entre as quais a loja fica; "x,y" é a posição da loja no mapa.
export const LOJAS_COMUNS = [
  { id: 'tenda',  nome: 'Loja da tenda',  arestas: [[1, 8]],   x: 597,  y: 105 },
  { id: 'itens',  nome: 'Loja de itens',  arestas: [[37, 34]], x: 1262, y: 372 },
  { id: 'trevo',  nome: 'Loja do trevo',  arestas: [[70, 68]], x: 740,  y: 770 },
];
export const LOJA_ESPECIAL = { nome: 'Loja especial', x: 850, y: 130 };
export const CASA_DO_LADRAO = { nome: 'Casa do ladrão', x: 200, y: 340 };

/* ───────────── Consultas (funções puras) ───────────── */
export const NO = {};
NOS.forEach((n) => { NO[n.id] = n; });

const proxEx = {}; const proxIn = {}; const proxHor = {};
ANEL_EXTERNO.forEach((id, k) => { proxEx[id] = ANEL_EXTERNO[(k + 1) % ANEL_EXTERNO.length]; });
ANEL_INTERNO.forEach((id, k) => { proxIn[id] = ANEL_INTERNO[(k + 1) % ANEL_INTERNO.length]; });
// o trecho horário substitui as ligações antigas dessas casas
TRECHO_HORARIO.slice(1).forEach((id) => { delete proxEx[id]; });
TRECHO_HORARIO.slice(0, -1).forEach((id, k) => { proxHor[id] = TRECHO_HORARIO[k + 1]; });

/** Próxima casa seguindo o sentido do caminho (undefined se a casa só tem a ponte como saída). */
export function proximaCasa(id) {
  if (NO[id].anel === 'interno') return proxIn[id];
  if (id !== TRECHO_HORARIO[0] && proxHor[id] !== undefined) return proxHor[id];
  return proxEx[id];
}

/** Caminho alternativo da casa 0: entrar no trecho horário (casa 3). */
export function desvioDe(id) {
  return id === TRECHO_HORARIO[0] ? TRECHO_HORARIO[1] : null;
}

/** Próxima casa seguindo o sentido do anel em que a casa está. */
export function proximaCasa(id) {
  return NO[id].anel === 'interno' ? proxIn[id] : proxEx[id];
}

/** Ponte que sai dessa casa (ou undefined). */
export function ponteDe(id) {
  return PONTES.find((p) => p.de === id);
}

/** Loja comum entre duas casas vizinhas (ou undefined). */
export function lojaEntre(a, b) {
  return LOJAS_COMUNS.find((l) => l.arestas.some(([p, q]) => (p === a && q === b) || (p === b && q === a)));
}

/** Opções de caminho ao SAIR de uma casa: reto e, se houver ponte, atravessar. */
export function opcoesDeSaida(id) {
  const ponte = ponteDe(id);
  const reto = proximaCasa(id);
  return { reto: reto === undefined ? null : reto, ponte: ponte ? ponte.para : null, desvio: desvioDe(id) };
}

/** Menor número de passos de "a" até "b" (usando retas e pontes). Infinity se não houver. */
export function distancia(a, b) {
  if (a === b) return 0;
  const dist = { [a]: 0 };
  const fila = [a];
  while (fila.length) {
    const c = fila.shift();
    const o = opcoesDeSaida(c);
    for (const n of [o.reto, o.ponte, o.desvio]) {
      if (n === null || n === undefined || dist[n] !== undefined) continue;
      dist[n] = dist[c] + 1;
      if (n === b) return dist[n];
      fila.push(n);
    }
  }
  return Infinity;
}
