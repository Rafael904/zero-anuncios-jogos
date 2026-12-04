/**
 * IA DOS BOTS DO MODO AVENTURA
 *
 * Os bots jogam como qualquer jogador: usam itens, escolhem pontes, compram nas lojas e no troféu,
 * pedem ajuda ao ladrão e escolhem minijogos. A função decidir() recebe a mesma "pergunta" que a
 * tela mostraria a um humano e devolve a resposta no mesmo formato.
 *
 * Estratégia em uma frase: juntar 20 moedas e passar pelo troféu (que vale a vitória), gastando só o
 * que sobra dessa reserva em itens.
 */
import { NO, CASA_TROFEU, distancia, opcoesDeSaida } from './mapa';
import * as R from './regras';

// "valor" aproximado de parar em cada tipo de casa
const VALOR_CASA = {
  azul: 3, azulEvento: 7, vermelho: -3, vermelhoEvento: -6, vs: 1, tudoVale: 1,
  magilux: -3, lojaEspecial: 2, ladrao: 4, inicio: 0, trofeu: 0,
};

const PRIORIDADE_COMUM = ['dadoTriplo', 'dadoPersonalizado', 'teletransporte', 'dadoDuplo', 'trevo'];
const PRIORIDADE_ESPECIAL = ['teletransporteTrofeu', 'dadoDuploPersonalizado', 'teletransporteEspecial'];
const DADOS_POR_FORCA = ['dadoDuploPersonalizado', 'dadoPersonalizado', 'dadoTriplo', 'dadoDuplo'];

/** Simula andar "n" casas sempre em frente: devolve onde para e se passou pelo troféu. */
function simular(pos, n) {
  let p = pos;
  let passouTrofeu = false;
  for (let k = 0; k < n; k++) {
    const o = opcoesDeSaida(p);
    p = o.reto !== null ? o.reto : o.ponte;
    if (p === CASA_TROFEU) passouTrofeu = true;
  }
  return { destino: p, passouTrofeu };
}

function pontuarMovimento(j, n) {
  const { destino, passouTrofeu } = simular(j.pos, n);
  let v = VALOR_CASA[NO[destino].tipo] || 0;
  const podeComprar = j.moedas >= R.PRECO_TROFEU;
  if (passouTrofeu && podeComprar) v += 40;
  // com 20+ moedas, aproximar-se do troféu também vale algo
  if (podeComprar && !passouTrofeu) v -= distancia(destino, CASA_TROFEU) * 0.3;
  return v;
}

function melhor(lista, pontuar, rng) {
  let melhorVal = -Infinity;
  let escolhidos = [];
  lista.forEach((x) => {
    const v = pontuar(x);
    if (v > melhorVal + 1e-9) { melhorVal = v; escolhidos = [x]; }
    else if (Math.abs(v - melhorVal) <= 1e-9) escolhidos.push(x);
  });
  return R.sortear(escolhidos, rng);
}

function itemMaisPrioritario(prioridade, itens, limiteGasto) {
  for (const id of prioridade) {
    const it = itens.find((x) => x.id === id);
    if (it && it.preco <= limiteGasto) return it.id;
  }
  return null;
}

export function decidir(G, p, rng = Math.random) {
  const j = G.jogadores[p.jogador];
  const querTrofeu = j.moedas >= R.PRECO_TROFEU;

  switch (p.tipo) {
    case 'acaoTurno': {
      const inv = j.itens;
      const dist = distancia(j.pos, CASA_TROFEU);
      const adversarios = G.jogadores.filter((o) => o.i !== j.i);

      if (inv.teletransporteTrofeu > 0 && querTrofeu && dist > 6) return { tipo: 'item', item: 'teletransporteTrofeu' };

      if (inv.teletransporteEspecial > 0 && querTrofeu && dist > 8) {
        const melhorAlvo = adversarios.reduce((a, o) => (distancia(o.pos, CASA_TROFEU) < distancia(a.pos, CASA_TROFEU) ? o : a), adversarios[0]);
        if (distancia(melhorAlvo.pos, CASA_TROFEU) + 4 < dist) return { tipo: 'item', item: 'teletransporteEspecial' };
      }
      if (inv.teletransporte > 0 && querTrofeu && dist > 10 && rng() < 0.35) return { tipo: 'item', item: 'teletransporte' };

      if (!p.dadoAtivo) {
        const disponiveis = DADOS_POR_FORCA.filter((id) => inv[id] > 0);
        if (disponiveis.length) {
          if (querTrofeu && dist > 3) return { tipo: 'item', item: disponiveis[0] };
          if (rng() < 0.3) return { tipo: 'item', item: R.sortear(disponiveis, rng) };
        }
      }
      if (inv.trevo > 0 && p.bonus < 10) {
        if (querTrofeu && dist > 4 && rng() < 0.7) return { tipo: 'item', item: 'trevo' };
        if (rng() < 0.2) return { tipo: 'item', item: 'trevo' };
      }
      return { tipo: 'rolar' };
    }

    case 'escolherNumeros': {
      if (p.quantidade === 1) {
        const nums = [];
        for (let n = p.min; n <= p.max; n++) nums.push(n);
        return [melhor(nums, (n) => pontuarMovimento(j, n + (p.bonus || 0)), rng)];
      }
      const pares = [];
      for (let a = p.min; a <= p.max; a++) for (let b = a; b <= p.max; b++) pares.push([a, b]);
      return melhor(pares, ([a, b]) => pontuarMovimento(j, a + b), rng);
    }

    case 'escolherAlvo': {
      if (querTrofeu) {
        return p.opcoes.reduce((a, o) => (distancia(G.jogadores[o].pos, CASA_TROFEU) < distancia(G.jogadores[a].pos, CASA_TROFEU) ? o : a), p.opcoes[0]);
      }
      return R.sortear(p.opcoes, rng);
    }

    case 'ponte': {
      if (querTrofeu) {
        const dReto = distancia(p.reto, CASA_TROFEU);
        const dPonte = distancia(p.ponte, CASA_TROFEU);
        if (dPonte !== dReto) return dPonte < dReto;
      }
      // sem moedas para o troféu: quem está no anel interno tende a sair para o externo (lojas e casas)
      return rng() < (NO[p.de].anel === 'interno' ? 0.5 : 0.25);
    }

    case 'trofeu':
      return p.max;

    case 'loja': {
      const reserva = j.moedas >= R.PRECO_TROFEU ? R.PRECO_TROFEU : 0;
      const limite = Math.max(0, j.moedas - reserva); // guarda 20 moedas para o troféu quando já as tem
      if (p.loja === 'comum' && reserva === 0 && rng() < 0.4) return null; // às vezes guarda as moedas
      return itemMaisPrioritario(p.loja === 'especial' ? PRIORIDADE_ESPECIAL : PRIORIDADE_COMUM, p.itens, limite);
    }

    case 'escolherItem': {
      const pesos = { dadoTriplo: 3, dadoPersonalizado: 3, teletransporte: 2, dadoDuplo: 2, trevo: 1 };
      const bolsa = [];
      p.itens.forEach((it) => { for (let k = 0; k < (pesos[it.id] || 1); k++) bolsa.push(it.id); });
      return R.sortear(bolsa, rng);
    }

    case 'escolherMinijogo':
      return R.sortear(p.opcoes, rng);

    case 'ladrao': {
            // roubar troféu custa caro: só vale a pena se sobrar uma folga (20 moedas) depois de pagar
      if (p.alvosTrofeu.length && j.moedas >= p.precoTrofeu + R.PRECO_TROFEU) {
        const alvo = p.alvosTrofeu.reduce((a, o) => (G.jogadores[o].trofeus > G.jogadores[a].trofeus ? o : a), p.alvosTrofeu[0]);
        return { tipo: 'trofeu', alvo };
      }
      if (p.alvosMoedas.length) {
        const alvo = p.alvosMoedas.reduce((a, o) => (G.jogadores[o].moedas > G.jogadores[a].moedas ? o : a), p.alvosMoedas[0]);
        return { tipo: 'moedas', alvo };
      }
      return null; // dispensa o ladrão
    }

    default:
      return null;
  }
}
