# Matriz de permissões

Cada célula é um teste em runtime: entrar com o perfil, executar a ação (pela
tela **e** chamando a server action/rota diretamente) e anotar o observado.
"Outro dono" significa usar o id de um registro de outra loja ou outro usuário.

Legenda do esperado: **S** permitido · **N** negado (mensagem de permissão ou
redirect, nada gravado) · **P** permitido só no que é dele · **—** não se aplica.
Na coluna "Obs." anote `ok` ou o id do achado no REGISTRO.md.

## Perfis de teste

| Perfil          | Papel (`UserRole` / `StoreStaffRole`) | Usuário do seed                          |
| --------------- | ------------------------------------- | ---------------------------------------- |
| Visitante       | sem sessão                            | —                                        |
| Cliente A       | `CUSTOMER`                            | (44) 99999-0002                          |
| Cliente B       | `CUSTOMER`                            | (44) 99800-0001                          |
| Dono loja 1     | `STORE_OWNER` / `OWNER`               | (44) 99000-0000                          |
| Dono loja 2     | `STORE_OWNER` / `OWNER`               | (44) 99000-0001                          |
| Gerente loja 1  | `STORE_STAFF` / `MANAGER`             | (44) 99800-0002                          |
| Operador loja 1 | `STORE_STAFF` / `OPERATOR`            | (44) 99800-0003                          |
| Entregador A    | `COURIER`                             | (44) 99991-1001                          |
| Entregador B    | `COURIER`                             | (44) 99991-1002                          |
| Admin           | `ADMIN`                               | (44) 99800-0004                          |
| Super admin     | `SUPER_ADMIN`                         | (44) 99999-0001 (painel: e-mail e senha) |
| Bloqueado       | `CUSTOMER`, `status` = `BLOCKED`      | (44) 99800-0005                          |

Os perfis 99800-000x são criados pelo `pnpm db:seed:e2e` (rode depois do
`pnpm db:seed`). Loja 1 = a do lojista (44) 99000-0000.

## Guardas existentes (ponto de partida)

| Guarda                           | Onde                                     | Libera                                     |
| -------------------------------- | ---------------------------------------- | ------------------------------------------ |
| `runAction`                      | apps/web/src/lib/action.ts               | qualquer um, inclusive visitante           |
| `runAuthedAction`                | apps/web/src/lib/action.ts               | qualquer usuário logado ativo              |
| `runStoreAction`                 | apps/admin/src/lib/store-action.ts       | qualquer membro ativo da loja + admin      |
| `runStoreOwnerAction`            | apps/admin/src/lib/store-action.ts       | `OWNER` + admin                            |
| `runAdminAction`                 | apps/admin/src/lib/admin-action.ts       | `ADMIN` e `SUPER_ADMIN`                    |
| `requireSuperAdmin`              | packages/auth/src/guards.ts              | `SUPER_ADMIN`                              |
| `comEntregador`/`requireCourier` | apps/admin/src/app/entregador/actions.ts | entregador com cadastro aprovado           |
| layout `/admin`                  | apps/admin/src/app/admin/layout.tsx      | admin da plataforma                        |
| layout `/loja`                   | apps/admin/src/app/loja/layout.tsx       | membro da loja (qualquer `StoreStaffRole`) |

Pontos de atenção já vistos no código: o layout de `/loja` libera qualquer
membro, e algumas páginas só escondem o botão para quem não é dono
(`podeEditar`, `podeContratar`). A **leitura** dessas páginas — em especial
`/loja/financeiro` — precisa ser testada com o Operador (ver R3-005).

## Cliente (apps/web)

| Ação                                       | Visit.  | Cli. A | Cli. A em dado do B | Dono | Entreg. | Admin | Obs. |
| ------------------------------------------ | ------- | ------ | ------------------- | ---- | ------- | ----- | ---- |
| Ver cidade, loja, produto, busca           | S       | S      | —                   | S    | S       | S     | ok (leitura pública; não alterado) |
| Adicionar ao carrinho                      | N→login | S      | —                   | S    | S       | S     | ok (visitante recusado; produto de outra loja recusado) |
| Alterar/remover item do carrinho           | N       | P      | N                   | P    | P       | P     | ok (A em item do B: recusado, banco intacto) |
| Finalizar pedido (preço vem do banco)      | N       | S      | —                   | S    | S       | S     | ok por leitura; runtime bloqueado (R3-077); clique duplo e cupom: R3-071 |
| Usar endereço de outro usuário no checkout | —       | —      | N                   | —    | —       | —     | ok (recusado, 0 pedido) |
| Usar receita (upload) de outro usuário     | —       | —      | N                   | —    | —       | —     | ok (id alheio e de outro contexto recusados) |
| Ver pedido / acompanhar                    | N       | P      | N                   | —    | —       | S     | ok (alheio 404 sem vazar; admin vê pelo /admin, não pelo web) |
| Avaliar pedido (só entregue, uma vez)      | N       | P      | N                   | —    | —       | —     | ok (não entregue, alheio e segunda vez recusados) |
| Responder troca de item                    | N       | P      | N                   | —    | —       | —     | ok |
| Pedir novamente                            | N       | P      | N                   | —    | —       | —     | ok |
| Endereços: criar, editar, padrão, excluir  | N       | P      | N                   | P    | P       | P     | ok (editar, padrão e excluir id alheio recusados) |
| Favoritar loja                             | N       | S      | —                   | S    | S       | S     | não testado (leitura: filtro por usuário) |
| Exportar meus dados                        | N       | P      | N                   | P    | P       | P     | ok no acesso; conteúdo incompleto R3-063 |
| Excluir minha conta                        | N       | P      | N                   | ?    | ?       | N     | decisão: bloqueado com pedido/corrida ativa (código novo, revalidar); resíduos R3-064, R3-065 |
| Cadastrar loja (`/cadastro-loja`)          | ?       | S      | —                   | ?    | ?       | ?     | FALHA R3-060, R3-061 (anônimo altera conta existente) |
| Cadastrar-se como entregador               | ?       | S      | —                   | ?    | ?       | ?     | FALHA R3-061 |
| Sessão em grupo "Fome" (criar, votar)      | S       | S      | —                   | S    | S       | S     | não testado (público por desenho; R3-037 da integração) |
| Inscrever push                             | N       | S      | —                   | S    | S       | S     | sem sessão 401 ok; FALHA R3-069 |
| Upload (`/api/uploads`)                    | N       | P      | —                   | P    | P       | P     | sem sessão 401, SVG/HTML/GIF 422, 9 MB 413 ok; FALHA R3-070; sucesso bloqueado (MinIO, R3-011) |

`?` = regra não está clara no código; registrar em "Decisões pendentes".
"Excluir minha conta" de quem é dono de loja ou entregador com corrida em
andamento é um caso a definir (o que acontece com a loja?).

## Loja (apps/admin, `/loja`)

| Ação                                       | Dono 1 | Dono 1 em loja 2 | Gerente | Operador | Cliente | Admin | Super | Obs.   |
| ------------------------------------------ | ------ | ---------------- | ------- | -------- | ------- | ----- | ----- | ------ |
| Ver visão geral, pedidos                   | S      | N                | S       | S        | N       | S     | S     | dono ok; cliente/dono 2 negados; admin N (R3-082) |
| Aceitar, avançar, cancelar pedido          | S      | N                | S       | S        | N       | S     | S     | ok dono/gerente/operador; dono 2 e cliente recusados; admin/super N (R3-082) |
| Separação (mercado/pesagem)                | S      | N                | S       | S        | N       | S     | S     | ok (perfil errado recusado) |
| Pausar produtos do pedido                  | S      | N                | S       | S        | N       | S     | S     | ok (pedido de outra loja: nada pausado) |
| Produtos, categorias, complementos, pizzas | S      | N                | S | N | N       | S     | S     | IDOR loja 2 ok; decisão: Operador N, hoje S por código (R3-081) |
| Importar planilha                          | S      | N                | S | N | N       | S     | S     | decisão: Operador N; hoje S por código (R3-081); runtime bloqueado |
| Horários, pausar/retomar loja, feriados    | S      | N                | S | N | N       | S     | S     | decisão: Operador N; hoje S (R3-081); bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Regras e zonas de entrega                  | S      | N                | S | N | N       | S     | S     | IDOR zona loja 2 ok; Operador hoje S (R3-081) |
| Cupons da loja                             | S      | N                | S | N | N       | S     | S     | IDOR cupom loja 2 ok; Operador hoje S (R3-081) |
| Responder avaliação                        | S      | N                | S       | S        | N       | S     | S     | IDOR ok; papel do Operador a confirmar (decisão: só pedidos) |
| Chamar entregador / cancelar corrida       | S      | N                | S       | S        | N       | S     | S     | IDOR corrida avulsa loja 2 ok |
| **Ver financeiro**                         | S      | N                | N | N | N       | S     | S     | decisão: só dono. Página barra funcionário (A8 PIE, não reaberto); runtime desta rodada bloqueado |
| Configurações (perfil, pagamento, imagens) | S      | N                | N       | N        | N       | S     | S     | ok (gerente, operador, cliente recusados no salvarImagensDaLoja); leitura da página: bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Convidar/alternar entregador próprio       | S      | N                | N       | N        | N       | S     | S     | guarda ok; FALHA R3-062 (convite altera usuário existente) |
| Contratar plano / impulsionamento          | S      | N                | N       | N        | N       | S     | S     | ok (gerente, operador, cliente recusados) |
| Loja `SUSPENDED`: qualquer ação            | N      | —                | N       | N        | —       | S     | S     | por código ok (requireStoreAccess recusa); runtime bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |

Decisão do dono (2026-11-02): Gerente opera tudo menos financeiro e configurações; Operador só pedidos (aceitar, separar, pausar item do pedido, chamar entregador); financeiro só o dono. O código ainda usa `runStoreAction` para cardápio, cupons, horários e entrega (R3-081).

Runtime desta rodada: chamadas HTTP diretas às server actions em localhost, com sessão de cada perfil gravada no banco e conferência no banco (`docs/revisao/evidencias/fase3/runtime-*.json`). Sem navegador nem emulador, por ordem do dono: o que depende de tela não foi validado.

## Entregador (`/entregador`)

| Ação                                                | Entreg. A  | A em corrida do B | Entreg. pendente/suspenso | Cliente | Dono | Obs.   |
| --------------------------------------------------- | ---------- | ----------------- | ------------------------- | ------- | ---- | ------ |
| Ver corridas disponíveis                            | S          | —                 | N                         | N       | N    | ok no acesso; FALHA R3-068 (dados do cliente antes do aceite) |
| Aceitar corrida (corrida livre)                     | S          | N (já aceita)     | N                         | N       | N    | ok (cliente, dono, admin, pendente e suspenso recusados) |
| Aceitar a mesma corrida em paralelo (2 abas, A e B) | só 1 vence | —                 | —                         | —       | —    | ok (5 rodadas, 1 vencedor cada) |
| Avançar corrida (retirado, entregue)                | P          | N                 | N                         | N       | N    | ok (corrida do B recusada; pulo recusado; clique triplo conta 1) |
| Corrida avulsa (aceitar/avançar)                    | P          | N                 | N                         | N       | N    | ok (paralelo 1 vencedor; avulsa do B recusada) |
| Alterar disponibilidade                             | S          | —                 | N                         | N       | N    | ok |
| Enviar localização                                  | P          | —                 | N                         | N       | N    | guarda ok; FALHA R3-079 (grava sem corrida); rota do app ok por leitura |

## Plataforma (`/admin`)

| Ação                                                | Admin | Super | Dono | Cliente | Obs.   |
| --------------------------------------------------- | ----- | ----- | ---- | ------- | ------ |
| Ver painel, lojas, pedidos, auditoria               | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Aprovar/recusar loja; suspender                     | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Aprovar/suspender entregador                        | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Cidades, banners, cupons, planos, pacotes           | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Campanha de notificação                             | S     | S     | N    | N       | dono, cliente, operador recusados (ok); filtro opt-in R3-072 |
| Cancelar pedido pela plataforma                     | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Moderar avaliação                                   | S     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Bloquear usuário                                    | S     | S     | N    | N       | ok (dono/cliente/operador recusados; revoga sessão por código) |
| Alterar papel para `CUSTOMER`…`COURIER`             | S     | S     | N    | N       | ok (admin altera e audita); FALHA R3-076 (admin rebaixa admin) |
| Alterar papel para `ADMIN`/`SUPER_ADMIN`            | N     | S     | N    | N       | ok (admin recusado) |
| Admin alterar o próprio papel / bloquear a si mesmo | N     | N     | —    | —       | ok (recusado) |
| Entrar como lojista (impersonation)                 | N     | S     | N    | N       | R1/PIE ok; nesta rodada bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Sair do modo lojista                                | —     | S     | —    | —       | R3-002 (não reaberto) |
| Página `/admin/sms`                                 | N     | S     | N    | N       | bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |
| Trocar a própria senha                              | S     | S     | —    | —       | não testado |
| Toda ação acima grava `AuditLog`                    | S     | S     | —    | —       | parcial: papel auditado; impersonation bloqueado: painel :3001 sem resposta durante a bateria; sem navegador por ordem do dono |

## Rotas de API

| Rota                              | Proteção esperada                                   | Teste                                       | Obs. |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------- | ---- |
| `POST /api/auth/otp/request`      | rate limit por telefone e IP                        | 4º pedido em 15 min é recusado              | rota removida (400); limite na action por código; teste de envio não feito (proibido gerar SMS) |
| `POST /api/auth/otp/verify`       | tentativas máximas, código expira                   | código errado N vezes bloqueia; reuso falha | ok: 5 erros invalidam; expirado e reuso recusados; 12 paralelos = 5 tentativas; bloqueado recusado |
| `POST /api/webhooks/pagamento`    | assinatura do provedor, idempotência                | sem assinatura → 401; replay não duplica    | ok (sem e com assinatura errada 401); replay coberto por PIE A4 |
| `POST /api/uploads` (web e admin) | sessão, tipo MIME real, tamanho, contexto permitido | SVG/HTML disfarçado de imagem é recusado    | ver linha Upload; FALHA R3-070 |
| `POST /api/push`                  | sessão                                              | sem sessão → 401                            | sem sessão 401 ok; FALHA R3-069 |
| `/api/sms/*`                      | token do app gateway                                | sem token → 401; token de outro → 401       | ok (sem token e token errado 401) |
| `GET /api/health`                 | público, sem dado sensível                          | resposta não vaza versão/segredo            | ok (sem versão nem segredo) |
