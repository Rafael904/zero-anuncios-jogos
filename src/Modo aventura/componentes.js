/**
 * COMPONENTES VISUAIS DO MODO AVENTURA
 * (tudo o que aparece na tela; as regras ficam em motor.js e regras.js)
 */
import { useEffect, useRef, useState } from 'react';
import mapaImg from './MapaFloresta.png';
import moedaImg from '../itens/moeda.png';
import dadoImg from './Itens/dado.png';
import dadoDuploImg from './Itens/dadoDuplo.png';
import dadoTriploImg from './Itens/dadoTriplo.png';
import dadoPersonalizadoImg from './Itens/dadoPersonalizado.png';
import dadoDuploPersonalizadoImg from './Itens/dadoDuploPersonalizado.png';
import teletransporteImg from './Itens/teletransporte.png';
import teletransporteEspecialImg from './Itens/teletransporteEspecial.png';
import teletransporteTrofeuImg from './Itens/teletransporteDoTroféu.png';
import trevoImg from './Itens/trevovo.png';
import { LARGURA, ALTURA, NO, LOJA_ESPECIAL, CASA_TROFEU } from './mapa';
import * as R from './regras';
import { MINIJOGOS } from './minijogos';

export const CORES = ['#18b7ff', '#ff4d4d', '#ffb020', '#a66bff'];
export const ICONES = {
  dado: dadoImg,
  trevo: trevoImg,
  dadoDuplo: dadoDuploImg,
  dadoTriplo: dadoTriploImg,
  dadoPersonalizado: dadoPersonalizadoImg,
  dadoDuploPersonalizado: dadoDuploPersonalizadoImg,
  teletransporte: teletransporteImg,
  teletransporteEspecial: teletransporteEspecialImg,
  teletransporteTrofeu: teletransporteTrofeuImg,
};

// Ampliação de cada ícone (as imagens são 100×100, mas alguns itens ocupam só uma parte pequena dela)
const ESCALA_ICONE = {
  dado: 1, trevo: 1.2, dadoDuplo: 1.7, dadoTriplo: 1.6, dadoPersonalizado: 2.6, dadoDuploPersonalizado: 2.6,
  teletransporte: 1, teletransporteEspecial: 1, teletransporteTrofeu: 1,
};
/** Ícone num quadradinho claro (alguns ícones são pretos ou dourados e sumiriam no fundo escuro). */
export function Icone({ id, t = 30, titulo = '' }) {
  return (
    <span className="av-icone" style={{ width: t, height: t }} title={titulo} aria-hidden="true">
      <img src={ICONES[id]} alt="" draggable={false} style={{ transform: `scale(${ESCALA_ICONE[id] || 1})` }} />
    </span>
  );
}

const pct = (x, y) => ({ left: `${(x / LARGURA) * 100}%`, top: `${(y / ALTURA) * 100}%` });
const nomeJ = (G, i) => R.nomeDoJogador(G.jogadores[i]);

/* ───────────── pequenos pedaços ───────────── */
export function Moedas({ n }) {
  return <span className="av-moedas"><img src={moedaImg} alt="" />{n}</span>;
}
export function Trofeus({ n }) {
  return <span className="av-trofeus"><span aria-hidden="true">🏆</span>{n}</span>;
}
function Sprite({ sprites, i, className = '' }) {
  return <img className={`av-sprite ${className}`} src={sprites[i]} alt="" draggable={false} style={{ '--cor': CORES[i] }} />;
}

/* ───────────── Mapa com peões ───────────── */
export function Mapa({ G, sprites, prompt, onResp }) {
  // peões na mesma casa ficam um pouco afastados
  const porCasa = {};
  G.jogadores.forEach((j) => { (porCasa[j.pos] = porCasa[j.pos] || []).push(j.i); });
  const deslocamentos = [[-16, -2], [16, -2], [-8, 10], [8, 10]];

  const p = prompt && prompt.p;
  return (
    <div className="av-mapa" style={{ aspectRatio: `${LARGURA} / ${ALTURA}` }}>
      <img className="av-mapa__img" src={mapaImg} alt="Mapa da floresta" draggable={false} />

      {p && p.tipo === 'loja' && (
        <span className="av-brilho" style={pct(p.loja === 'especial' ? LOJA_ESPECIAL.x : p.lojaPos.x, p.loja === 'especial' ? LOJA_ESPECIAL.y : p.lojaPos.y)} />
      )}
      {p && p.tipo === 'trofeu' && <span className="av-brilho" style={pct(NO[CASA_TROFEU].x, NO[CASA_TROFEU].y)} />}

      {p && p.tipo === 'ponte' && (
        <>
          <button type="button" className="av-alvo" style={pct(NO[p.reto].x, NO[p.reto].y)} onClick={() => onResp(false)}>{p.desvio ? 'Esquerda' : 'Reto'}</button>
          <button type="button" className="av-alvo av-alvo--ponte" style={pct(NO[p.ponte].x, NO[p.ponte].y)} onClick={() => onResp(true)}>{p.desvio ? 'Direita' : 'Ponte'}</button>
        </>
      )}

      {G.jogadores.map((j) => {
        const grupo = porCasa[j.pos];
        const k = grupo.indexOf(j.i);
        const [dx, dy] = grupo.length > 1 ? deslocamentos[k % 4] : [0, 0];
        const c = NO[j.pos];
        return (
          <div
            key={j.i}
            className={`av-peao${G.ativo === j.i ? ' is-ativo' : ''}`}
            style={{ ...pct(c.x, c.y), '--cor': CORES[j.i], '--dx': `${dx}px`, '--dy': `${dy}px`, zIndex: G.ativo === j.i ? 20 : 10 + k }}
            title={nomeJ(G, j.i)}
          >
            <img src={sprites[j.i]} alt={nomeJ(G, j.i)} draggable={false} />
            <i>{j.i + 1}</i>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────── Placar lateral ───────────── */
export function CartaoJogador({ j, sprites, posNaOrdem, ativo }) {
  const itens = R.ORDEM_DOS_ITENS.filter((id) => j.itens[id] > 0);
  return (
    <li className={`av-cartao${ativo ? ' is-ativo' : ''}`} style={{ '--cor': CORES[j.i] }}>
      <Sprite sprites={sprites} i={j.i} />
      <div className="av-cartao__corpo">
        <div className="av-cartao__nome">
          <strong>{R.nomeDoJogador(j)}</strong>
          <small>{j.bot ? 'bot' : 'humano'}</small>
          {posNaOrdem > 0 && <em title="Ordem de jogada">{posNaOrdem}º a jogar</em>}
        </div>
        <div className="av-cartao__valores"><Moedas n={j.moedas} /><Trofeus n={j.trofeus} /></div>
        <div className="av-cartao__itens">
          {itens.length === 0 && <span className="av-vazio">sem itens</span>}
          {itens.map((id) => (
            <span key={id} className="av-chip" title={`${R.ITENS[id].nome}: ${R.ITENS[id].desc}`}>
              <Icone id={id} t={22} />×{j.itens[id]}
            </span>
          ))}
        </div>
      </div>
    </li>
  );
}

/* ───────────── Painel de decisões ───────────── */
function CabecalhoDecisao({ G, sprites, i, titulo }) {
  return (
    <div className="av-decisao__topo" style={{ '--cor': CORES[i] }}>
      <Sprite sprites={sprites} i={i} />
      <div><small>{nomeJ(G, i)}</small><h3>{titulo}</h3></div>
    </div>
  );
}

function CartaoItem({ id, preco, moedas, onClick, rotulo }) {
  const sem = preco !== undefined && preco > moedas;
  return (
    <button type="button" className="av-produto" disabled={sem} onClick={onClick} title={R.ITENS[id].desc}>
      <Icone id={id} t={40} />
      <span className="av-produto__txt"><strong>{R.ITENS[id].nome}</strong><small>{R.ITENS[id].desc}</small></span>
      {preco !== undefined ? <span className="av-preco"><img src={moedaImg} alt="" />{preco}</span> : <span className="av-preco">{rotulo || 'Pegar'}</span>}
    </button>
  );
}

function EscolherNumeros({ p, onResp }) {
  const [vals, setVals] = useState(Array(p.quantidade).fill(null));
  const nums = [];
  for (let n = p.min; n <= p.max; n++) nums.push(n);
  const pronto = vals.every((v) => v !== null);
  const soma = vals.reduce((a, b) => a + (b || 0), 0);
  return (
    <div className="av-numeros">
      {vals.map((v, k) => (
        <div key={k} className="av-numeros__linha">
          {p.quantidade > 1 && <small>Dado {k + 1}</small>}
          <div className="av-numeros__grade">
            {nums.map((n) => (
              <button key={n} type="button" className={`av-num${v === n ? ' is-on' : ''}`} onClick={() => setVals((a) => a.map((x, q) => (q === k ? n : x)))}>{n}</button>
            ))}
          </div>
        </div>
      ))}
      <div className="av-acoes">
        <button type="button" className="av-btn av-btn--sec" onClick={() => onResp(null)}>Voltar</button>
        <button type="button" className="av-btn" disabled={!pronto} onClick={() => onResp(vals)}>
          {pronto ? `Andar ${soma + (p.bonus || 0)} casas` : 'Escolha o número'}
        </button>
      </div>
    </div>
  );
}

export function PainelDecisao({ G, sprites, prompt, onResp }) {
  const p = prompt.p;
  const j = G.jogadores[p.jogador];
  const dica = G.jogadores.filter((x) => !x.bot).length > 1 ? ` — ${R.nomeDoJogador(j)}, é com você` : '';

  if (p.tipo === 'acaoTurno') {
    const lista = R.ORDEM_DOS_ITENS.filter((id) => j.itens[id] > 0);
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo={`Sua vez${dica}`} />
        <p className="av-dica">Use itens antes de jogar (só um item de dado por rodada) ou lance o dado direto.</p>
        <div className="av-itens">
          {lista.length === 0 && <span className="av-vazio">Você não tem itens.</span>}
          {lista.map((id) => (
            <button
              key={id}
              type="button"
              className="av-item"
              disabled={R.ITENS[id].tipo === 'dado' && !!p.dadoAtivo}
              onClick={() => onResp({ tipo: 'item', item: id })}
              title={R.ITENS[id].desc}
            >
              <Icone id={id} t={32} />
              <span>{R.ITENS[id].nome}</span>
              <b>×{j.itens[id]}</b>
            </button>
          ))}
        </div>
        <p className="av-ativos">
          <Icone id={p.dadoAtivo || 'dado'} t={28} />
          {p.dadoAtivo ? `${R.ITENS[p.dadoAtivo].nome}${p.numeros.length ? ` (${p.numeros.join(' + ')})` : ''}` : 'Dado normal (1 a 10)'}
          {p.bonus > 0 && <b> · Trevo +{p.bonus}</b>}
        </p>
        <button type="button" className="av-btn av-btn--grande" autoFocus onClick={() => onResp({ tipo: 'rolar' })}>🎲 Lançar dado</button>
      </div>
    );
  }

  if (p.tipo === 'escolherNumeros') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo={p.quantidade === 1 ? 'Escolha de 1 a 10' : 'Escolha dois números de 1 a 10'} />
        <EscolherNumeros p={p} onResp={onResp} />
      </div>
    );
  }

  if (p.tipo === 'escolherAlvo') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo="Trocar de lugar com quem?" />
        <div className="av-lista">
          {p.opcoes.map((o) => (
            <button key={o} type="button" className="av-alvo-jogador" style={{ '--cor': CORES[o] }} onClick={() => onResp(o)}>
              <Sprite sprites={sprites} i={o} />
              <strong>{nomeJ(G, o)}</strong>
              <small>casa {G.jogadores[o].pos}</small>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (p.tipo === 'ponte') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo={p.desvio ? 'Dois caminhos!' : 'Uma ponte no caminho!'} />
        <p className="av-dica">Você tem {p.restantes} {p.restantes === 1 ? 'casa' : 'casas'} para andar. {p.desvio ? 'Siga para a esquerda ou entre no trecho da direita (sentido horário).' : 'Atravesse a ponte (no sentido da seta) ou siga reto.'} Você também pode tocar no mapa.</p>
        <div className="av-acoes">
          <button type="button" className="av-btn av-btn--sec" onClick={() => onResp(false)}>
            {p.desvio ? '← Seguir à esquerda' : '↑ Seguir reto'}
          </button>
          <button type="button" className="av-btn" onClick={() => onResp(true)}>
            {p.desvio ? '→ Ir para a direita' : '🌉 Atravessar a ponte'}
          </button>
        </div>
      </div>
    );
  }

  if (p.tipo === 'trofeu') {
    const opcoes = [];
    for (let q = 1; q <= p.max; q++) opcoes.push(q);
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo="Você passou pelo troféu!" />
        <p className="av-dica">
          Cada troféu custa {p.preco} moedas. {p.final ? 'Nos últimos três turnos dá para comprar até dois de uma vez.' : ''} Você tem <Moedas n={j.moedas} />.
        </p>
        <div className="av-acoes av-acoes--coluna">
          {opcoes.map((q) => (
            <button key={q} type="button" className="av-btn" onClick={() => onResp(q)}>🏆 Comprar {q} por {q * p.preco} moedas</button>
          ))}
          <button type="button" className="av-btn av-btn--sec" onClick={() => onResp(0)}>Não comprar</button>
        </div>
      </div>
    );
  }

  if (p.tipo === 'loja') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo={p.nomeLoja} />
        <p className="av-dica">Você tem <Moedas n={p.moedas} />. Escolha um item para comprar.</p>
        <div className="av-lista">
          {p.itens.map((it) => <CartaoItem key={it.id} id={it.id} preco={it.preco} moedas={p.moedas} onClick={() => onResp(it.id)} />)}
        </div>
        <button type="button" className="av-btn av-btn--sec" onClick={() => onResp(null)}>Não comprar nada</button>
      </div>
    );
  }

  if (p.tipo === 'escolherItem') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo="1º lugar! Escolha seu item" />
        <div className="av-lista">
          {p.itens.map((it) => <CartaoItem key={it.id} id={it.id} onClick={() => onResp(it.id)} rotulo="Grátis" />)}
        </div>
      </div>
    );
  }

  if (p.tipo === 'escolherMinijogo') {
    const titulos = {
      proximo: 'Você ficou em 3º! Escolha o próximo minijogo',
      tudoVale: 'VS Tudo Vale! Escolha o minijogo',
      moedas: 'VS! Escolha um minijogo de moedas',
    };
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo={titulos[p.motivo] || 'Escolha o minijogo'} />
        <div className="av-lista">
          {p.opcoes.map((id) => (
            <button key={id} type="button" className="av-produto" onClick={() => onResp(id)}>
              <span className="av-produto__txt"><strong>{MINIJOGOS[id].nome}</strong><small>{MINIJOGOS[id].descricao}</small></span>
              <span className="av-preco">Jogar</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (p.tipo === 'ladrao') {
    return (
      <div className="av-decisao">
        <CabecalhoDecisao G={G} sprites={sprites} i={p.jogador} titulo="O ladrão vai ajudar você!" />
        <p className="av-dica">Roubar moedas é de graça; roubar um troféu custa {p.precoTrofeu} moedas, pagas ao ladrão. Você tem <Moedas n={j.moedas} />.</p>
        <div className="av-lista">
          {p.alvosMoedas.map((o) => (
            <button key={`m${o}`} type="button" className="av-produto" onClick={() => onResp({ tipo: 'moedas', alvo: o })}>
              <img src={moedaImg} alt="" />
              <span className="av-produto__txt"><strong>Roubar {R.MOEDAS_ROUBO} moedas</strong><small>de {nomeJ(G, o)} ({G.jogadores[o].moedas} moedas)</small></span>
            </button>
          ))}
          {p.alvosTrofeu.map((o) => (
            <button key={`t${o}`} type="button" className="av-produto" onClick={() => onResp({ tipo: 'trofeu', alvo: o })}>
              <span className="av-trofeu-icone" aria-hidden="true">🏆</span>
              <span className="av-produto__txt"><strong>Roubar um troféu</strong><small>de {nomeJ(G, o)} ({G.jogadores[o].trofeus} {G.jogadores[o].trofeus === 1 ? 'troféu' : 'troféus'})</small> por 50 moedas.</span>
            <span className="av-preco"><img src={moedaImg} alt="" />{p.precoTrofeu}</span>
            </button>
          ))}
        </div>
        <button type="button" className="av-btn av-btn--sec" onClick={() => onResp(null)}>Dispensar o ladrão</button>
      </div>
    );
  }
  return null;
}

/* ───────────── Dado ───────────── */
export function Dados({ d, vel = 1 }) {
  const rolando = !(d.dado === 'dadoPersonalizado' || d.dado === 'dadoDuploPersonalizado');
  const [mostra, setMostra] = useState(() => d.faces.map(() => 1 + Math.floor(Math.random() * R.DADO_MAX)));
  const [fim, setFim] = useState(!rolando);
  useEffect(() => {
    if (!rolando) return undefined;
    const t = setInterval(() => setMostra(d.faces.map(() => 1 + Math.floor(Math.random() * R.DADO_MAX))), 70);
    const f = setTimeout(() => { clearInterval(t); setFim(true); }, 900 * vel);
    return () => { clearInterval(t); clearTimeout(f); };
  }, [d, rolando, vel]);
  const faces = fim ? d.faces : mostra;
  return (
    <div className="av-dados" role="status" aria-live="polite" style={{ '--cor': CORES[d.jogador] }}>
      <div className="av-dados__faces">
        {faces.map((f, k) => <span key={k} className={`av-dado${fim ? ' is-fim' : ''}`}>{f}</span>)}
      </div>
      {fim && (
        <p className="av-dados__total">
          {d.bonus > 0 ? <>{d.soma} <small>+ {d.bonus} (trevo)</small> = </> : null}
          <strong>{d.total}</strong> {d.total === 1 ? 'casa' : 'casas'}
        </p>
      )}
    </div>
  );
}

/* ───────────── Overlays ───────────── */
export function Aviso({ aviso, G, sprites, onPular }) {
  return (
    <button type="button" className={`av-aviso av-aviso--${aviso.tom}`} onClick={onPular}>
      {aviso.jogador !== null && aviso.jogador !== undefined && <Sprite sprites={sprites} i={aviso.jogador} />}
      <span>{aviso.texto}</span>
    </button>
  );
}

const CONTEXTO = {
  inicio: () => 'Minijogo inicial: define a ordem dos jogadores no tabuleiro.',
  turno: (G, s) => `${nomeJ(G, s.escolheu)}, 3º colocado do minijogo anterior, escolheu este minijogo.`,
  tudoVale: (G, s) => `VS Tudo Vale! ${nomeJ(G, s.escolheu)} escolheu. 1º: +2 troféus · 2º: +1 troféu · 3º: −20 moedas · 4º: −1 troféu (sem troféu, perde todas as moedas).`,
  vs: (G, s) => `VS! ${nomeJ(G, s.escolheu)} escolheu. Cada jogador recebe as moedas que coletar.`,
};

export function IntroMinijogo({ G, sprites, spec, onComecar }) {
  const m = MINIJOGOS[spec.id];
  const humanos = G.jogadores.filter((j) => !j.bot);
  const padrao = spec.categoria === 'padrao';
  return (
    <div className="av-modal" role="dialog" aria-modal="true" aria-label={`Minijogo ${m.nome}`}>
      <div className="av-modal__caixa av-modal__caixa--intro">
        <p className="menu-kicker">Minijogo <span>/</span> {spec.categoria === 'moedas' ? 'moedas' : spec.categoria === 'tudoVale' ? 'tudo vale' : 'premiação padrão'}</p>
        <h2 className="av-titulo">{m.nome}</h2>
        <p className="av-texto">{m.descricao}</p>
        <p className="av-contexto">{CONTEXTO[spec.origem](G, spec)}</p>
        {padrao && (
          <p className="av-contexto">Premiações: 1º 10 moedas + item à escolha · 2º 7 moedas + item aleatório · 3º 4 moedas + escolhe o próximo minijogo · 4º nada.</p>
        )}
        <ul className="av-participantes">
          {G.jogadores.map((j) => (
            <li key={j.i} style={{ '--cor': CORES[j.i] }}>
              <Sprite sprites={sprites} i={j.i} />
              <strong>{R.nomeDoJogador(j)}</strong>
              <small>{j.bot ? 'bot' : 'humano'}</small>
            </li>
          ))}
        </ul>
        <p className="av-dica">{humanos.length === 1 ? 'Você joga contra os bots.' : `${humanos.length} humanos jogam no mesmo aparelho; as teclas aparecem no minijogo.`}</p>
        <button type="button" className="av-btn av-btn--grande" autoFocus onClick={onComecar}>Começar</button>
      </div>
    </div>
  );
}

export function HostMinijogo({ mg, G, sprites, onFinish }) {
  const m = MINIJOGOS[mg.spec.id];
  const Jogo = m.Jogo;
  const feito = useRef(false);
  return (
    <div className="av-minijogo">
      <Jogo
        humanos={G.config.humanos}
        sprites={sprites}
        onFinish={(r) => { if (feito.current) return; feito.current = true; onFinish(r); }}
      />
      {mg.finalizado && <div className="av-escudo"><span>Fim!</span></div>}
    </div>
  );
}

export function Resultado({ G, sprites, info, onContinuar }) {
  return (
    <div className="av-modal" role="dialog" aria-modal="true" aria-label={info.titulo}>
      <div className="av-modal__caixa">
        <p className="menu-kicker">Resultado</p>
        <h2 className="av-titulo">{info.titulo}</h2>
        <ol className="av-ranking">
          {info.linhas.map((l) => (
            <li key={l.jogador} style={{ '--cor': CORES[l.jogador] }}>
              <b className="av-ranking__pos">{l.posicao}º</b>
              <Sprite sprites={sprites} i={l.jogador} />
              <div><strong>{nomeJ(G, l.jogador)}</strong><small>{l.partes.length ? l.partes.join(' · ') : 'sem recompensa'}</small></div>
            </li>
          ))}
        </ol>
        <button type="button" className="av-btn av-btn--grande" autoFocus onClick={onContinuar}>Continuar</button>
      </div>
    </div>
  );
}

export function Final({ G, sprites, onDeNovo, onMenu }) {
  const lista = G.classificacao;
  const vencedores = lista.filter((r) => r.posicao === 1);
  const medalhas = ['🥇', '🥈', '🥉', ''];
  return (
    <div className="av-modal" role="dialog" aria-modal="true" aria-label="Fim da partida">
      <div className="av-modal__caixa">
        <p className="menu-kicker">Fim da aventura</p>
        <h2 className="av-titulo">
          {vencedores.length === 1 ? `${nomeJ(G, vencedores[0].i)} venceu!` : `Empate entre ${vencedores.map((v) => nomeJ(G, v.i)).join(' e ')}!`}
        </h2>
        <p className="av-texto">Vence quem termina com mais troféus; o desempate é por moedas.</p>
        <ol className="av-ranking">
          {lista.map((r) => (
            <li key={r.i} style={{ '--cor': CORES[r.i] }}>
              <b className="av-ranking__pos">{medalhas[r.posicao - 1] || `${r.posicao}º`}</b>
              <Sprite sprites={sprites} i={r.i} />
              <div><strong>{nomeJ(G, r.i)}</strong><small><Trofeus n={r.trofeus} /> <Moedas n={r.moedas} /></small></div>
            </li>
          ))}
        </ol>
        <div className="av-acoes">
          <button type="button" className="av-btn av-btn--sec" onClick={onMenu}>Menu principal</button>
          <button type="button" className="av-btn" autoFocus onClick={onDeNovo}>Jogar de novo</button>
        </div>
      </div>
    </div>
  );
}

export function Legenda({ onFechar }) {
  const casas = [
    ['av-casa--verde', '', 'Início da partida. Nada acontece ao cair nela.'],
    ['av-casa--azul', '', '+3 moedas.'],
    ['av-casa--vermelha', '', '−3 moedas.'],
    ['av-casa--azul', '!', 'Ganha, ao acaso: 15 moedas, 10 moedas, um trevo ou um dado duplo.'],
    ['av-casa--vermelha', '!', 'Ao acaso: perde 15 moedas, perde 10 moedas, os adversários ganham dado duplo ou cada adversário leva 4 moedas dele.'],
    ['av-casa--amarela', 'VS', 'Escolhe um minijogo de moedas; todos recebem as moedas que coletarem.'],
    ['av-casa--tudo', 'VS', 'VS Tudo Vale: 1º +2 troféus, 2º +1 troféu, 3º −20 moedas, 4º −1 troféu (sem troféu, perde todas as moedas).'],
    ['av-casa--roxa', '✦', 'Magilux, ao acaso: volta ao início, perde todas as moedas, dá metade das moedas ao último colocado, perde todos os itens ou os adversários ganham 40 moedas.'],
    ['av-casa--verde', '!', 'Casa verde com (!): a loja especial (perto do topo) ou o ladrão (à esquerda).'],
  ];
  return (
    <div className="av-modal" role="dialog" aria-modal="true" aria-label="Legenda e regras">
      <div className="av-modal__caixa av-modal__caixa--larga">
        <h2 className="av-titulo">Legenda e regras</h2>
        <h3 className="av-sub">Casas</h3>
        <ul className="av-legenda">
          {casas.map(([cls, txt, desc], k) => (<li key={k}><span className={`av-casa ${cls}`}>{txt}</span><span>{desc}</span></li>))}
        </ul>
        <h3 className="av-sub">Caminhos</h3>
        <p className="av-texto">O anel de fora é percorrido em sentido anti-horário e o de dentro, em volta da árvore, em sentido horário. As pontes são de mão única, no sentido da seta: ao chegar numa delas, você escolhe atravessar ou seguir reto.No canto superior direito, o caminho é percorrido em sentido horário: quem chega à ponte do topo escolhe entre seguir à esquerda ou entrar nesse trecho, que termina na ponte da direita.</p>
        <h3 className="av-sub">Troféu e lojas</h3>
        <ul className="av-lista-simples">
          <li><b>Troféu</b> (no anel de dentro): ao passar por ele, com 20 moedas você pode comprar um troféu por 20. Nos últimos três turnos, até dois de uma vez.</li>
          <li><b>Lojas comuns</b> (as três tendas do anel de fora): ao passar, compre um item: dado duplo 5, dado triplo 10, dado personalizado 10, trevo 5, teletransporte 7.</li>
          <li><b>Loja especial</b>: só quem cai na casa verde com (!) em frente a ela: teletransporte especial 20, teletransporte do troféu 25, dado duplo personalizado 20.</li>
          <li><b>Ladrão</b>: roube 10 moedas de um adversário (que tenha pelo menos 10) ou um troféu de um adversário que tenha, pagando 50 moedas ao ladrão.</li>
        </ul>
        <h3 className="av-sub">Itens</h3>
        <ul className="av-itens-legenda">
          {R.ORDEM_DOS_ITENS.map((id) => (<li key={id}><Icone id={id} t={32} /><span><b>{R.ITENS[id].nome}:</b> {R.ITENS[id].desc}</span></li>))}
        </ul>
        <p className="av-texto">O dado normal vai de 1 a 10. Antes de jogar você pode usar quantos itens quiser, mas só um item de dado por rodada. Vence quem terminar com mais troféus; o desempate é por moedas.</p>
        <button type="button" className="av-btn av-btn--grande" onClick={onFechar}>Fechar</button>
      </div>
    </div>
  );
}
