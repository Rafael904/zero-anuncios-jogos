# 🗺️ Modo Aventura — Zero Anúncios Minigames

![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Jogadores](https://img.shields.io/badge/Jogadores-1%20a%204-blue)
![Status](https://img.shields.io/badge/Status-Em%20desenvolvimento-orange)

O **Modo Aventura** é um jogo de tabuleiro digital integrado ao Zero Anúncios Minigames, que combina estratégia, sorte e habilidade. Até quatro jogadores disputam troféus, exploram diferentes caminhos, coletam moedas, utilizam itens e competem em minijogos ao longo de uma partida por turnos.

O objetivo é terminar a aventura com a maior quantidade de troféus. Cada decisão pode mudar o rumo da partida!

## 🎮 Jogue agora

**[Acessar Zero Anúncios Minigames](https://minijogos-ia-gratisj.vercel.app/)**

Acesse o jogo pelo navegador e selecione o Modo Aventura no menu principal. Não é necessário instalar a aplicação.

## 🗺️ Mapas

O Modo Aventura foi concebido para receber diferentes tabuleiros. A Floresta é o primeiro mapa do projeto, e novos cenários serão adicionados futuramente.

| Mapa | Descrição | Status |
| --- | --- | --- |
| 🌳 Floresta | Tabuleiro com caminhos, lojas, eventos especiais e pontos de compra de troféus. | Primeiro mapa |
| 🔒 Novos mapas | Novos cenários, trajetos e possibilidades de estratégia. | Planejados |

As regras gerais descritas a seguir formam a base do modo. As características específicas de cada mapa poderão variar conforme a expansão do jogo.

## 👥 Configuração da partida

- De 1 a 4 jogadores humanos em multiplayer local.
- Bots preenchem automaticamente as vagas restantes, totalizando quatro participantes.
- Quantidade de turnos configurável.
- Cada participante começa com 5 moedas.
- Um minijogo aleatório inicial define a ordem das jogadas, que permanece fixa durante a partida.

## 🔄 Como funciona cada turno

1. O jogador da vez decide se deseja utilizar seus itens.
2. Lança o dado e percorre o tabuleiro.
3. Interage com os pontos especiais encontrados pelo caminho, quando aplicável.
4. Recebe o efeito da casa onde termina o movimento.
5. A vez passa ao próximo jogador.
6. Depois que os quatro participantes jogam, inicia-se um minijogo.
7. As recompensas são distribuídas e a partida segue para o próximo turno, caso ainda haja turnos restantes.

O terceiro colocado do minijogo anterior escolhe o próximo desafio entre três opções selecionadas aleatoriamente.

## 🏆 Premiações dos minijogos

| Colocação | Recompensa |
| --- | --- |
| 🥇 1º lugar | 10 moedas + um item de loja comum à escolha |
| 🥈 2º lugar | 7 moedas + um item de loja comum aleatório |
| 🥉 3º lugar | 4 moedas + direito de escolher o próximo minijogo |
| 4º lugar | Nenhuma recompensa |

Essas são as premiações padrão. Desafios especiais podem ter recompensas e penalidades diferentes.

## 💰 Moedas e troféus

As moedas são utilizadas para adquirir itens e troféus. Os troféus são o principal critério para determinar o vencedor da aventura.

- Cada troféu custa **20 moedas** no ponto de compra.
- O jogador pode comprar um troféu ao passar pelo ponto correspondente, sem precisar parar exatamente nele.
- Nos últimos três turnos, é possível comprar até dois troféus de uma vez, por 20 moedas cada.
- Eventos especiais também podem conceder ou retirar moedas e troféus.

## 🌳 Mapa da Floresta

O primeiro tabuleiro reúne casas com efeitos variados, estabelecimentos e personagens especiais. A seção abaixo documenta as regras previstas para esse mapa.

### Casas do tabuleiro

| Casa | Efeito |
| --- | --- |
| 🏁 Inicial | Ponto de partida, sem efeito adicional ao parar nela. |
| 🔵 Positiva | Concede 3 moedas. |
| 🔴 Negativa | Retira 3 moedas. |
| 🍀 Evento positivo | Pode conceder moedas, trevo ou dado duplo. |
| ⚠️ Evento negativo | Pode retirar moedas ou beneficiar os adversários. |
| ❗ Evento especial | Aciona um acontecimento específico do tabuleiro. |
| 🪙 VS de moedas | Inicia um minijogo no qual os participantes recebem as moedas que coletarem. |
| 🏆 VS Tudo Vale | Inicia uma disputa especial com troféus e penalidades em jogo. |

### VS Tudo Vale

Ao parar nessa casa, o jogador escolhe um minijogo entre as opções apresentadas, e os quatro participantes disputam as seguintes recompensas:

| Colocação | Resultado |
| --- | --- |
| 1º lugar | +2 troféus |
| 2º lugar | +1 troféu |
| 3º lugar | -20 moedas |
| 4º lugar | -1 troféu; se não possuir troféus, perde todas as moedas |

### 🛒 Lojas e itens

Nas lojas comuns, o jogador pode comprar um item ao passar por elas e continuar seu movimento. Para acessar a loja especial da Floresta, é necessário parar na casa indicada em frente ao estabelecimento.

| Item | Preço (moedas) | Efeito |
| --- | ---: | --- |
| 🎲 Dado duplo | 5 | Permite lançar dois dados. |
| 🎲 Dado triplo | 10 | Permite lançar três dados. |
| 🎯 Dado personalizado | 10 | Permite escolher um resultado de 1 a 10. |
| 🍀 Trevo | 5 | Adiciona 5 ao resultado do dado. |
| 🌀 Teletransporte | 7 | Troca a posição do jogador com um adversário aleatório. |
| 🌀 Teletransporte especial | 20 | Troca a posição com um adversário à escolha. |
| 🏆 Teletransporte do troféu | 25 | Leva o jogador à casa anterior ao ponto de compra de troféus. |
| 🎯 Dado duplo personalizado | 20 | Permite utilizar dois dados personalizados. |

Os três últimos itens da tabela pertencem à loja especial. Antes de lançar o dado, o jogador pode utilizar os itens que possui, respeitando o limite de um item de dado por rodada.

### 🎭 Personagens e eventos especiais

**Casa do Ladrão:** permite retirar 10 moedas ou um troféu de um adversário escolhido, desde que ele possua o recurso necessário.

**Magilux:** personagem que pode provocar acontecimentos desfavoráveis, como retirar moedas ou itens, devolver o jogador à casa inicial ou beneficiar os adversários.

## 🏁 Final da partida

Quando a quantidade de turnos definida no início se encerra, os jogadores são classificados pela quantidade de troféus conquistados. O objetivo é terminar com mais troféus que os adversários.

## 🛠️ Desenvolvimento

O Modo Aventura integra a aplicação web Zero Anúncios Minigames, desenvolvida com React, JavaScript e CSS. O modo reúne a lógica de turnos, gerenciamento de jogadores e bots, movimentação no tabuleiro, economia, inventário, eventos e integração com os minijogos.

Para executar o projeto localmente:

```bash
git clone https://github.com/Rafael904/zero-anuncios-jogos.git
cd zero-anuncios-jogos
npm install
npm start
```

Acesse `http://localhost:3000` no navegador.

## 🚧 Expansão do modo

O Modo Aventura está em desenvolvimento. A documentação descreve as regras de jogo previstas no manual e poderá ser atualizada conforme as funcionalidades forem implementadas e aprimoradas.

- [ ] Adicionar novos mapas além da Floresta.

Os nomes, temas e características dos próximos mapas serão divulgados à medida que forem definidos.

Sugestões e relatos de problemas podem ser enviados pela aba [Issues](https://github.com/Rafael904/zero-anuncios-jogos/issues) do repositório.

## 👨‍💻 Autor

Desenvolvido por **Rafael** — [GitHub](https://github.com/Rafael904).

---

⭐ Explore o tabuleiro, dispute minijogos e conquiste a maior quantidade de troféus!
