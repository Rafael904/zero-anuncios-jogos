/**
 * BATALHA MOEDAS — minigame de reflexo em React (100% front-end)
 *
 * O painel do meio sorteia moeda, pilha de moedas ou bomba e troca de imagem a cada 3 segundos.
 * Depois de um tempo aleatório ele PARA. Quem apertar o botão primeiro, depois que parou, pega o que está no painel:
 *   moeda = +1  |  pilha de moedas = +5  |  bomba = -3 (o placar não fica abaixo de 0)
 * Apertar antes de o painel parar é "queimar a largada": o jogador fica de fora daquela rodada.
 * São 5 rodadas; vence quem terminar com mais moedas.
 * Cada jogador tem o botão da sua cor no painel: azul = Jogador 1, vermelho = 2, laranja = 3, roxo = 4.
 * Os humanos escolhidos no menu da categoria jogam; as vagas que sobrarem viram bots.
 *
 * Props (todas opcionais):
 *   humanos  – quantidade de jogadores humanos (1 a 4), escolhida antes de abrir o minigame.
 *   sprites  – 4 imagens (Jogador1.png a Jogador4.png, nessa ordem), usadas no placar.
 *   onFinish – chamada quando o jogo acaba: { vencedor, indice, bot, empate, vencedores, rodadas, ranking }
 *   onExit   – chamada pelo botão "Menu" / "Sair" (volta para a escolha de minigames).
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import './style.css';
import cenario from './cenário.png';
import imgMoeda from '../../../itens/moeda.png';
import imgMoedas from '../../../itens/moedas.png';
import imgBomba from '../../../itens/bomba.png';

/* @logica */
/* ───────────── Configuração (ajuste à vontade) ───────────── */
const RODADAS = 5;       // quantas vezes o painel sorteia
const CONTAGEM = 3;      // segundos antes da 1ª rodada
const TROCA = 3;         // o painel troca de imagem a cada 3 segundos
const PARADA_MIN = 4;    // o painel para depois de um tempo aleatório entre PARADA_MIN e PARADA_MAX segundos
const PARADA_MAX = 10;
const JANELA = 3;        // segundos que os jogadores têm para apertar depois que o painel para
const REVELA = 2.4;      // segundos mostrando o resultado da rodada

const VALOR = { moeda: 2, moedas: 5, bomba: -3 };
const ITENS = ['moeda', 'moedas', 'bomba'];
const NOME_ITEM = { moeda: 'a moeda', moedas: 'a pilha de moedas', bomba: 'a bomba' };

const PERSONAGENS = [
  { nome: 'Jogador 1', cor: '#18b7ff' }, // botão azul
  { nome: 'Jogador 2', cor: '#ff4d4d' }, // botão vermelho
  { nome: 'Jogador 3', cor: '#ffb020' }, // botão laranja
  { nome: 'Jogador 4', cor: '#a66bff' }, // botão roxo
];

// Onde está o botão de cada jogador na imagem do cenário (px da imagem, que tem 2000 × 1414)
const LARGURA = 2000;
const ALTURA = 1414;
const BOTOES = [{ x: 1331, y: 967 }, { x: 812, y: 450 }, { x: 800, y: 975 }, { x: 1326, y: 451 }];
const JANELA_PAINEL = { x: 1061, y: 715 }; // centro da janela branca onde aparece a imagem

/* Teclas: uma por jogador, nos cantos do teclado como os botões estão nos cantos do painel */
const TECLAS = { KeyM: 0, KeyQ: 1, KeyZ: 2, KeyP: 3 };
const ROTULOS = ['M', 'Q', 'Z', 'P'];

// Com 1 jogador, ele também pode usar ESPAÇO ou ENTER (e tocar em qualquer lugar do painel)
function mapaTeclas(n) {
  const mapa = {};
  Object.entries(TECLAS).forEach(([k, i]) => { if (i < n) mapa[k] = i; });
  if (n === 1) { mapa.Space = 0; mapa.Enter = 0; mapa.NumpadEnter = 0; }
  return mapa;
}

/* ───────────── Partida ───────────── */
const rnd = (a, b) => a + Math.random() * (b - a);
const sortearItem = (exceto) => {
  const opcoes = ITENS.filter((x) => x !== exceto);
  return opcoes[Math.floor(Math.random() * opcoes.length)];
};

function criarPartida(humanos) {
  return {
    humanos, fase: 'contagem', espera: CONTAGEM, contagem: CONTAGEM, fim: false,
    rodada: 0, t: 0, tTroca: 0, item: null, trocas: 0, proxTroca: TROCA, parada: 0,
    quem: null, msg: '', tipoMsg: '',
    jogadores: [0, 1, 2, 3].map((i) => ({
      i, bot: i >= humanos, pontos: 0, queimou: false, ganhou: 0, ia: null,
      reflexo: 0.4 + Math.random() * 0.35, // bots: reflexo mais rápido ou mais lento (segundos)
    })),
  };
}

function iniciarRodada(g) {
  g.rodada += 1;
  g.fase = 'girando';
  g.t = 0;
  g.tTroca = 0;
  g.trocas = 0;
  g.proxTroca = TROCA;
  g.parada = rnd(PARADA_MIN, PARADA_MAX);
  g.item = sortearItem(null);
  g.quem = null;
  g.msg = '';
  g.tipoMsg = '';
  g.jogadores.forEach((p) => { p.queimou = false; p.ganhou = 0; p.ia = null; });
}

function pegar(g, i) {
  const p = g.jogadores[i];
  const valor = VALOR[g.item];
  g.quem = i;
  if (valor > 0) {
    p.pontos += valor;
    p.ganhou = valor;
    g.msg = `${PERSONAGENS[i].nome} pegou ${NOME_ITEM[g.item]}! +${valor}`;
    g.tipoMsg = 'bom';
  } else {
    const perda = Math.min(p.pontos, -valor);
    p.pontos -= perda;
    p.ganhou = -perda;
    g.msg = perda > 0 ? `${PERSONAGENS[i].nome} apertou na bomba! -${perda}` : `${PERSONAGENS[i].nome} apertou na bomba! (sem moedas para perder)`;
    g.tipoMsg = 'ruim';
  }
  g.fase = 'resultado';
  g.t = 0;
}

// Aperto do botão de um jogador. Antes de o painel parar = "queimou a largada". Devolve true se algo mudou.
function apertar(g, i) {
  const p = g && g.jogadores[i];
  if (!p || g.fim) return false;
  if (g.fase === 'girando') {
    if (p.queimou) return false;
    p.queimou = true;
    return true;
  }
  if (g.fase === 'aperte' && g.quem === null && !p.queimou) {
    pegar(g, i);
    return true;
  }
  return false;
}

// Avança o jogo por dt segundos. A tela é redesenhada a cada quadro, então sempre devolve true.
function avancar(g, dt) {
  if (g.fim) return false;
  if (g.fase === 'contagem') {
    g.espera -= dt;
    g.contagem = Math.max(0, Math.ceil(g.espera));
    if (g.espera <= 0) iniciarRodada(g);
    return true;
  }
  g.t += dt;
  g.tTroca += dt;
  if (g.fase === 'girando') {
    if (g.t >= g.parada) { // o painel parou!
      g.fase = 'aperte';
      g.t = 0;
      g.jogadores.forEach((p) => {
        if (p.bot) p.ia = { t: p.reflexo + Math.random() * 0.35, aperta: g.item === 'bomba' ? Math.random() < 0.07 : Math.random() < 0.95 };
      });
    } else if (g.t >= g.proxTroca) {
      g.item = sortearItem(g.item);
      g.trocas += 1;
      g.proxTroca += TROCA;
      g.tTroca = 0;
    }
  } else if (g.fase === 'aperte') {
    for (const p of g.jogadores) {
      if (g.fase === 'aperte' && p.bot && !p.queimou && p.ia && p.ia.aperta && g.t >= p.ia.t) apertar(g, p.i);
    }
    if (g.fase === 'aperte' && g.t >= JANELA) { // ninguém apertou
      g.msg = g.item === 'bomba' ? 'Boa! Ninguém caiu na bomba.' : 'Ninguém apertou a tempo.';
      g.tipoMsg = 'neutro';
      g.fase = 'resultado';
      g.t = 0;
    }
  } else if (g.fase === 'resultado' && g.t >= REVELA) {
    if (g.rodada >= RODADAS) { g.fim = true; g.fase = 'fim'; } else iniciarRodada(g);
  }
  return true;
}

function resultado(g) {
  const ranking = g.jogadores
    .map((p) => ({ indice: p.i, nome: PERSONAGENS[p.i].nome, bot: p.bot, pontos: p.pontos }))
    .sort((a, b) => b.pontos - a.pontos || a.indice - b.indice);
  ranking.forEach((r) => { r.posicao = 1 + ranking.filter((o) => o.pontos > r.pontos).length; });
  const vencedores = ranking.filter((r) => r.pontos === ranking[0].pontos);
  return {
    vencedor: vencedores.map((v) => v.nome).join(' e '),
    indice: vencedores[0].indice,
    bot: vencedores[0].bot,
    empate: vencedores.length > 1,
    vencedores: vencedores.map((v) => v.indice),
    rodadas: RODADAS,
    ranking,
  };
}
/* @fim-logica */

/* ───────────── Imagens: remove o fundo ligado às bordas e recorta ───────────── */
// Serve para fundo transparente, branco ou o "quadriculado" que vem desenhado em alguns PNGs.
function prepararImagem(src, limite = 235, maxLado = 128) {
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

// urls = personagens (placar); itens = moeda, pilha e bomba já recortadas
function useImagens(sprites) {
  const [urls, setUrls] = useState([]);
  const [itens, setItens] = useState({});
  const chave = sprites.join('|');
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [m, p, b] = await Promise.all([imgMoeda, imgMoedas, imgBomba].map((s) => prepararImagem(s, 222, 256)));
      if (vivo) setItens({ moeda: m, moedas: p, bomba: b });
      const u = await Promise.all(sprites.slice(0, 4).map((s) => prepararImagem(s)));
      if (vivo) setUrls(u);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return [urls, itens];
}

/* ───────────── Interface ───────────── */
const pct = (v, total) => `${(v / total) * 100}%`;
const formatarPontos = (n) => `${n > 0 ? '+' : ''}${n}`;

function Avatar({ img, p, className = '' }) {
  return img ? (
    <img className={`bm-avatar ${className}`} src={img} alt="" draggable={false} />
  ) : (
    <span className={`bm-avatar bm-avatar--vazio ${className}`} style={{ background: p.cor }}>{p.nome.slice(-1)}</span>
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
    <div className="bm-fim" role="dialog" aria-modal="true" aria-label="Fim do jogo">
      <div className="bm-card-grande" style={{ '--cor': p.cor }}>
        <Avatar img={urls[v.indice]} p={p} />
        <h2 className="bm-titulo">{titulo}</h2>
        <p className="bm-sub">{v.pontos} {v.pontos === 1 ? 'moeda' : 'moedas'} em {RODADAS} rodadas</p>
        <ol className="bm-rank">
          {r.ranking.map((x) => (
            <li key={x.indice} style={{ '--cor': PERSONAGENS[x.indice].cor }}>
              <b>{x.posicao}º</b>
              <Avatar img={urls[x.indice]} p={PERSONAGENS[x.indice]} />
              <span>{x.nome}{x.bot ? ' (bot)' : ''}</span>
              <small>{x.pontos} {x.pontos === 1 ? 'moeda' : 'moedas'}</small>
            </li>
          ))}
        </ol>
        <div className="bm-acoes">
          <button type="button" className="bm-btn bm-btn--jogar" onClick={onDeNovo}>Jogar de novo</button>
          <button type="button" className="bm-btn" onClick={onMenu}>Menu</button>
        </div>
        {onExit && <button type="button" className="bm-link" onClick={onExit}>← Sair do minigame</button>}
      </div>
    </div>
  );
}

export default function BatalhaMoedas({ sprites = [], humanos: humanosEscolhidos, onFinish, onExit }) {
  // A quantidade de humanos vem do menu da categoria; sem ela, joga 1 humano contra 3 bots.
  const n = [1, 2, 3, 4].includes(Number(humanosEscolhidos)) ? Number(humanosEscolhidos) : 1;
  const [fase, setFase] = useState('jogando'); // jogando | fim
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const jogo = useRef(null); // estado do jogo (muda a cada quadro, por isso fica fora do useState)
  if (!jogo.current) jogo.current = criarPartida(n);
  const aoFinalizar = useRef(onFinish);
  aoFinalizar.current = onFinish;
  const [urls, itens] = useImagens(sprites);

  const iniciar = () => {
    jogo.current = criarPartida(n);
    setFase('jogando');
  };
  const voltar = () => { if (onExit) onExit(); else iniciar(); };
  const apertarJogador = (i) => { if (apertar(jogo.current, i)) redesenhar(); };

  // Laço principal: contagem, troca de imagem, parada do painel, bots e fim do jogo
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    let raf;
    let ultimo = performance.now();
    const quadro = (agora) => {
      const g = jogo.current;
      const dt = Math.min(0.1, (agora - ultimo) / 1000);
      ultimo = agora;
      if (avancar(g, dt)) redesenhar();
      if (g.fim) {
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
      const i = mapa[e.code];
      if (i === undefined) return;
      e.preventDefault();
      if (!e.repeat) apertarJogador(i);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const g = jogo.current;
  const parado = g.fase === 'aperte' || g.fase === 'resultado' || g.fase === 'fim';
  let aviso = 'Prepare-se!';
  let tipo = '';
  if (g.fase === 'girando') aviso = 'O painel está girando… espere ele parar! (apertar agora queima a largada)';
  else if (g.fase === 'aperte') {
    aviso = g.item === 'bomba' ? 'É uma BOMBA! Não aperte!' : `Aperte já! ${g.item === 'moedas' ? 'Pilha de moedas: +5' : 'Moeda: +1'}`;
    tipo = g.item === 'bomba' ? 'ruim' : 'bom';
  } else if (g.fase === 'resultado') { aviso = g.msg; tipo = g.tipoMsg; }
  return (
    <div className="bm">
      <div className="bm-jogo">
        <header className="bm-hud">
          <button type="button" className="bm-btn bm-btn--mini" onClick={voltar}>Menu</button>
          <span className="bm-rodada">Rodada {Math.max(1, g.rodada)}/{RODADAS}</span>
          <div className="bm-placar">
            {g.jogadores.map((p) => (
              <div key={p.i} className="bm-card" style={{ '--cor': PERSONAGENS[p.i].cor }}>
                <Avatar img={urls[p.i]} p={PERSONAGENS[p.i]} />
                <b className="bm-quem">{p.bot ? 'Bot' : `J${p.i + 1}`}</b>
                <span key={p.pontos} className="bm-pontos">{p.pontos}</span>
                <small className={`bm-status${p.queimou ? ' queimou' : ''}${p.ganhou > 0 ? ' bom' : ''}${p.ganhou < 0 ? ' ruim' : ''}`}>
                  {p.queimou ? 'queimou!' : (g.fase === 'resultado' && g.quem === p.i ? formatarPontos(p.ganhou) : '')}
                </small>
              </div>
            ))}
          </div>
        </header>

        <div className="bm-palco" style={{ backgroundImage: `url(${cenario})` }}>
          <div className={`bm-janela ${g.fase}${g.item === 'bomba' && parado ? ' bomba' : ''}`} style={{ left: pct(JANELA_PAINEL.x, LARGURA), top: pct(JANELA_PAINEL.y, ALTURA) }}>
            {g.item && itens[g.item] && (
              <img key={`${g.rodada}-${g.trocas}-${g.fase === 'girando' ? 'g' : 'p'}`} className="bm-item" src={itens[g.item]} alt={g.item} draggable={false} />
            )}
          </div>

          {g.jogadores.map((p) => (
            <div
              key={p.i}
              className={`bm-botao${p.queimou ? ' queimou' : ''}${g.quem === p.i ? ' pegou' : ''}`}
              style={{ left: pct(BOTOES[p.i].x, LARGURA), top: pct(BOTOES[p.i].y, ALTURA), '--cor': PERSONAGENS[p.i].cor }}
            >
              <span className="bm-botao__id">J{p.i + 1}</span>
              {!p.bot && <kbd className="bm-botao__tecla">{ROTULOS[p.i]}</kbd>}
            </div>
          ))}

          {n === 1 ? (
            <button type="button" tabIndex={-1} className="bm-zona bm-zona--tudo" aria-label="Apertar o botão" onPointerDown={(e) => { e.preventDefault(); apertarJogador(0); }} />
          ) : g.jogadores.filter((p) => !p.bot).map((p) => (
            <button
              key={p.i}
              type="button"
              tabIndex={-1}
              className={`bm-zona bm-zona--j${p.i + 1}`}
              aria-label={`Botão do ${PERSONAGENS[p.i].nome}`}
              onPointerDown={(e) => { e.preventDefault(); apertarJogador(p.i); }}
            />
          ))}

          {g.fase === 'contagem' && <div key={g.contagem} className="bm-grande">{g.contagem}</div>}
          {g.fase === 'aperte' && g.t < 0.7 && <div className="bm-grande bm-grande--ja">Já!</div>}
        </div>

        <p className={`bm-aviso ${tipo}`} aria-live="polite">{aviso}</p>
        {g.fase === 'aperte' && (
          <div className="bm-barra" aria-hidden="true"><i style={{ width: `${Math.max(0, 1 - g.t / JANELA) * 100}%` }} /></div>
        )}
        <p className="bm-dica">
          {n === 1 ? 'Toque no painel, ou use ESPAÇO / ENTER / M, para apertar.' : `Cada um aperta o botão da sua cor: ${g.jogadores.filter((p) => !p.bot).map((p) => `J${p.i + 1} = ${ROTULOS[p.i]}`).join(' · ')} (ou toque no seu canto).`}
        </p>
      </div>

      {fase === 'fim' && (
        <Fim g={g} urls={urls} onDeNovo={iniciar} onMenu={voltar} onExit={onExit} />
      )}
    </div>
  );
}
