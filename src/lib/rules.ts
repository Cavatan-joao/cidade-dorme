export type Block =
  | { t: 'h'; text: string }
  | { t: 'p'; text: string }
  | { t: 'li'; text: string }
  | { t: 'table'; head: string[]; rows: string[][] };

export const RULES: Block[] = [
  { t: 'h', text: 'Objetivo' },
  { t: 'p', text: 'Cidade Dorme é um jogo de dedução, estratégia, investigação e blefe.' },
  { t: 'p', text: 'Os participantes são divididos secretamente entre cidadãos e assassinos.' },
  { t: 'p', text: 'Durante a noite, os assassinos escolhem uma vítima, o detetive investiga e o médico protege. Durante o dia, todos discutem e votam para eliminar um suspeito.' },

  { t: 'h', text: 'Personagens' },
  { t: 'li', text: 'Assassino: elimina uma pessoa por noite em conjunto com os demais assassinos. Deve esconder sua identidade.' },
  { t: 'li', text: 'Detetive: investiga uma pessoa por noite e descobre exclusivamente se ela é assassina.' },
  { t: 'li', text: 'Médico: protege uma pessoa por noite. Pode proteger a si mesmo, mas não pode proteger a mesma pessoa em duas noites consecutivas.' },
  { t: 'li', text: 'Cidadão: participa das discussões e votações, sem habilidades noturnas.' },
  { t: 'li', text: 'Narrador: conduz a partida, administra as fases, recebe as ações e verifica as condições de vitória. Não recebe personagem nem vota.' },

  { t: 'h', text: 'Quantidade de personagens' },
  { t: 'p', text: 'Só contam os jogadores que receberam personagem. O Narrador não entra na contagem. A partida exige de 6 a 24 jogadores efetivos. Os cidadãos são os jogadores restantes.' },
  {
    t: 'table',
    head: ['Jogadores efetivos', 'Assassinos', 'Detetives', 'Médicos'],
    rows: [
      ['6 a 7', '1', '1', '1'],
      ['8 a 10', '2', '1', '1'],
      ['11 a 13', '3', '2', '2'],
      ['14 a 16', '3', '2', '2'],
      ['17 a 20', '4', '2', '2'],
      ['21 a 24', '5', '3', '3'],
    ],
  },
  { t: 'p', text: 'Exemplo: com 8 pessoas na sala e uma delas como Narrador, há 7 jogadores efetivos: 1 assassino, 1 detetive, 1 médico e 4 cidadãos.' },
  { t: 'p', text: 'A distribuição é sorteada pelo servidor e ninguém pode escolher ou trocar sua classe. Cada nova partida gera um novo sorteio.' },

  { t: 'h', text: 'Noite' },
  { t: 'li', text: '1. Todos dormem.' },
  { t: 'li', text: '2. Os assassinos acordam e escolhem uma vítima. A decisão é a escolha mais votada entre os assassinos vivos; em caso de empate ou sem escolha, ninguém é eliminado.' },
  { t: 'li', text: '3. O médico acorda e escolhe quem proteger.' },
  { t: 'li', text: '4. O detetive acorda e escolhe quem investigar. Só ele vê o resultado: assassino ou não assassino.' },
  { t: 'li', text: '5. A cidade acorda.' },

  { t: 'h', text: 'Dia' },
  { t: 'li', text: '1. O Narrador anuncia o resultado da noite.' },
  { t: 'li', text: '2. Os jogadores discutem.' },
  { t: 'li', text: '3. O Narrador inicia a votação.' },
  { t: 'li', text: '4. A pessoa mais votada é eliminada.' },
  { t: 'li', text: '5. Verifica-se a vitória.' },
  { t: 'li', text: '6. Se ninguém venceu, começa uma nova noite.' },

  { t: 'h', text: 'Anúncio da noite' },
  { t: 'p', text: 'Se alguém for eliminado, sua eliminação é anunciada.' },
  { t: 'p', text: 'Se o médico proteger corretamente a vítima, informa-se que ninguém foi eliminado.' },
  { t: 'p', text: 'Se não houver escolha dos assassinos, informa-se que a noite terminou sem vítimas.' },
  { t: 'p', text: 'Nunca se revela publicamente quem foi protegido ou investigado.' },

  { t: 'h', text: 'Votação' },
  { t: 'p', text: 'Todos os jogadores vivos participam. O Narrador registra os votos e não vota.' },
  { t: 'p', text: 'Em caso de empate, realiza-se outra votação entre os mais votados. Se houver novo empate, ninguém é eliminado.' },
  { t: 'p', text: 'Jogadores eliminados não podem votar nem participar das decisões.' },

  { t: 'h', text: 'Vitória da cidade' },
  { t: 'p', text: 'Todos os assassinos foram eliminados.' },

  { t: 'h', text: 'Vitória dos assassinos' },
  { t: 'p', text: 'O número de assassinos vivos é igual ou superior ao número dos demais jogadores vivos.' },
  { t: 'p', text: 'A eliminação do médico ou do detetive não representa vitória automática.' },
  {
    t: 'table',
    head: ['Assassinos vivos', 'Outros vivos', 'Resultado'],
    rows: [
      ['1', '3', 'Continua'],
      ['1', '2', 'Continua'],
      ['1', '1', 'Assassinos vencem'],
      ['2', '3', 'Continua'],
      ['2', '2', 'Assassinos vencem'],
      ['3', '2', 'Assassinos vencem'],
      ['3', '3', 'Assassinos vencem'],
    ],
  },
  { t: 'p', text: 'A vitória é verificada depois de cada eliminação e da resolução da noite. Ao fim da partida, todas as classes são reveladas.' },
];
