import React, { useEffect, useState } from "react";

// Personagens (um por vaga: Jogador1 e Jogador2 formam a Equipe 1; Jogador3 e Jogador4, a Equipe 2)
import Jogador1 from "../../Personagens/Jogador1.png";
import Jogador2 from "../../Personagens/Jogador2.png";
import Jogador3 from "../../Personagens/Jogador3.png";
import Jogador4 from "../../Personagens/Jogador4.png";

// Minigames em dupla
import Futebol from "./Futebol";
import Arena2v2 from "./Arena";
import Roubo from "./Roubo";
import TortaNaCara from "./Torta na cara";
import Bandeirinha from "./Bandeirinha";

/* ============================ CATÁLOGO ============================ */
// Para adicionar um novo minigame em dupla: crie a pasta dele (index.js + style.css), importe
// acima e acrescente UMA linha aqui. Nada mais neste arquivo precisa mudar.
// Cada minigame recebe as props:
//   jogadores  -> sempre 4 participantes [{ id, tipo: "humano" | "bot", sprite }]
//   dificuldade, onSair(), onFim(vencedor "A" | "B", placar { A, B })
export const minijogosDupla = [
  {
    id: "futebol",
    nome: "Futebol 2x2",
    descricao: "Dois contra dois: faça mais gols que a outra equipe em 60 segundos.",
    icone: "⚽",
    Componente: Futebol,
  },
  {
    id: "arena",
    nome: "Arena 2x2",
    descricao: "Dois contra dois: lute até a morte em uma arena intensa.",
    icone: "⚔️",
    Componente: Arena2v2,
  },
  {
    id: "roubo",
    nome: "Roubo 2x2",
    descricao: "Dois contra dois: roube a bandeira da equipe adversária antes que eles façam o mesmo.",
    icone: "🏴",
    Componente: Roubo,
  },
  {
    id: "torta",
    nome: "Torta na Cara 2x2",
    descricao: "Dois contra dois: jogue torta na cara do adversário antes que ele faça o mesmo.",
    icone: "🍰",
    Componente: TortaNaCara,
  },
  {
    id: "bandeirinha",
    nome: "Bandeirinha 2x2",
    descricao: "Dois contra dois: capture a bandeira do adversário e leve para sua base.",
    icone: "🚩",
    Componente: Bandeirinha,
  }
];

/* ============================ PARTICIPANTES ============================ */

const SPRITES = [Jogador1, Jogador2, Jogador3, Jogador4];
const CORES = ["#18b7ff", "#ff4d4d", "#ffb020", "#a66bff"];

// Equipe 1 = Jogador1 + Jogador2, Equipe 2 = Jogador3 + Jogador4 (sempre nessa ordem).
// Os humanos ocupam as primeiras vagas e os bots completam as restantes:
//   1 humano  -> J1 contra 3 bots (J2 é o bot parceiro)
//   2 humanos -> J1 + J2 contra 2 bots
//   3 humanos -> J1 + J2 contra J3 + bot (J4)
//   4 humanos -> todos humanos
export function montarParticipantes(quantidadeHumanos) {
  const n = Math.max(0, Math.min(4, Math.round(Number(quantidadeHumanos) || 0)));
  return SPRITES.map((sprite, i) => ({
    id: i + 1,
    tipo: i < n ? "humano" : "bot",
    sprite,
  }));
}

// Aceita uma lista pronta (de 1 a 4 itens, com ou sem `id`) e devolve sempre 4 participantes.
// Quem faltar na lista vira bot. Os sprites padrão são preenchidos aqui.
export function normalizarParticipantes(lista) {
  const arr = Array.isArray(lista) ? lista : [];
  const temId = arr.some((j) => j && j.id != null);
  return SPRITES.map((sprite, i) => {
    const dado = (temId ? arr.find((j) => j && j.id === i + 1) : arr[i]) || {};
    return { id: i + 1, tipo: dado.tipo === "humano" ? "humano" : "bot", sprite: dado.sprite || sprite };
  });
}

const contarHumanos = (participantes) => participantes.filter((j) => j.tipo === "humano").length;

/* ============================ COMPONENTE ============================ */

/*
  Props (todas opcionais):
  - quantidadeHumanos (número 1-4) ou jogadores (lista): se vier qualquer um dos dois, a tela
    "quantos humanos?" é pulada e a escolha feita antes é usada em TODOS os jogos.
  - minijogoInicial: id de um minigame para abrir direto, sem passar pela seleção.
  - dificuldade: "facil" | "medio" | "dificil" (bots).
  - onFim({ minijogo, vencedor, equipe, placar, jogadores }): ao terminar uma partida (botão "Continuar").
  - onSair(): ao tocar em "Voltar" na primeira tela.
*/
export default function MinijogosDupla({
  quantidadeHumanos,
  jogadores,
  minijogoInicial,
  dificuldade = "medio",
  onFim,
  onSair,
}) {
  // A quantidade de humanos fica guardada aqui e é a ÚNICA fonte para montar os 4 participantes;
  // abrir/fechar minigames não mexe nela.
  const vindaDeFora = jogadores != null ? contarHumanos(normalizarParticipantes(jogadores)) : quantidadeHumanos;
  const [humanos, setHumanos] = useState(vindaDeFora == null ? null : Number(vindaDeFora));
  const [marcado, setMarcado] = useState(1);
  const [minijogoId, setMinijogoId] = useState(
    minijogoInicial && minijogosDupla.some((m) => m.id === minijogoInicial) ? minijogoInicial : null
  );
  const [partida, setPartida] = useState(0); // muda a cada partida para o jogo começar do zero

  // se o pai mudar a escolha, acompanha
  const assinaturaExterna = jogadores != null ? JSON.stringify(normalizarParticipantes(jogadores).map((j) => j.tipo)) : null;
  useEffect(() => {
    if (vindaDeFora != null) setHumanos(Number(vindaDeFora));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vindaDeFora, assinaturaExterna]);

  const participantes =
    humanos == null ? null : jogadores != null ? normalizarParticipantes(jogadores) : montarParticipantes(humanos);
  const minijogo = minijogosDupla.find((m) => m.id === minijogoId);

  const abrir = (id) => {
    setPartida((n) => n + 1);
    setMinijogoId(id);
  };

  const terminou = (vencedor, placar) => {
    if (onFim) {
      onFim({
        minijogo: minijogoId,
        vencedor,
        equipe: vencedor === "A" ? 1 : 2,
        placar,
        jogadores: participantes,
      });
    }
    setMinijogoId(null);
  };

  /* ---- 1) quantos jogadores humanos? ---- */
  if (humanos == null) {
    return (
      <div className="lab">
        <h1 className="lab-titulo">Minijogos em dupla</h1>
        <p className="lab-sub">Equipes: <b>2 contra 2</b></p>
        <div className="lab-card">
          <p className="lab-rotulo">Quantos jogadores?</p>
          <div className="lab-qtd" role="radiogroup" aria-label="Quantidade de jogadores humanos">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={marcado === n}
                className={`lab-btn${marcado === n ? " is-on" : ""}`}
                onClick={() => setHumanos(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <ul className="lab-slots">
            {CORES.map((cor, i) => (
              <li key={cor} className="lab-slot" style={{ "--cor": cor }}>
                <strong>Jogador {i + 1}</strong>
                <span className="lab-slot__papel">Humano ou bot</span>
              </li>
            ))}
          </ul>
          <p className="lab-ajuda">As vagas livres são preenchidas por bots.</p>
          <button type="button" className="lab-btn lab-btn--jogar" onClick={() => setHumanos(marcado)}>Continuar</button>
        </div>
        {onSair && <button type="button" className="lab-link" onClick={onSair}>← Voltar</button>}
      </div>
    );
  }

  if (minijogo) {
    const Jogo = minijogo.Componente;
    return (
      <Jogo
        key={partida}
        jogadores={participantes}
        dificuldade={dificuldade}
        onSair={() => setMinijogoId(null)}
        onFim={terminou}
      />
    );
  }

  /* ---- 2) escolha do minigame ---- */
  return (
    <main className="menu-screen menu-screen--games">
      <div className="menu-games__content">
        <p className="menu-kicker">Minijogos em dupla <span>/</span> 02</p>
        <h1 className="menu-heading">Seu próximo<br /><span>desafio.</span></h1>
        <p className="lab-ajuda">
          {humanos} {humanos === 1 ? "humano" : "humanos"} + {4 - humanos} {4 - humanos === 1 ? "bot" : "bots"}
        </p>
        {minijogosDupla.map((m) => (
          <button key={m.id} type="button" className="lab-btn" onClick={() => abrir(m.id)}>
            {m.icone} {m.nome}
            <small style={{ display: "block", marginTop: 8, font: "12px/1.4 system-ui, sans-serif", opacity: 0.85 }}>
              {m.descricao}
            </small>
          </button>
        ))}
        {vindaDeFora == null && (
          <button type="button" className="menu-back" onClick={() => setHumanos(null)}>
            <span aria-hidden="true">←</span> Mudar a quantidade de humanos
          </button>
        )}
        {vindaDeFora != null && onSair && (
          <button type="button" className="menu-back" onClick={onSair}>
            <span aria-hidden="true">←</span> Voltar
          </button>
        )}
      </div>
      <div className="menu-games__mark" aria-hidden="true">迷</div>
    </main>
  );
}
