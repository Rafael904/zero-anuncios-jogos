/**
 * PARTIDA DO MODO AVENTURA
 * Liga o motor (motor.js) à tela: humanos decidem pelos painéis, bots decidem pela IA (bots.js),
 * e os minijogos são os componentes reais de /Minijogos.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import { executarPartida, Cancelado } from './motor';
import { decidir } from './bots';
import {
  Mapa, CartaoJogador, PainelDecisao, Dados, Aviso, IntroMinijogo, HostMinijogo, Resultado, Final, Legenda, CORES,
} from './componentes';

const VAZIO = { prompt: null, aviso: null, dado: null, intro: null, mg: null, resultado: null, fim: false };

export default function Partida({ config, sprites, onNovaPartida, onMenu }) {
  const [, redesenhar] = useReducer((x) => x + 1, 0);
  const [ui, setUi] = useState(VAZIO);
  const [rapido, setRapido] = useState(false);
  const [legenda, setLegenda] = useState(false);
  const G = useRef(null);
  const velRef = useRef(1);
  const pularAviso = useRef(null);
  velRef.current = rapido ? 0.35 : 1;

  useEffect(() => {
    const c = { cancel: false };
    G.current = null;
    setUi(VAZIO);

    const vivo = () => { if (c.cancel) throw new Cancelado(); };
    const esperar = (ms) => new Promise((res) => { setTimeout(res, ms * velRef.current); });
    const set = (parte) => { if (!c.cancel) setUi((u) => ({ ...u, ...parte })); };
    // devolve uma Promise que a tela resolve quando o jogador responde
    const pedir = (chave, dados) => new Promise((res) => {
      set({ [chave]: { ...dados, res: (r) => { if (c.cancel) return; set({ [chave]: null }); res(r); } } });
    });

    const io = {
      estado: (g) => { G.current = g; },
      atualizar: () => { if (!c.cancel) redesenhar(); },

      async perguntar(p) {
        vivo();
        const jog = G.current.jogadores[p.jogador];
        if (jog.bot) {
          await esperar(p.tipo === 'acaoTurno' ? 650 : 900);
          vivo();
          return decidir(G.current, p, Math.random);
        }
        return pedir('prompt', { p });
      },

      async aviso({ texto, tom, jogador, ms = 1500 }) {
        vivo();
        const id = Math.random();
        set({ aviso: { texto, tom, jogador, id } });
        await new Promise((res) => {
          const t = setTimeout(res, ms * velRef.current);
          pularAviso.current = () => { clearTimeout(t); res(); };
        });
        pularAviso.current = null;
        vivo();
        setUi((u) => (u.aviso && u.aviso.id === id ? { ...u, aviso: null } : u));
      },

      async dado(d) {
        vivo();
        set({ dado: d });
        await esperar(900 + 1500);
        vivo();
        set({ dado: null });
      },

      async passo() { vivo(); await esperar(260); vivo(); },

      async minijogo(spec) {
        vivo();
        await pedir('intro', { spec });
        vivo();
        // o minijogo continua montado (com um "escudo" por cima) até o último quadro ser visto
        const resultado = await new Promise((res) => set({ mg: { spec, chave: Math.random(), finalizado: false, res } }));
        await esperar(1300);
        vivo();
        set({ mg: null });
        return resultado;
      },

      async resultado(info) {
        vivo();
        await pedir('resultado', { info });
      },

      async fim() {
        vivo();
        set({ fim: true });
        await new Promise(() => {}); // fica na tela final até o jogador escolher o que fazer
      },
    };

    executarPartida(config, io, Math.random).catch((e) => {
      if (!(e instanceof Cancelado)) console.error('Erro no Modo Aventura:', e);
    });
    return () => { c.cancel = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  const g = G.current;
  if (!g) return <main className="av av-carregando"><p>Preparando a aventura…</p></main>;

  const ordem = g.ordem;
  const posNaOrdem = (i) => (g.turno > 0 ? ordem.indexOf(i) + 1 : 0);
  const sair = () => { if (window.confirm('Sair da partida? O progresso será perdido.')) onNovaPartida(); };

  return (
    <main className="av av-partida">
      <header className="av-topo">
        <div className="av-topo__info">
          <p className="menu-kicker">Modo aventura <span>/</span> Floresta</p>
          <strong>
            {g.fase === 'fim' ? 'Fim da partida'
              : g.turno === 0 ? 'Minijogo inicial'
              : `Turno ${g.turno} de ${g.config.turnos}`}
          </strong>
        </div>
        <div className="av-topo__acoes">
          <button type="button" className="av-link" onClick={() => setRapido((v) => !v)} aria-pressed={rapido}>{rapido ? '⏩ Rápido' : '▶ Normal'}</button>
          <button type="button" className="av-link" onClick={() => setLegenda(true)}>Legenda e regras</button>
          <button type="button" className="av-link av-link--perigo" onClick={sair}>Sair</button>
        </div>
      </header>

      <div className="av-corpo">
        <section className="av-mapa-area">
          <div className="av-mapa-wrap">
            <Mapa G={g} sprites={sprites} prompt={ui.prompt} onResp={ui.prompt ? ui.prompt.res : () => {}} />
            {ui.aviso && <Aviso aviso={ui.aviso} G={g} sprites={sprites} onPular={() => pularAviso.current && pularAviso.current()} />}
            {ui.dado && <Dados d={ui.dado} vel={velRef.current} />}
          </div>
        </section>

        <aside className="av-lateral">
          <section className="av-acao" aria-live="polite">
            {ui.prompt ? (
              <PainelDecisao G={g} sprites={sprites} prompt={ui.prompt} onResp={ui.prompt.res} />
            ) : (
              <div className="av-status">
                {g.ativo !== null && <img className="av-sprite" src={sprites[g.ativo]} alt="" style={{ '--cor': CORES[g.ativo] }} />}
                <p>{g.status || 'Preparando…'}</p>
              </div>
            )}
          </section>
          <ul className="av-cartoes">
            {g.jogadores.map((j) => <CartaoJogador key={j.i} j={j} sprites={sprites} posNaOrdem={posNaOrdem(j.i)} ativo={g.ativo === j.i} />)}
          </ul>
          <details className="av-registro">
            <summary>Histórico</summary>
            <ol>{g.log.slice(-14).reverse().map((l, k) => <li key={k}>{l.texto}</li>)}</ol>
          </details>
        </aside>
      </div>

      {ui.mg && (
        <HostMinijogo
          key={ui.mg.chave}
          mg={ui.mg}
          G={g}
          sprites={sprites}
          onFinish={(r) => {
            setUi((u) => (u.mg ? { ...u, mg: { ...u.mg, finalizado: true } } : u));
            ui.mg.res(r);
          }}
        />
      )}
      {ui.intro && <IntroMinijogo G={g} sprites={sprites} spec={ui.intro.spec} onComecar={() => ui.intro.res()} />}
      {ui.resultado && <Resultado G={g} sprites={sprites} info={ui.resultado.info} onContinuar={() => ui.resultado.res()} />}
      {ui.fim && g.encerrada && <Final G={g} sprites={sprites} onDeNovo={onNovaPartida} onMenu={onMenu} />}
      {legenda && <Legenda onFechar={() => setLegenda(false)} />}
    </main>
  );
}
