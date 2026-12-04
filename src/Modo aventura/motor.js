/**
 * MOTOR DO MODO AVENTURA
 *
 * Executa a partida inteira, seguindo o manual:
 *   minijogo inicial → (turno de cada jogador → minijogo escolhido pelo 3º colocado) × turnos → fim.
 *
 * O motor não sabe desenhar nada. Tudo o que precisa de interação ou de tela é pedido ao objeto "io":
 *   io.estado(G)           – recebe o objeto de estado (que o motor vai alterando)
 *   io.atualizar()         – avisa que o estado mudou (a tela se redesenha)
 *   io.perguntar(pergunta) – devolve a decisão de um jogador (humano pela tela, bot pela IA)
 *   io.aviso({texto,...})  – mostra uma mensagem rápida
 *   io.dado({...})         – anima o lançamento do dado
 *   io.passo(jogador, casa)– espera a animação de um passo do peão
 *   io.minijogo(spec)      – roda um minijogo e devolve o resultado { ranking: [...] }
 *   io.resultado(info)     – mostra o resultado/premiações e espera o "Continuar"
 *   io.fim(G)              – mostra a tela final
 *
 * Tipos de pergunta ("tipo"): acaoTurno, escolherNumeros, escolherAlvo, ponte, trofeu, loja,
 * escolherItem, escolherMinijogo, ladrao.
 */
import {
  NO, CASA_INICIO, CASA_TROFEU, CASA_ANTES_TROFEU, opcoesDeSaida, lojaEntre, LOJAS_COMUNS,
} from './mapa';
import * as R from './regras';

export class Cancelado extends Error {}

/* ───────────── Estado ───────────── */
export function criarJogadores(humanos) {
  return [0, 1, 2, 3].map((i) => ({
    i,
    bot: i >= humanos,
    moedas: R.MOEDAS_INICIAIS,
    trofeus: 0,
    itens: R.inventarioVazio(),
    pos: CASA_INICIO,
  }));
}

export function novoEstado({ humanos, turnos }) {
  return {
    config: { humanos, turnos },
    jogadores: criarJogadores(humanos),
    ordem: [0, 1, 2, 3],   // ordem de jogada (definida pelo 1º minijogo)
    turno: 0,
    fase: 'inicio',        // inicio | minijogo | turno | fim
    ativo: null,           // jogador da vez
    status: '',
    log: [],
    encerrada: false,
    classificacao: [],
  };
}

const outros = (G, i) => G.jogadores.filter((j) => j.i !== i);

function dizer(G, io, texto, { tom = 'neutro', jogador = null, ms } = {}) {
  G.log.push({ texto, jogador, turno: G.turno, tom });
  if (G.log.length > 120) G.log.shift();
  G.status = texto;
  io.atualizar();
  return io.aviso({ texto, tom, jogador, ms });
}

const nome = (G, i) => R.nomeDoJogador(G.jogadores[i]);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ───────────── Minijogos ───────────── */
async function rodarMinijogo(G, io, spec) {
  G.fase = 'minijogo';
  G.minijogo = spec;
  G.ativo = null;
  io.atualizar();
  const res = await io.minijogo(spec);
  G.minijogo = null;
  return res;
}

/** Premiações padrão: 1º 10 moedas + item à escolha, 2º 7 + item aleatório, 3º 4 moedas, 4º nada. */
async function premiosPadrao(G, io, rng, res, titulo) {
  const ordem = R.ordemDoResultado(res, rng);
  const linhas = [];
  for (let pos = 0; pos < 4; pos++) {
    const p = ordem[pos];
    const j = G.jogadores[p];
    const premio = R.PREMIOS_PADRAO[pos];
    const partes = [];
    if (premio.moedas) { j.moedas += premio.moedas; partes.push(`+${premio.moedas} moedas`); }
    if (premio.item === 'escolha') {
      const id = await io.perguntar({ tipo: 'escolherItem', jogador: p, itens: R.ITENS_COMUNS, motivo: 'premio' });
      const valido = R.ITENS_COMUNS.some((x) => x.id === id) ? id : R.sortear(R.ITENS_COMUNS, rng).id;
      j.itens[valido]++;
      partes.push(`item: ${R.ITENS[valido].nome}`);
    } else if (premio.item === 'aleatorio') {
      const id = R.sortear(R.ITENS_COMUNS, rng).id;
      j.itens[id]++;
      partes.push(`item: ${R.ITENS[id].nome}`);
    }
    if (premio.escolheProximo) partes.push('escolhe o próximo minijogo');
    linhas.push({ jogador: p, posicao: pos + 1, partes });
    io.atualizar();
  }
  await io.resultado({ tipo: 'padrao', titulo, ordem, linhas });
  return ordem;
}

/* ───────────── Casas e eventos ───────────── */
async function eventoAzul(G, io, rng, i) {
  const j = G.jogadores[i];
  const ev = R.sortear(R.EVENTOS_AZUL, rng);
  if (ev === 'moedas15') { j.moedas += 15; await dizer(G, io, `${nome(G, i)} encontrou 15 moedas!`, { tom: 'bom', jogador: i }); }
  else if (ev === 'moedas10') { j.moedas += 10; await dizer(G, io, `${nome(G, i)} encontrou 10 moedas!`, { tom: 'bom', jogador: i }); }
  else if (ev === 'trevo') { j.itens.trevo++; await dizer(G, io, `${nome(G, i)} ganhou um Trevo!`, { tom: 'bom', jogador: i }); }
  else { j.itens.dadoDuplo++; await dizer(G, io, `${nome(G, i)} ganhou um Dado duplo!`, { tom: 'bom', jogador: i }); }
}

async function eventoVermelho(G, io, rng, i) {
  const j = G.jogadores[i];
  const ev = R.sortear(R.EVENTOS_VERMELHO, rng);
  if (ev === 'perde15' || ev === 'perde10') {
    const n = ev === 'perde15' ? 15 : 10;
    const perdeu = Math.min(n, j.moedas);
    j.moedas -= perdeu;
    await dizer(G, io, `${nome(G, i)} perdeu ${plural(perdeu, 'moeda', 'moedas')}!`, { tom: 'ruim', jogador: i });
  } else if (ev === 'adversariosDadoDuplo') {
    outros(G, i).forEach((o) => { o.itens.dadoDuplo++; });
    await dizer(G, io, `Todos os adversários de ${nome(G, i)} ganharam um Dado duplo!`, { tom: 'ruim', jogador: i });
  } else {
    let total = 0;
    G.ordem.filter((p) => p !== i).forEach((p) => {
      const paga = Math.min(R.MOEDAS_DO_ADVERSARIO_EVENTO, j.moedas);
      j.moedas -= paga;
      G.jogadores[p].moedas += paga;
      total += paga;
    });
    await dizer(G, io, `Cada adversário levou até 4 moedas de ${nome(G, i)} (total ${total})!`, { tom: 'ruim', jogador: i });
  }
}

async function eventoMagilux(G, io, rng, i) {
  const j = G.jogadores[i];
  const ev = R.sortear(R.EVENTOS_MAGILUX, rng);
  if (ev === 'inicio') {
    j.pos = CASA_INICIO;
    await dizer(G, io, `O Magilux mandou ${nome(G, i)} de volta para a casa inicial!`, { tom: 'ruim', jogador: i });
  } else if (ev === 'tiraMoedas') {
    j.moedas = 0;
    await dizer(G, io, `O Magilux tirou todas as moedas de ${nome(G, i)}!`, { tom: 'ruim', jogador: i });
  } else if (ev === 'metadeUltimo') {
    const alvo = R.ultimoColocado(G.jogadores, i);
    const metade = Math.floor(j.moedas / 2);
    if (alvo === null || metade === 0) {
      await dizer(G, io, `O Magilux tentou dar metade das moedas de ${nome(G, i)} ao último colocado, mas não havia o que dar.`, { tom: 'neutro', jogador: i });
    } else {
      j.moedas -= metade;
      G.jogadores[alvo].moedas += metade;
      await dizer(G, io, `O Magilux deu ${plural(metade, 'moeda', 'moedas')} de ${nome(G, i)} para ${nome(G, alvo)}, o último colocado!`, { tom: 'ruim', jogador: i });
    }
  } else if (ev === 'tiraItens') {
    j.itens = R.inventarioVazio();
    await dizer(G, io, `O Magilux tirou todos os itens de ${nome(G, i)}!`, { tom: 'ruim', jogador: i });
  } else {
    outros(G, i).forEach((o) => { o.moedas += R.MOEDAS_MAGILUX_ADVERSARIOS; });
    await dizer(G, io, `O Magilux deu 40 moedas para cada adversário de ${nome(G, i)}!`, { tom: 'ruim', jogador: i });
  }
}

async function casaVS(G, io, rng, i) {
  const escolhido = await io.perguntar({ tipo: 'escolherMinijogo', jogador: i, opcoes: R.IDS_DE_MINIJOGOS_MOEDAS, motivo: 'moedas' });
  const id = R.IDS_DE_MINIJOGOS_MOEDAS.includes(escolhido) ? escolhido : R.sortear(R.IDS_DE_MINIJOGOS_MOEDAS, rng);
  const res = await rodarMinijogo(G, io, { id, categoria: 'moedas', origem: 'vs', escolheu: i });
  const moedas = R.moedasColetadas(res);
  const ordem = R.ordemDoResultado(res, rng);
  const linhas = ordem.map((p, pos) => {
    G.jogadores[p].moedas += moedas[p];
    return { jogador: p, posicao: pos + 1, partes: [`+${plural(moedas[p], 'moeda', 'moedas')} coletadas`] };
  });
  await io.resultado({ tipo: 'moedas', titulo: 'VS — moedas coletadas', ordem, linhas });
}

async function casaTudoVale(G, io, rng, i) {
  const opcoes = R.sortearVarios(R.IDS_DE_MINIJOGOS_PADRAO, R.OPCOES_DE_MINIJOGO, rng);
  const escolhido = await io.perguntar({ tipo: 'escolherMinijogo', jogador: i, opcoes, motivo: 'tudoVale' });
  const id = opcoes.includes(escolhido) ? escolhido : R.sortear(opcoes, rng);
  const res = await rodarMinijogo(G, io, { id, categoria: 'tudoVale', origem: 'tudoVale', escolheu: i });
  const ordem = R.ordemDoResultado(res, rng);
  const linhas = [];
  ordem.forEach((p, pos) => {
    const j = G.jogadores[p];
    const partes = [];
    if (pos === 0) { j.trofeus += R.TUDO_VALE.ganha[0]; partes.push('+2 troféus'); }
    else if (pos === 1) { j.trofeus += R.TUDO_VALE.ganha[1]; partes.push('+1 troféu'); }
    else if (pos === 2) {
      const perde = Math.min(R.TUDO_VALE.perdeMoedas3, j.moedas);
      j.moedas -= perde;
      partes.push(`-${plural(perde, 'moeda', 'moedas')}`);
    } else if (j.trofeus > 0) {
      j.trofeus -= R.TUDO_VALE.perdeTrofeu4;
      partes.push('-1 troféu');
    } else {
      const perde = j.moedas;
      j.moedas = 0;
      partes.push(`sem troféu: perde todas as moedas (-${perde})`);
    }
    linhas.push({ jogador: p, posicao: pos + 1, partes });
  });
  await io.resultado({ tipo: 'tudoVale', titulo: 'VS Tudo Vale', ordem, linhas });
}

async function lojaEspecial(G, io, rng, i) {
  const j = G.jogadores[i];
  const minimo = Math.min(...R.ITENS_ESPECIAIS.map((x) => x.preco));
  if (j.moedas < minimo) {
    await dizer(G, io, `${nome(G, i)} chegou à loja especial, mas não tem moedas suficientes.`, { jogador: i, ms: 1200 });
    return;
  }
  const id = await io.perguntar({ tipo: 'loja', jogador: i, loja: 'especial', nomeLoja: 'Loja especial', itens: R.ITENS_ESPECIAIS, moedas: j.moedas });
  const preco = R.precoDe(R.ITENS_ESPECIAIS, id);
  if (preco === undefined || preco > j.moedas) return;
  j.moedas -= preco;
  j.itens[id]++;
  await dizer(G, io, `${nome(G, i)} comprou ${R.ITENS[id].nome} por ${preco} moedas.`, { tom: 'bom', jogador: i });
}

async function casaLadrao(G, io, rng, i) {
  const j = G.jogadores[i];
  const alvosMoedas = outros(G, i).filter((o) => o.moedas >= R.MOEDAS_ROUBO).map((o) => o.i);
  // roubar troféu: o ladrão cobra 50 moedas, então a opção só aparece para quem tem esse valor
  const alvosTrofeu = j.moedas >= R.PRECO_ROUBO_TROFEU ? outros(G, i).filter((o) => o.trofeus > 0).map((o) => o.i) : [];
  if (!alvosMoedas.length && !alvosTrofeu.length) {
    await dizer(G, io, `O ladrão não encontrou nada para roubar dos adversários de ${nome(G, i)}.`, { jogador: i });
    return;
  }
  let esc = await io.perguntar({ tipo: 'ladrao', jogador: i, alvosMoedas, alvosTrofeu, precoTrofeu: R.PRECO_ROUBO_TROFEU });
  if (esc === null) { // dispensou o ladrão
    await dizer(G, io, `${nome(G, i)} dispensou a ajuda do ladrão.`, { jogador: i });
    return;
  }
  const valido = esc && ((esc.tipo === 'moedas' && alvosMoedas.includes(esc.alvo)) || (esc.tipo === 'trofeu' && alvosTrofeu.includes(esc.alvo)));
  if (!valido) esc = alvosMoedas.length ? { tipo: 'moedas', alvo: alvosMoedas[0] } : { tipo: 'trofeu', alvo: alvosTrofeu[0] };
  const vitima = G.jogadores[esc.alvo];
  if (esc.tipo === 'moedas') {
    vitima.moedas -= R.MOEDAS_ROUBO;
    j.moedas += R.MOEDAS_ROUBO;
    await dizer(G, io, `${nome(G, i)} roubou 10 moedas de ${nome(G, esc.alvo)} com a ajuda do ladrão!`, { tom: 'bom', jogador: i });
  } else {
    j.moedas -= R.PRECO_ROUBO_TROFEU; // pago ao ladrão
    vitima.trofeus -= 1;
    j.trofeus += 1;
    await dizer(G, io, `${nome(G, i)} roubou um troféu de ${nome(G, esc.alvo)}, pagando ${R.PRECO_ROUBO_TROFEU} moedas ao ladrão!`, { tom: 'bom', jogador: i });
  }
}

/** Efeito da casa em que o jogador PAROU. */
async function resolverCasa(G, io, rng, i) {
  const j = G.jogadores[i];
  const casa = NO[j.pos];
  switch (casa.tipo) {
    case 'azul':
      j.moedas += R.VALOR_AZUL;
      await dizer(G, io, `${nome(G, i)} ganhou 3 moedas.`, { tom: 'bom', jogador: i, ms: 900 });
      break;
    case 'vermelho': {
      const perde = Math.min(R.VALOR_VERMELHO, j.moedas);
      j.moedas -= perde;
      await dizer(G, io, `${nome(G, i)} perdeu ${plural(perde, 'moeda', 'moedas')}.`, { tom: 'ruim', jogador: i, ms: 900 });
      break;
    }
    case 'azulEvento': await eventoAzul(G, io, rng, i); break;
    case 'vermelhoEvento': await eventoVermelho(G, io, rng, i); break;
    case 'magilux': await eventoMagilux(G, io, rng, i); break;
    case 'vs': await casaVS(G, io, rng, i); break;
    case 'tudoVale': await casaTudoVale(G, io, rng, i); break;
    case 'lojaEspecial': await lojaEspecial(G, io, rng, i); break;
    case 'ladrao': await casaLadrao(G, io, rng, i); break;
    default: break; // início e troféu: nada além do que já aconteceu
  }
  io.atualizar();
}

/* ───────────── Lojas e troféu (ao PASSAR) ───────────── */
async function visitarLojaComum(G, io, i, loja) {
  const j = G.jogadores[i];
  const minimo = Math.min(...R.ITENS_COMUNS.map((x) => x.preco));
  if (j.moedas < minimo) {
    await dizer(G, io, `${nome(G, i)} passou pela ${loja.nome.toLowerCase()}, mas não tem moedas.`, { jogador: i, ms: 700 });
    return;
  }
  const id = await io.perguntar({
    tipo: 'loja', jogador: i, loja: 'comum', nomeLoja: loja.nome, lojaPos: { x: loja.x, y: loja.y }, itens: R.ITENS_COMUNS, moedas: j.moedas,
  });
  const preco = R.precoDe(R.ITENS_COMUNS, id);
  if (preco === undefined || preco > j.moedas) return;
  j.moedas -= preco;
  j.itens[id]++;
  await dizer(G, io, `${nome(G, i)} comprou ${R.ITENS[id].nome} por ${preco} moedas.`, { tom: 'bom', jogador: i });
}

async function visitarTrofeu(G, io, i) {
  const j = G.jogadores[i];
  const max = R.maxTrofeusCompraveis(j.moedas, G.turno, G.config.turnos);
  if (max <= 0) return; // sem 20 moedas: só passa direto
  let qtd = await io.perguntar({
    tipo: 'trofeu', jogador: i, max, preco: R.PRECO_TROFEU, final: R.ehTurnoFinal(G.turno, G.config.turnos),
  });
  qtd = Math.max(0, Math.min(max, Math.floor(Number(qtd) || 0)));
  if (qtd === 0) return;
  j.moedas -= qtd * R.PRECO_TROFEU;
  j.trofeus += qtd;
  await dizer(G, io, `${nome(G, i)} comprou ${plural(qtd, 'troféu', 'troféus')} por ${qtd * R.PRECO_TROFEU} moedas!`, { tom: 'bom', jogador: i });
}

/* ───────────── Movimento ───────────── */
async function andar(G, io, i, passos) {
  const j = G.jogadores[i];
  let restantes = passos;
  while (restantes > 0) {
    const de = j.pos;
    const saida = opcoesDeSaida(de);
    const alternativa = saida.ponte !== null ? saida.ponte : saida.desvio; // ponte, ou o desvio da casa 0
    let para = saida.reto;
    if (para === null) {
      para = alternativa; // casa 24: não há como seguir reto, só resta a ponte
    } else if (alternativa !== null) {
      const cruzar = await io.perguntar({ tipo: 'ponte', jogador: i, de, reto: saida.reto, ponte: alternativa, desvio: saida.ponte === null, restantes });
      if (cruzar) para = alternativa;
    }
    j.pos = para;
    restantes--;
    io.atualizar();
    await io.passo(i, para);
    const loja = lojaEntre(de, para);
    if (loja) await visitarLojaComum(G, io, i, loja);
    if (para === CASA_TROFEU) await visitarTrofeu(G, io, i);
  }
}

/* ───────────── Turno de um jogador ───────────── */
function trocarLugar(G, a, b) {
  const t = G.jogadores[a].pos;
  G.jogadores[a].pos = G.jogadores[b].pos;
  G.jogadores[b].pos = t;
}

async function preJogada(G, io, rng, i) {
  const j = G.jogadores[i];
  const jogada = { dado: null, numeros: [], bonus: 0 };
  for (let guarda = 0; guarda < 100; guarda++) {
    const acao = await io.perguntar({ tipo: 'acaoTurno', jogador: i, dadoAtivo: jogada.dado, bonus: jogada.bonus, numeros: jogada.numeros });
    if (!acao || acao.tipo !== 'item') break;
    const id = acao.item;
    const item = R.ITENS[id];
    if (!item || !(j.itens[id] > 0)) continue;
    if (item.tipo === 'dado' && jogada.dado) continue; // no máximo um item de dado por rodada

    if (id === 'trevo') {
      j.itens.trevo--;
      jogada.bonus += R.BONUS_TREVO;
      await dizer(G, io, `${nome(G, i)} usou o Trevo: +5 no dado.`, { tom: 'bom', jogador: i, ms: 800 });
    } else if (item.tipo === 'dado') {
      if (id === 'dadoPersonalizado' || id === 'dadoDuploPersonalizado') {
        const quantidade = id === 'dadoPersonalizado' ? 1 : 2;
        let nums = await io.perguntar({ tipo: 'escolherNumeros', jogador: i, quantidade, bonus: jogada.bonus, min: R.NUMERO_PERSONALIZADO.min, max: R.NUMERO_PERSONALIZADO.max });
        if (!Array.isArray(nums) || nums.length !== quantidade) continue; // cancelou: não gasta o item
        nums = nums.map((n) => Math.max(R.NUMERO_PERSONALIZADO.min, Math.min(R.NUMERO_PERSONALIZADO.max, Math.floor(Number(n) || 1))));
        jogada.numeros = nums;
      }
      j.itens[id]--;
      jogada.dado = id;
      await dizer(G, io, `${nome(G, i)} vai jogar com: ${R.ITENS[id].nome}.`, { jogador: i, ms: 800 });
    } else if (id === 'teletransporte') {
      const alvo = R.sortear(outros(G, i), rng);
      j.itens[id]--;
      trocarLugar(G, i, alvo.i);
      await dizer(G, io, `${nome(G, i)} usou o Teletransporte e trocou de lugar com ${nome(G, alvo.i)}!`, { tom: 'evento', jogador: i });
    } else if (id === 'teletransporteEspecial') {
      const opcoes = outros(G, i).map((o) => o.i);
      const alvo = await io.perguntar({ tipo: 'escolherAlvo', jogador: i, opcoes, motivo: 'teletransporte' });
      if (!opcoes.includes(alvo)) continue;
      j.itens[id]--;
      trocarLugar(G, i, alvo);
      await dizer(G, io, `${nome(G, i)} trocou de lugar com ${nome(G, alvo)} (Teletransporte especial)!`, { tom: 'evento', jogador: i });
    } else if (id === 'teletransporteTrofeu') {
      j.itens[id]--;
      j.pos = CASA_ANTES_TROFEU;
      await dizer(G, io, `${nome(G, i)} se teletransportou para perto do troféu!`, { tom: 'evento', jogador: i });
    }
    io.atualizar();
  }
  return jogada;
}

function lancar(jogada, rng) {
  const d10 = () => 1 + Math.floor(rng() * R.DADO_MAX); // dado de 1 a 10
  let faces;
  if (jogada.dado === 'dadoDuplo') faces = [d10(), d10()];
  else if (jogada.dado === 'dadoTriplo') faces = [d10(), d10(), d10()];
  else if (jogada.dado === 'dadoPersonalizado' || jogada.dado === 'dadoDuploPersonalizado') faces = jogada.numeros.slice();
  else faces = [d10()];
  const soma = faces.reduce((a, b) => a + b, 0);
  return { faces, soma, bonus: jogada.bonus, total: soma + jogada.bonus, dado: jogada.dado };
}

async function vezDoJogador(G, io, rng, i) {
  G.fase = 'turno';
  G.ativo = i;
  io.atualizar();
  await dizer(G, io, `Vez de ${nome(G, i)}.`, { jogador: i, ms: 700 });
  const jogada = await preJogada(G, io, rng, i);
  const r = lancar(jogada, rng);
  await io.dado({ jogador: i, ...r });
  await dizer(G, io, `${nome(G, i)} andou ${plural(r.total, 'casa', 'casas')}.`, { jogador: i, ms: 500 });
  await andar(G, io, i, r.total);
  await resolverCasa(G, io, rng, i);
}

/* ───────────── Partida completa ───────────── */
export async function executarPartida(config, io, rng = Math.random) {
  const G = novoEstado(config);
  io.estado(G);
  try {
    // 1) minijogo inicial aleatório: premiações padrão e ordem dos jogadores
    const inicial = R.sortear(R.IDS_DE_MINIJOGOS_PADRAO, rng);
    let res = await rodarMinijogo(G, io, { id: inicial, categoria: 'padrao', origem: 'inicio', inicial: true });
    let ordem = await premiosPadrao(G, io, rng, res, 'Minijogo inicial');
    G.ordem = ordem.slice(); // a ordem fica fixa durante toda a partida
    await dizer(G, io, `Ordem de jogada: ${G.ordem.map((p) => nome(G, p)).join(' → ')}.`, { ms: 1800 });

    // 2) turnos
    for (let turno = 1; turno <= config.turnos; turno++) {
      G.turno = turno;
      io.atualizar();
      await dizer(G, io, turno === config.turnos ? `Turno ${turno} de ${config.turnos} — o último!` : `Turno ${turno} de ${config.turnos}.`, { ms: 900 });
      for (const i of G.ordem) await vezDoJogador(G, io, rng, i);

      // depois do turno, o 3º colocado do minijogo anterior escolhe o próximo (se ainda houver turno)
      if (turno < config.turnos) {
        const terceiro = ordem[2];
        const opcoes = R.sortearVarios(R.IDS_DE_MINIJOGOS_PADRAO, R.OPCOES_DE_MINIJOGO, rng);
        const escolhido = await io.perguntar({ tipo: 'escolherMinijogo', jogador: terceiro, opcoes, motivo: 'proximo' });
        const id = opcoes.includes(escolhido) ? escolhido : R.sortear(opcoes, rng);
        res = await rodarMinijogo(G, io, { id, categoria: 'padrao', origem: 'turno', escolheu: terceiro });
        ordem = await premiosPadrao(G, io, rng, res, `Minijogo após o turno ${turno}`);
      }
    }

    // 3) fim: mais troféus vence; empate decidido por moedas
    G.fase = 'fim';
    G.ativo = null;
    G.encerrada = true;
    G.classificacao = R.classificar(G.jogadores);
    io.atualizar();
    await io.fim(G);
    return G;
  } catch (e) {
    if (e instanceof Cancelado) return null;
    throw e;
  }
}

export { LOJAS_COMUNS };

/** Funções internas expostas apenas para os testes automáticos (motor.test.js). */
export const internos = {
  andar, resolverCasa, visitarTrofeu, visitarLojaComum, premiosPadrao, casaVS, casaTudoVale, casaLadrao,
  lojaEspecial, eventoAzul, eventoVermelho, eventoMagilux, preJogada, lancar, vezDoJogador,
};
