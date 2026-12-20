# Lucas e Maria Clara · Planejador privado

[Código publicado v20](https://github.com/lucassiomi/casamento-lucas-maria-clara/tree/a0df51973c0664157c83caea4c726602115ff605) · [Cadastros](dados-privados/planejamento.json) · [Cronograma](dados-privados/cronograma.json) · [Rotas](app/api)

A cópia de 20/12/2026 reúne 269 convidados (88 selecionados para o hotel), 35 fornecedores, 20 itens de checklist, 10 registros de padrinhos e 77 tarefas. O arquivo de planejamento tem a revisão 564, o cronograma tem a revisão 1. A nota do fornecedor foi preservada sem identificar a conta que avaliou. Não há histórico de chat, PDFs, links autenticados, segredos ou sessões nesta cópia. A base publicada continua independente do GitHub.

## Conferir no Mac

Na raiz de um clone privado com Node.js 22.18+ ou 24, rode:

```sh
node scripts/previa-privada.mjs
open previa-privada.html
```

A prévia usa os dados reais e roda como arquivo local. As edições ficam no navegador desse computador. O arquivo contém dados pessoais: não publique nem envie ao site de convidados. A prévia não tem chat de servidor ou anexos. Para voltar à cópia do repositório sem alterar suas edições, use uma janela privada. Ao alterar a interface em `lib/planner-template.html` ou os módulos em `lib/`, rode `node scripts/build-planner.mjs` antes de gerar outra prévia. O HTML gerado para o app não contém os dados privados.

## Edição e publicação

Em **main**, um banco vazio inicia com os JSONs em **dados-privados**. Se já houver registros, o banco tem precedência. As revisões do novo banco começam em zero. A lista histórica em `lib/seed-data.ts` serve aos testes antigos. Não edite essa lista para alterar os cadastros atuais. O estado de produção não é gravado no Git nem é alterado por commits. Não há deploy automático configurado.

A aplicação completa exige autenticação do ambiente de origem, D1 (DB), migrações de [drizzle](drizzle), R2 (BUCKET) e segredos do servidor para IA. Veja o [ambiente original](docs/ambiente-original.md). Para outra hospedagem, adapte a autenticação e revise as origens permitidas e os vínculos de armazenamento. Não reutilize o identificador de produção para desenvolvimento. Não sirva a raiz deste projeto como site estático.

## Integração com o site dos convidados

| Rotas administrativas existentes | Uso |
| --- | --- |
| [GET e POST /api/state](app/api/state/route.ts) | Lê o plano completo; grava operações com controle de conflitos. A lista está em `state.guests`. |
| [GET e POST /api/schedule](app/api/schedule/route.ts) | Tarefas, marcos, dependências e revisão independente. |
| [GET, POST e DELETE /api/schedule/files](app/api/schedule/files/route.ts) | Anexos por tarefa. |
| [GET, POST e DELETE /api/proposals](app/api/proposals/route.ts) | Armazenamento de propostas. |
| [POST /api/proposals/analyze](app/api/proposals/analyze/route.ts) | Análise de propostas. |
| [GET e POST /api/chat](app/api/chat/route.ts) | Histórico e assistente do casal. |

**RSVP proposto (ainda não implementado):** crie uma credencial aleatória por convite, independente do nome ou do grupo. O servidor deve associá-la aos IDs dos convidados permitidos. Troque a credencial por uma sessão restrita. Uma rota de leitura deve retornar apenas os nomes e respostas desse convite e a indicação individual de hotel, quando aplicável. Uma rota de confirmação deve aceitar só `confirmado` ou `nao_ira`, verificar os IDs no servidor e atualizar apenas o campo `status`, com controle de revisão. A seleção de hospedagem usa `hotelInvited` e só o casal deve poder modificá-la.

O site dos convidados não deve importar a pasta de dados, consumir o endpoint administrativo de estado nem receber a sessão do casal. Para refletir confirmações em tempo real, os dois serviços precisam gravar na mesma base por uma API restrita. O repositório é uma fotografia de uma data.
