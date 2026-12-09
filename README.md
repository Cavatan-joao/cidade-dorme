# Cidade Dorme

Jogo de dedução multiplayer em tempo real. React + TypeScript + Vite + Tailwind + Supabase (Postgres, Realtime, Auth anônimo).

## Como colocar para rodar

1. **Supabase**: crie um projeto em supabase.com.
2. **Login anônimo**: Authentication > Sign In / Providers > ative **Anonymous sign-ins**.
3. **Banco**: aplique as migrações de `supabase/migrations` em ordem (SQL Editor, um arquivo por vez, ou `supabase link` + `supabase db push`).
4. **Variáveis**: copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave anon/publishable).
5. `npm install` e `npm run dev`. Abra no celular pela rede local ou publique (`npm run build`, pasta `dist`) em Vercel/Netlify.

Nunca coloque a `service_role` no front-end. Este projeto não precisa dela.

## Fluxo de uma partida

1. Host cria a sala (nome, avatar, **Serei o Narrador** ou **Sortear Narrador**) e compartilha código, link ou QR Code.
2. Jogadores entram (7 a 25 pessoas na sala). Entradas só existem antes do sorteio.
3. Host toca **Encerrar entradas e sortear**: define o Narrador e sorteia as classes (uma única vez).
4. Narrador toca **Iniciar partida** e conduz com os botões de próximo passo (noite: assassinos, médico, detetive; dia; votação).
5. **Novo jogo** / **Trocar narrador** sorteiam Narrador e todas as classes de novo.

## Decisões de arquitetura

- **Toda escrita é por funções SQL `SECURITY DEFINER`** (migração 3), não por Edge Functions: cada operação é uma transação atômica, valida quem chama (`auth.uid()`) e roda no servidor. O navegador só tem `SELECT` sob RLS.
- **Sorteio**: `order by gen_random_uuid()` (aleatoriedade criptográfica do Postgres), com verificação das contagens ao final. O índice único parcial `game_sessions_one_open_uq` e o `FOR UPDATE` na sala garantem uma única reinicialização por vez; `new_game`/`change_narrator` recebem a sessão que o usuário via, então um clique duplicado vira no-op.
- **Narrador persistido** em `game_sessions.narrator_id` e `rooms.current_narrator_id`; recarregar, desconectar ou reabrir o link nunca sorteia de novo.
- **Privacidade (RLS)**: `player_roles` só é legível pelo próprio jogador, pelo Narrador, por assassinos entre si e por todos após o fim. `investigation_results` só pelo detetive (e Narrador). O Host só vê segredos se também for Narrador. `game_events` é público e nunca recebe segredos.
- **Realtime**: eventos apenas avisam "mudou"; o cliente relê o banco (fonte da verdade). Reconexão, volta de aba e polling de segurança (20 s) reconstroem o estado. Presença (bolinha verde) usa Realtime Presence.
- **Regras interpretadas**: vítima dos assassinos = alvo mais escolhido entre assassinos vivos (empate ou sem escolha = ninguém); assassinos não podem mirar assassinos; detetive investiga uma vez por noite; votação: mais votado único é eliminado, empate leva a um desempate entre os empatados, novo empate = ninguém; sem votos = ninguém.

## Salas, limpeza e identidade

Não há login: cada navegador recebe uma identidade anônima (Supabase Auth) que fica guardada nele. O Host é o dono da sala por essa identidade.

- **Apagar sala:** só o Host dono (`delete_room`). Apaga em cascata jogadores, partidas, votos e ações. Os outros clientes voltam sozinhos para a tela inicial.
- **Minhas salas:** a tela inicial lista as salas criadas por esta identidade (`my_rooms`).
- **Limite:** no máximo 5 salas por identidade (`create_room`).
- **Limpeza automática:** salas sem atividade há mais de 24 h são apagadas sempre que alguém cria uma sala (`_cleanup_old_rooms`).
- **Se perder a identidade** (limpou os dados do navegador): a sala some sozinha em 24 h, ou apague pelo painel do Supabase (Table Editor > `rooms`, ou SQL: `delete from rooms where created_at < now() - interval '1 day';`).
- **Contra abuso** (muitas contas anônimas criando salas): ative o CAPTCHA em Authentication > Attack Protection, ou migre para login com e-mail/Google no futuro.

## Configuração de classes

O Host define os jogadores efetivos esperados e pode reduzir assassinos e detetives/médicos (detetives = médicos sempre), de 1 até o máximo da tabela. No sorteio, o servidor limita o ajuste pela tabela do número real de jogadores (`role_counts_custom`).

## Testes

`supabase/tests/game_test.sql` (180 verificações): tabela de classes para 6 a 24 jogadores, sorteio, persistência do narrador, clique duplicado, fluxo completo da noite e do dia, empates, vitórias, e segurança (RLS e permissões). Para rodar num Postgres local:

```bash
createdb cd && psql -d cd -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do psql -d cd -v ON_ERROR_STOP=1 -f $f; done
psql -d cd -f supabase/tests/game_test.sql
```

O `auth_stub.sql` só simula `auth.uid()` fora do Supabase; não use no Supabase real.

## O que não foi testado aqui

Realtime com vários aparelhos, câmera/QR em celular real e o login anônimo no seu projeto. Esses pontos dependem do seu ambiente.
