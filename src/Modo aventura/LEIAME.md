# Modo Aventura

Entrada: `index.js` (`<ModoAventura sprites={sprites} onExit={...} />`, já ligado no `App.js`).

| Arquivo | O que faz |
|---|---|
| `mapa.js` | Tabuleiro: 72 casas com coordenadas no `MapaFloresta.png`, anéis, pontes, lojas |
| `regras.js` | Valores do manual (preços, premiações, eventos) e funções puras |
| `motor.js` | A partida inteira (turnos, itens, casas, lojas, troféu, minijogos) |
| `bots.js` | Decisões dos bots (mesmas regras dos humanos) |
| `minijogos.js` | Liga os minijogos de `/Minijogos/Minijogos1v1` |
| `Partida.js`, `componentes.js`, `style.css` | Telas (classes com prefixo `av-`) |
| `motor.test.js` | Testes automáticos (`npm test`) |

## Onde mudar cada regra
- Preços, premiações, eventos sorteados, turnos mín./máx.: `regras.js`
- Quais minijogos entram: `IDS_DE_MINIJOGOS_PADRAO` e `IDS_DE_MINIJOGOS_MOEDAS` em `regras.js` + `minijogos.js`
- Casa onde cada ponte começa/termina e onde ficam as lojas: `PONTES` e `LOJAS_COMUNS` em `mapa.js`

## Decisões onde o manual era omisso
- Cada ponte começa numa casa e termina em outra: 13→0, 22→25, 24→23, 45→54, 57→46.
- Lojas comuns ficam entre as casas 1–8, 37–34 e 70–68 (anel externo). Uma compra por passagem.
- Há um minijogo inicial e um após cada turno, exceto o último (N turnos = N minijogos).
- Empate num minijogo é desempatado por sorteio entre os empatados.
- Minijogos de moedas: pontos negativos (bomba) contam como 0 moedas recebidas.
- Teletransportes não ativam o efeito da casa onde o jogador chega.
