# Registro de achados — rodada 3

Um achado por linha na tabela-resumo e uma seção de detalhe por achado.
Estados: **aberto** → **reproduzido** → **corrigido** → **verificado** (só o
agente `verificador` marca) · ou **descartado** (falso positivo, com motivo) ·
ou **pendente** (depende de decisão ou de ambiente, com motivo).

Os achados R3-001 a R3-010 vêm da leitura inicial e das varreduras de
2026-10-31 (`scripts/auditoria/`). Os marcados _a confirmar_ ainda não foram
reproduzidos em runtime: a Fase 2 confirma ou descarta.

## Resumo

| Id      | Sev. | Área         | Título                                                                                     | Estado    | Commit | Evidência |
| ------- | ---- | ------------ | ------------------------------------------------------------------------------------------ | --------- | ------ | --------- |
| R3-001  | S1   | LGPD         | Aceite de termos do cliente nunca é gravado; `ConsentRecord` sem uso                       | aberto    |        |           |
| R3-001b | S2   | LGPD         | Pedidos do titular (`DataRequest`) sem tela de atendimento; exportação não registra pedido | aberto    |        |           |
| R3-002  | S2   | Admin        | Super admin entra no "modo lojista" e não tem como sair                                    | aberto    |        |           |
| R3-003  | S2   | Entregador   | Localização do entregador pela metade                                                      | aberto    |        |           |
| R3-004  | S2   | Financeiro   | Repasses (`Payout`) exibidos e nunca gerados                                               | aberto    |        |           |
| R3-005  | S1   | Permissão    | Operador da loja vê o financeiro (a confirmar)                                             | aberto    |        |           |
| R3-006  | S2   | Cadastro     | Admin aprova documentos que ninguém consegue enviar                                        | aberto    |        |           |
| R3-007  | S1   | LGPD         | Loja registra aceite de termos em nome do entregador convidado                             | aberto    |        |           |
| R3-008  | S2   | LGPD         | Campanhas sem checagem de consentimento de marketing (a confirmar)                         | aberto    |        |           |
| R3-009  | S3   | Código morto | Fila `reports` declarada e nunca usada                                                     | aberto    |        |           |
| R3-010  | —    | Triagem      | Valores de enum nunca usados (lista abaixo)                                                | aberto    |        |           |
| R3-011  | S1   | Infra        | Imagem do MinIO fixada no compose não pode mais ser baixada                                | aberto    |        | fase0     |
| R3-012  | S2   | Dev          | Worker e realtime não sobem com `pnpm dev`                                                 | corrigido |        | fase0     |
| R3-013  | S1   | Infra        | Redis com `allkeys-lru` pode descartar jobs do BullMQ                                      | aberto    |        | fase0     |

| R3-014  | S1   | Endereço     | Endereço cadastrado no site não grava `neighborhoodId`: loja por bairro recusa a entrega   | reproduzido |      | fase2/C1  |
| R3-015  | S0   | Cupom        | Cupom de frete grátis zera a taxa e desconta a taxa de novo do total                       | reproduzido |      | fase2/C11 |
| R3-016  | S2   | Pizza        | Item de pizza do pedido sem `pizzaSizeId`: "Pedir novamente" descarta a pizza              | reproduzido |      | fase2/C6  |
| R3-017  | S1   | Entrega      | Zona do painel e endereço sem bairro casam na primeira zona: taxa errada                   | reproduzido |      | fase2/L8  |
| R3-018  | S1   | Cadastro     | Cadastro anônimo de entregador altera nome, papel e Pix de conta existente pelo telefone   | aberto      |      | fase2/E1  |
| R3-019  | S2   | Datas        | Data sem hora do painel vira 00:00 UTC: cupom e banner terminam ou começam às 21h da véspera | reproduzido |    | Vitest    |
| R3-020  | S2   | Campanhas    | Pacote de destaque em categoria/busca e posição do banner não têm efeito; site não conta métrica | aberto |       | código    |
| R3-021  | S2   | Realtime     | Reconectar o socket não recarrega a tela: evento perdido na queda não volta                | aberto      |      | código    |
| R3-022  | S2   | Entregador   | Painel do entregador não ouve `order:cancelled`: corrida cancelada continua na tela        | aberto      |      | código    |
| R3-023  | S2   | Contadores   | `Store.orderCount` e `Product.soldCount` nunca incrementam; vitrine e busca ordenam por eles | reproduzido |    | fase2/X1  |
| R3-024  | S2   | Pagamento    | Pagamento na entrega nunca vira pago: `PENDING` para sempre depois de `DELIVERED`          | reproduzido |      | fase2/X1  |
| R3-025  | S2   | Aviso        | Pedido novo não gera aviso imediato à loja (só socket e lembrete de 3 min)                 | reproduzido |      | fase2/C2  |
| R3-026  | S1   | Pix          | Botão "Pedido recebido" tira Pix da chave de "aguardando" sem conferir nem marcar pago     | reproduzido |      | fase2/C5  |
| R3-027  | S2   | Checkout     | Transação do pedido estoura o limite de 5 s com pedidos simultâneos                        | reproduzido |      | fase2/X-concorrencia |
| R3-028  | S1   | Permissão    | Operador e Gerente editam cardápio, cupons, horários e entrega (decisão: Operador só pedidos) | aberto    |      | código    |
| R3-029  | S2   | Documentos   | Sem documento de farmácia (licença, farmacêutico); entregador tem tipos mas o site não envia | aberto    |      | código    |
| R3-030  | S2   | Termos       | Versão dos termos é constante no código; não há publicação no admin nem novo aceite por tela | aberto    |      | código    |
| R3-031  | S2   | Rastreio/ETA | Sem ETA de entrega nem distância da corrida; posição só chega pela API nova                 | aberto      |      | código    |

> Faixa R3-032 a R3-059 livre para a revisão de integração.
> Faixa R3-060 a R3-099 reservada à revisão de segurança e LGPD, em andamento.

## Detalhes

### R3-001 — Aceite de termos do cliente nunca é gravado

- **Onde:** `apps/web/src/app/entrar/actions.ts:35` afirma que "nome e termos
  vêm depois, no checkout", mas `apps/web/src/app/checkout/actions.ts` não
  grava `acceptedTermsAt`/`acceptedPrivacyAt`. Loja (`cadastro-loja/actions.ts:102`)
  e entregador (`entregador/actions.ts:57`) gravam; cliente não.
  O modelo `ConsentRecord` (histórico com versão e IP) não é gravado nem lido
  em lugar nenhum fora da exportação.
- **Por que importa:** LGPD art. 8º §2º — cabe ao controlador provar o
  consentimento/ciência. Sem registro não há prova de qual versão foi aceita.
- **Reproduzir:** login de cliente novo + pedido completo; consultar
  `User.acceptedTermsAt` e `ConsentRecord` daquele usuário → ambos vazios.
- **Correção esperada:** gravar aceite (data, versão, IP) no momento em que o
  cliente realmente vê o aviso, de preferência em `ConsentRecord`, e preencher
  os campos de `User` para compatibilidade. Definir onde fica a versão vigente
  dos termos (constante em `packages/shared`?).

### R3-001b — Pedidos do titular sem atendimento

- **Onde:** `excluirMinhaConta` cria `DataRequest`; nenhuma tela ou job lê
  `DataRequest`. `exportarMeusDados` não cria `DataRequest` (o valor
  `DataRequestType.EXPORT` nunca é usado).
- **Correção esperada:** registrar também a exportação; tela em `/admin` para
  listar e concluir pedidos (ou ao menos registro auditável). Decidir com o
  controlador se a exclusão é imediata (como hoje) e o `DataRequest` é só
  prova.

### R3-002 — Não há como sair do "modo lojista"

- **Onde:** `apps/admin/src/app/admin/lojas/actions.ts` exporta
  `sairDoModoLojista`, mas nenhuma tela a chama. `entrarComoLojista` é usada em
  `admin/lojas/[id]/acoes-da-loja.tsx:224`. O `CurrentUser.impersonatedBy`
  existe, mas nenhuma tela do `/loja` mostra que a sessão é de impersonation.
- **Efeito:** o super admin fica operando como lojista até o cookie expirar
  (1 h) ou apagar cookies; o `ImpersonationLog` nunca recebe `endedAt`.
- **Reproduzir:** super admin → `/admin/lojas/[id]` → "Entrar como lojista" →
  procurar como voltar.
- **Correção esperada:** faixa fixa no `loja-shell` quando `impersonatedBy`
  estiver presente ("Você está vendo como {loja} — Sair"), chamando
  `sairDoModoLojista`.

### R3-003 — Localização do entregador pela metade

- **Onde:** `apps/admin/src/app/entregador/actions.ts` `atualizarLocalizacao`
  publica `REALTIME_EVENTS.courierLocation`; nenhuma tela chama a ação e
  nenhuma tela escuta o evento.
- **Decisão pendente:** completar (envio periódico pelo navegador do
  entregador durante a corrida + mapa/ETA para o cliente e loja) ou remover.
  Se completar, ver LGPD M5 (só durante corrida, sem histórico).

### R3-004 — Repasses exibidos e nunca gerados

- **Onde:** `apps/admin/src/app/loja/financeiro/page.tsx:66` e
  `admin/financeiro/page.tsx` leem `prisma.payout`; nada grava `Payout`.
- **Efeito:** a área de repasses fica sempre vazia; a loja não sabe quanto vai
  receber. Verificar também `SettlementMode.PLATFORM_COLLECTS` (nunca usado).
- **Decisão pendente:** como funciona o repasse hoje (a loja recebe direto?).
  Se a loja recebe direto, a tela não deveria prometer repasse.

### R3-005 — Operador da loja vê o financeiro (a confirmar)

- **Onde:** `packages/auth/src/guards.ts` documenta financeiro como ação de
  dono; `apps/admin/src/app/loja/financeiro/page.tsx` usa `getStoreContext()`
  sem checar `staffRole`; o layout de `/loja` libera qualquer membro.
- **Reproduzir:** criar operador da loja 1 no seed:e2e, entrar, abrir
  `/loja/financeiro`.

### R3-006 — Documentos de cadastro sem envio

- **Onde:** `admin/entregadores/page.tsx:60` e `admin/lojas/[id]/page.tsx:49`
  exibem `documents`; `admin/entregadores/actions.ts:50` aprova
  `courierDocument`. Nenhum código cria `StoreDocument` ou `CourierDocument`;
  `MediaContext.STORE_DOCUMENT`/`COURIER_DOCUMENT` nunca são usados.
- **Efeito:** a plataforma aprova loja e entregador sem documento, embora a
  tela de aprovação sugira o contrário.
- **Decisão pendente:** exigir documentos (upload privado no cadastro) ou
  tirar a seção da tela de aprovação.

### R3-007 — Aceite gravado por terceiro

- **Onde:** `apps/admin/src/app/loja/entregadores/actions.ts:65-66`: ao convidar
  um entregador, a loja cria o usuário com `acceptedTermsAt` e
  `acceptedPrivacyAt` = agora.
- **Por que importa:** o aceite precisa ser do titular (LGPD art. 8º). Correção
  esperada: deixar nulo e pedir o aceite no primeiro acesso do entregador.

### R3-008 — Campanha sem consentimento de marketing (a confirmar)

- **Onde:** `apps/admin/src/app/admin/notificacoes/actions.ts` e o worker de
  campanhas. Conferir por qual canal saem (push, WhatsApp) e se há filtro de
  opt-in/opt-out. Push depende de permissão do navegador; WhatsApp promocional
  sem opt-in é problema também perante a Meta.

### R3-009 — Fila `reports` sem uso

`QUEUES.reports` em `packages/shared/src/constants/index.ts:102`, sem produtor
nem worker. Remover ou registrar como funcionalidade futura.

### R3-010 — Valores de enum nunca usados (triagem)

Cada um pode ser regra de negócio que ficou pela metade. Veredito por item:

| Valor                                            | Hipótese                                              | Veredito |
| ------------------------------------------------ | ----------------------------------------------------- | -------- |
| `PaymentStatus.ON_DELIVERY`                      | pagamento na entrega nunca marcado com status próprio |          |
| `SettlementMode.PLATFORM_COLLECTS`               | ligado a R3-004                                       |          |
| `SubscriptionStatus.PAST_DUE`                    | cobrança de plano nunca marca inadimplência?          |          |
| `NotificationChannel.SMS`                        | canal previsto, não implementado                      |          |
| `NotificationStatus.QUEUED`/`READ`               | log de notificação sem ciclo completo                 |          |
| `MediaContext.CATEGORY_ICON`/`PIZZA_FLAVOR`      | upload de ícone de categoria/foto de sabor sem tela   |          |
| `MediaContext.STORE_DOCUMENT`/`COURIER_DOCUMENT` | R3-006                                                |          |
| `DataRequestType.EXPORT`                         | R3-001b                                               |          |

### R3-011 — Imagem do MinIO não baixa mais

- **Onde:** `docker-compose.yml` (`minio` e `minio-init`, `quay.io/minio/*:RELEASE.2025-*`).
- **Observado (2026-10-31):** `docker compose up minio` → `401 UNAUTHORIZED`
  no quay.io; `minio/minio` no Docker Hub → "repository does not exist". O
  MinIO deixou de publicar imagens da edição comunitária.
- **Efeito:** a VPS atual funciona enquanto a imagem estiver em cache; um
  servidor novo, um `docker system prune` ou uma restauração de desastre não
  sobe o storage — uploads, fotos de produto e receitas param.
- **Contorno usado na revisão:** SeaweedFS (`chrislusf/seaweedfs`, API S3) na
  porta 9000, com o bucket criado por script.
- **Decisão pendente:** trocar o storage (SeaweedFS, Garage, RustFS, ou S3
  gerenciado) ou manter a imagem num registry próprio. Afeta produção; precisa
  de aval antes de mexer no compose.

### R3-012 — Worker e realtime não sobem em desenvolvimento

- **Observado:** `pnpm dev` sobe web e admin, mas:
  - realtime: `Variável de ambiente ausente: REDIS_URL` — os apps Next carregam
    o `.env` da raiz, o realtime e o worker não;
  - worker: `SyntaxError: '@rapidinho/services' does not provide an export
named 'capturarErro'` — o worker é ESM (`"type": "module"`) e importa
    `@rapidinho/services` e `@rapidinho/database`, que eram tratados como
    CommonJS pelo `tsx`; o Node não enxerga os nomes reexportados com
    `export *`. Em produção não aparece porque o esbuild empacota tudo.
- **Efeito:** em dev nenhum job roda (expiração de pedido, lembrete, imagens,
  campanhas, cobranças) e não há tempo real — metade dos fluxos não pode ser
  validada localmente.
- **Correção:** `"type": "module"` em `packages/services` e
  `packages/database`; seeds trocam `__dirname` por `import.meta.dirname`;
  scripts `dev` do worker e do realtime passam `--env-file-if-exists=../../.env`.
- **Validação:** os quatro processos sobem (`/api/health` 200 nos dois apps,
  handshake do Socket.io 200, worker "ouvindo filas"); `pnpm typecheck` e
  `pnpm test` verdes; `pnpm db:seed` e `db:seed:e2e` rodam; build do worker e
  do realtime ok. Falta: `pnpm build` completo dos apps Next (verificador).

### R3-013 — Redis pode descartar jobs

- **Onde:** `docker-compose.yml:238`: `--maxmemory 256mb --maxmemory-policy allkeys-lru`.
- **Observado:** o BullMQ avisa no log do worker, a cada conexão:
  `IMPORTANT! Eviction policy is allkeys-lru. It should be "noeviction"`.
- **Efeito:** quando o Redis encher, ele apaga chaves quaisquer — inclusive
  jobs agendados de expiração de pedido e cobrança, e o estado das filas.
  Falha silenciosa: o pedido não expira, a cobrança não sai.
- **Correção esperada:** `noeviction` (o rate limit e o cache precisam de TTL
  próprio, que já usam?) ou separar o Redis das filas do Redis de cache.
  Mexe em produção: confirmar antes.
- **Nota 2026-11-02:** o Redis local ainda responde `allkeys-lru` e o worker
  repete o aviso do BullMQ; a correção da PIE (M5) não chegou ao container de dev.

### Achados da revisão de integração (R3-014 a R3-031), 2026-11-02

Base: `ab12cb9` mais o trabalho não commitado da frente do app (regras movidas
para `packages/services/src/regras`). Os caminhos citam o lugar onde a regra
mora hoje. Por ordem do dono, nada foi executado em navegador depois das 20h40:
a prova é HTTP em localhost (server action chamada direto, sessão criada por
SQL), `tsx` sobre as regras com banco, Redis e Socket.io reais, Vitest e
leitura. As corridas de Playwright feitas antes da ordem estão em `fase2/*/passos.jsonl`;
os specs foram retirados da suíte porque não podem mais rodar.
Reprodução pura: `packages/shared/src/domain/r3-achados.test.ts` (`it.fails`).

#### R3-014 — Endereço do site sem bairro cadastrado (S1)

- **Onde:** `apps/web/src/app/enderecos/novo/formulario.tsx:72-89` usa
  `datalist` de texto e não envia `neighborhoodId`; `apps/web/src/app/enderecos/actions.ts`
  repassa o que vem. `checkout.ts` (regras) compara `endereco.neighborhoodId`
  com a zona.
- **Reproduzir:** `salvarEnderecoDoCliente` com o formulário do site
  (rua, bairro "Centro", referência) e pedido no Supermercado Palmital (BY_ZONE).
- **Observado:** endereço gravado com `neighborhoodId` nulo; pedido recusado
  com "Esta loja ainda não entrega no bairro selecionado" (`fase2/C1/http.jsonl`).
  O seed preenche o campo, por isso o e2e antigo não pega.
- **Efeito:** todo cliente novo fica sem conseguir pedir nas 5 lojas por bairro.

#### R3-015 — Frete grátis cobra a taxa a menos duas vezes (S0, perda de dinheiro)

- **Onde:** `packages/shared/src/domain/coupon.ts:77-83` devolve
  `discountCents = taxa` e `freeDelivery`; `packages/services/src/regras/checkout.ts:200-207`
  usa o desconto E zera a taxa.
- **Observado:** subtotal 83,70, taxa 5,00, cupom FRETEGRATIS → gravado
  taxa 0, desconto 5,00, total 78,70; `payments.amountCents` e `CouponRedemption`
  com o mesmo valor (`fase2/C11/http.jsonl`). Vitest: `R3-015`.
- **Efeito:** cada uso tira a taxa do subtotal da loja.

#### R3-016 — Pizza não volta no "Pedir novamente" (S2)

- **Onde:** criação do item em `regras/checkout.ts` (por volta da linha 618)
  grava `pizzaSizeName` mas não `pizzaSizeId` nem `pizzaExtraId`; `regras/pedidos.ts:repetirPedido`
  pula item sem `productId` e sem `pizzaSizeId`.
- **Observado:** item `pizzaSizeId` vazio; repetir → "Nenhum item deste pedido
  está disponível agora." (`fase2/C6`). Preço gravado (54,00, regra maior preço) bate.

#### R3-017 — Zona sem bairro casa com endereço sem bairro (S1)

- **Onde:** `packages/shared/src/domain/delivery-fee.ts` procura
  `zone.neighborhoodId === input.neighborhoodId` (null = null);
  `apps/admin/src/app/loja/entrega/actions.ts` (`zonaSchema`) grava só o nome;
  `admin/cidades` não cria bairros.
- **Observado:** zonas "Centro" 3,00 e "Vila Rural" 9,00 criadas como o painel
  grava; cliente em Vila Rural paga 3,00 (`fase2/L8`, tsx e Playwright). Vitest: `R3-017`.
- **Junto com R3-014:** o modo por bairro só funciona com dados do seed.

#### R3-018 — Cadastro anônimo de entregador sobre conta alheia (S1)

- **Onde:** `apps/web/src/app/entregador/actions.ts:50-61` faz `upsert` pelo
  telefone com `update: { name }`, e `:95-97` troca `CUSTOMER` por `COURIER`;
  grava também a chave Pix informada por quem preencheu.
- **Reproduzir:** enviar o formulário público com o telefone de um cliente existente. Confirmado por leitura; a chamada HTTP direta não remontou o FormData do `useActionState` (o Next devolveu todos os campos como ausentes), então falta a prova em runtime.
- **Efeito:** qualquer pessoa renomeia a conta de outra, muda o papel (o app
  passa a tratá-la como entregador) e associa uma chave Pix de terceiro a um
  cadastro que a plataforma vai aprovar. Mesmo padrão que a PIE apontou no
  cadastro de loja (R4); o do entregador não foi corrigido.

#### R3-019 — Datas do painel em UTC (S2)

- **Onde:** `couponSchema`/`bannerSchema` (`packages/shared/src/schemas/admin.ts:72,100`)
  com `z.coerce.date()` sobre `<input type="date">` (`admin/cupons/cupom-dialog.tsx:163`,
  `loja/cupons/gerenciador.tsx:135`, `admin/banners/banner-dialog.tsx:133`).
- **Observado:** "2026-11-10" → 09/11 21:00 em Brasília. Cupom com fim no dia
  10 morre na véspera; banner com início no dia 10 entra no ar no dia 9.

#### R3-020 — Campanhas: o que o painel vende e não acontece (S2)

- **Banner:** a home filtra ativo, período e cidade corretamente (`regras/catalogo.ts:128`).
  `placement` é ignorado (banner de busca aparece na home) e `storeId` não vira
  destino. Impressões e cliques: só a rota nova do app chama `contarNoBanner`;
  o site não conta nada, e a tela do admin mostra taxa de clique zero.
- **Impulsionamento:** só `HOME_HIGHLIGHT` tem efeito (`regras/catalogo.ts:154`).
  "Destaque na categoria" (R$ 59,90) e "Prioridade na busca" são contratados
  sem mudar nada para o cliente; `StoreBoost.impressions/clicks` não são contados.
- **Desconto combinado lojista + admin:** não existe. Cupom é de loja
  (custeado pela loja) ou da plataforma; um pedido aceita um cupom só, e o
  banner só "cita" um cupom pelo `?cupom=` do link. Ver decisão 8.

#### R3-021 — Reconexão sem recarga (S2)

- **Onde:** `packages/ui/src/hooks/use-realtime.ts:68-76`: no `connect` só
  reinscreve. Evento publicado durante a queda se perde (o `connectionStateRecovery`
  não cobre o adapter de Redis quando a sala some). Nenhuma tela faz `refresh`
  ao reconectar nem tem polling de reserva. Runtime bloqueado (depende de tela).

#### R3-022 — Corrida cancelada fica na tela do entregador (S2)

- **Onde:** `apps/admin/src/app/entregador/painel.tsx:108-112` ouve só
  `deliveryAssigned`, `deliveryStatusChanged`, `orderStatusChanged`; o
  cancelamento publica `orderCancelled` no canal do entregador
  (`loja/pedidos/actions.ts:362`). Vale para o app: o contrato precisa tratar o evento.

#### R3-023 — Contadores mortos (S2)

- `Store.orderCount` e `Product.soldCount` só existem no seed. Pedido entregue
  pela jornada X1: 0 → 0 nos dois. A vitrine (`orderCount`), a busca, o "pedir
  por lista" e "produtos da loja" (`soldCount`) ordenam por esses campos.

#### R3-024 — Pagamento na entrega nunca fecha (S2)

- Dinheiro e cartão na entrega: `payments.status` fica `PENDING` e `paidAt`
  nulo depois de `DELIVERED` (X1). Nenhum caminho grava `PAID` nem usa
  `ON_DELIVERY`. Financeiro e exportação não distinguem recebido de pendente.

#### R3-025 — Loja não é avisada do pedido novo (S2)

- Pedido criado: evento `order:created` chega ao canal da loja (provado com
  socket real), mas `notification_logs` fica vazio; o primeiro aviso é o
  lembrete do worker em 3 min (provado: WhatsApp fake às 3 min, um por membro).
  Com a tela fechada o lojista só sabe pelo lembrete.

#### R3-026 — Pix da chave liberado sem conferência (S1)

- **Onde:** `loja/pedidos/painel-de-pedidos.tsx:636-645` mostra os botões de
  `nextStatuses(PENDING_PAYMENT)` no cartão de andamento; `mudarStatusDoPedido`
  aceita `PENDING_PAYMENT → RECEIVED` sem tocar no pagamento.
- **Observado (HTTP):** pedido Pix → "Pedido recebido" → `orders.status=RECEIVED`,
  `payments.status=PENDING`. O lojista pula o "Recebi o Pix" sem perceber; o
  pedido segue como não pago até o fim (e cai em R3-024).
- Também: Pix na chave não tem expiração (decisão já registrada no código); o
  pedido abandonado fica em "Pix para conferir" até alguém recusar.

#### R3-027 — Timeout da transação do pedido (S2)

- `regras/checkout.ts:571`: `$transaction` interativa com o padrão de 5 s e
  várias consultas em série (estoque por produto, itens, complementos,
  cupom, carrinho). Três pedidos simultâneos com o banco sob carga:
  "Transaction already closed ... 6271 ms" e o cliente recebe a falha
  genérica (`fase2/X-concorrencia`). A última unidade de estoque foi
  disputada corretamente (um só levou). Idempotência por chave: dois envios
  com a mesma chave devolvem o mesmo pedido.

#### R3-028 — Papéis da equipe contra a decisão do dono (S1)

- **Decisão:** dono tudo; Gerente opera sem financeiro; Operador só pedidos.
- **Hoje:** `runStoreAction` (qualquer membro) em produtos, importação,
  categorias, complementos, pizzas, horários, entrega, cupons, corridas e
  avaliações; `runStoreOwnerAction` em configurações, entregadores e
  impulsionar. Não há distinção entre Gerente e Operador em nenhuma action
  (`grep MANAGER` só acha um rótulo em `admin/lojas/[id]/page.tsx:225`).
  O Operador altera preço, cria cupom e muda a taxa de entrega.

#### R3-029 — Documentos contra a decisão do dono (S2)

- Entregador: a regra nova aceita `CNH`, `CRLV`, `OUTRO` (`shared/app-api/tipos.ts:999`);
  o cadastro do site não envia nada e a aprovação passa sem documento.
- Farmácia: `StoreDocument` sem tipo, sem envio e sem exigência para
  `segment = PHARMACY` (licença sanitária, CRF do farmacêutico).

#### R3-030 — Termos publicados no admin (S2)

- A versão é `VERSAO_DOS_TERMOS` em `packages/shared/src/constants/index.ts:44`;
  o texto vive nas páginas `/termos` e `/privacidade`. Não há modelo nem tela
  no admin para publicar versão; o novo aceite só acontece no próximo login
  (o app já recebe `termosPendentes`).

#### R3-031 — Rastreio e ETA (S2)

- Posição: a regra nova grava e publica no canal do pedido só durante a
  corrida e apaga fora dela (`regras/entregador.ts:232-276`), conforme LGPD M5.
  O painel web do entregador continua sem chamar a action (R3-003).
- Falta para Google Maps: ETA (não há cálculo nem campo de chegada prevista;
  `estimatedReadyAt` é só preparo), `Delivery.distanceMeters` nunca é gravado,
  a loja não tem coordenada obrigatória no cadastro, e o endereço do site não
  grava latitude/longitude (R3-014). Chave do Maps não existe no `env`.

## Fila da varredura (Fase 1)

Saída integral de `node scripts/auditoria/mapa-de-acoes.mjs --suspeitas` e
`node scripts/auditoria/fantasmas.mjs` a ser triada item a item. Cole aqui o
veredito de cada linha (bug / pela metade / morto / falso positivo + motivo).

Triagem de 2026-11-02 sobre `ab12cb9`. O que a banca PIE já fechou não foi reaberto.

### `fantasmas.mjs` (46 pontos)

| Item                                                                                 | Veredito       | Motivo                                                                                                                                          |
| ------------------------------------------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Modelo sem escrita: `Neighborhood`                                                   | pela metade    | só o seed grava: `admin/cidades/actions.ts` não cria bairro, e cidade nova nasce sem nenhum (R3-017)                                          |
| Modelo sem escrita: `Account`, `VerificationToken`                                   | falso positivo | tabelas do adaptador do Auth.js                                                                                                                 |
| Modelo sem escrita: `StoreCategory`                                                  | falso positivo | catálogo do seed; o cadastro só referencia                                                                                                      |
| Modelo sem escrita: `StoreDocument`                                                  | pela metade    | R3-006 / PIE M25                                                                                                                                |
| Modelo sem escrita: `StoreStaff`                                                     | falso positivo | escrita aninhada em `cadastro-loja/actions.ts:184`; falta de tela é PIE M23                                                                     |
| Modelo sem escrita: `CartItem*`, `OrderItem*`                                        | falso positivo | escritas aninhadas no carrinho e no checkout                                                                                                    |
| Modelo sem escrita: `Payout`                                                         | fora de escopo | repasse não faz parte do modelo comercial; PIE A20                                                                                              |
| Modelo sem escrita: `PlatformSetting`                                                | morto          | sem leitura nem escrita em nenhum app                                                                                                           |
| Sem leitura direta: `Account`, `VerificationToken`, `Session`                        | falso positivo | adaptador do Auth.js e `packages/auth`                                                                                                          |
| Sem leitura direta: `Neighborhood`, `ProductComplementGroup`, `PizzaFlavorPrice`     | falso positivo | lidos por relação                                                                                                                               |
| Sem leitura direta: `CartItem*`, `OrderItem*`, `CravingVote`, `CourierDocument`      | falso positivo | lidos por relação                                                                                                                               |
| Sem leitura direta: `StoreDocument`                                                  | pela metade    | só a tela de aprovação, sempre vazia (R3-006)                                                                                                   |
| Sem leitura direta: `OrderStatusHistory`                                             | falso positivo | lido em `pedidos/[id]/page.tsx:79` e `admin/pedidos/[id]`                                                                                       |
| Sem leitura direta: `PaymentEvent`                                                   | pela metade    | só deduplica webhook; ninguém consulta. Irrelevante sem pagamento online                                                                        |
| Sem leitura direta: `NotificationLog`                                                | pela metade    | nada lê: sem central de avisos no app e sem fiscalização de entrega (`QUEUED`/`READ` nunca usados). Ver R3-025                                   |
| Sem leitura direta: `DataRequest`                                                    | pela metade    | PIE M3: tela de atendimento pendente                                                                                                            |
| Sem leitura direta: `PlatformSetting`                                                | morto          | idem acima                                                                                                                                      |
| Fila `reports`                                                                       | morto          | R3-009                                                                                                                                          |
| Evento `courierLocation`                                                             | pela metade    | R3-003; publicado só no canal do entregador no site; a regra nova publica no do pedido (R3-031)                                                                                    |
| Ação `sairDoModoLojista`                                                             | pela metade    | R3-002                                                                                                                                          |
| Ação `atualizarLocalizacao`                                                          | pela metade    | R3-003                                                                                                                                          |
| Enum `MediaContext.CATEGORY_ICON`, `PIZZA_FLAVOR`                                    | pela metade    | proporção e rótulo existem, sem campo no schema nem tela de envio                                                                               |
| Enum `MediaContext.STORE_DOCUMENT`, `COURIER_DOCUMENT`                               | pela metade    | R3-006                                                                                                                                          |
| Enum `PaymentStatus.ON_DELIVERY`                                                     | bug            | R3-024                                                                                                                                          |
| Enum `SettlementMode.PLATFORM_COLLECTS`                                              | morto          | o modelo comercial não tem pagamento online; só o texto do checkout o compara                                                                   |
| Enum `SubscriptionStatus.PAST_DUE`                                                   | morto          | `suspenderInadimplentes` age pela fatura e suspende a loja; o status intermediário nunca é gravado                                              |
| Enum `NotificationStatus.QUEUED`, `READ`                                             | pela metade    | o log nasce `SENT`/`FAILED`, sem ciclo                                                                                                          |

### `mapa-de-acoes.mjs --suspeitas` (27 linhas)

| Ação                                                                         | Veredito       | Motivo                                                                                                       |
| ---------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| `adicionarAoCarrinho`, `pedirNovamente` (`cartItem.findFirst`)               | falso positivo | `cartId` sai do `upsert` por `userId`                                                                        |
| `finalizarPedido`                                                            | falso positivo | carrinho por usuário, endereço com `userId` e `cityId`, receita com `uploadedById`. Outro defeito: R3-015     |
| `salvarEndereco`                                                             | falso positivo | escopo correto; o defeito é o campo descartado (R3-014)                                                      |
| `alternarFavorito`                                                           | falso positivo | loja pública, favorito filtrado por usuário                                                                  |
| `anexarComprovanteDoPix`                                                     | falso positivo | pedido por `userId`, mídia por `uploadedById`                                                                |
| `sair` (web e admin), `autenticar`, `conferirSms`                            | falso positivo | públicas por natureza, com limite por telefone e IP                                                          |
| `pedirMinhaCidade`                                                           | falso positivo | limite de 8 por hora por IP                                                                                  |
| `montarPedidoPorLista`                                                       | falso positivo | só lê catálogo público; `colocarListaNoCarrinho` exige sessão                                                |
| `criarSessaoEmGrupo`, `entrarNaSessao`, `votar`, `placarDaSessao`            | S3             | públicas de propósito, sem limite por IP (S3, sem id próprio). `id` da sessão é o segredo do link                        |
| `participanteAtual`                                                          | falso positivo | lê o próprio cookie                                                                                          |
| `sairDoModoLojista`                                                          | falso positivo | filtra pelo cookie e pelo ator; a pendência é a tela (R3-002)                                                |
| `avancarCorrida`                                                             | falso positivo | a entrega é buscada com `courierId`                                                                          |
| `contratarPlano`, `contratarImpulsionamento`                                 | falso positivo | plano e pacote são catálogo global; a loja vem do vínculo. Efeito do pacote: R3-020                          |
| `pausarProdutosDoPedido`, `atualizarProduto`, `reordenarCategorias`          | falso positivo | ids filtrados pela loja antes da escrita                                                                     |
| `importarPlanilha`                                                           | falso positivo | `existenteId` sai de mapas montados só com produtos da loja                                                  |

## Decisões pendentes (para o responsável pelo produto)

1. R3-003: completar ou remover a localização do entregador?
2. R3-004: como o dinheiro chega à loja hoje? A tela de repasses deve existir?
3. R3-006: documentos são obrigatórios para aprovar loja/entregador?
4. Matriz: o que Gerente e Operador podem fazer (cardápio, horários, entrega, cupons, financeiro)?
5. Exclusão de conta de dono de loja ou entregador com corrida ativa: bloquear, transferir ou encerrar?
6. Versão vigente dos termos e da política: quem define e onde fica?
7. (2026-11-02, decisões do dono recebidas) Firebase para push, rastreio com Google Maps, documentos só de farmácia e entregador, papéis da equipe, exclusão bloqueada com atividade e termos publicados no admin: o que falta está em R3-028 a R3-031. A exclusão bloqueada já está em `regras/conta.ts:18` e foi provada (cliente com pedido ativo e dono com pedido na loja recusados; sem atividade, anonimiza e derruba as sessões).
8. Desconto combinado: lojista e plataforma podem dividir um cupom? Hoje não existe custeio compartilhado nem dois cupons no mesmo pedido (R3-020).
9. Entregador offline pode aceitar corrida? Hoje pode (`isOnline` não é conferido no aceite).
10. Pix na chave da loja sem prazo: pedido abandonado deve expirar sozinho depois de X horas?

## Segurança e LGPD — achados R3-060 a R3-082 (revisor-seguranca, 2026-11-02)

Runtime só por HTTP direto em localhost (sem navegador, sem emulador, OTP nunca enviado: códigos inseridos por hash no banco local). Evidências em `docs/revisao/evidencias/fase3/`.

| Id | Sev. | Área | Título | Estado | Evidência |
| --- | --- | --- | --- | --- | --- |
| R3-060 | S0 | Conta | Cadastro de loja anônimo cria conta com senha em telefone alheio; dono real entra na mesma conta e o atacante lê os dados dele | reproduzido | runtime-cadastro-entregador.json |
| R3-061 | S0 | Conta | `/entregador` e `/cadastro-loja` sem login renomeiam e mudam o papel de conta existente (inclusive ADMIN) e gravam Pix do atacante | reproduzido | runtime-cadastro-entregador.json |
| R3-062 | S1 | LGPD | Convite de entregador renomeia usuário existente e o ativa sem aceite do titular | reproduzido | runtime-cadastro-entregador.json |
| R3-063 | S1 | LGPD | Exportação omite favoritos, receitas, comprovantes, push, CPF, opt-in, CityInterest e outros | reproduzido | runtime-lgpd.json, export-exemplo-sintetico.json |
| R3-064 | S1 | LGPD | Exclusão deixa CPF, receita e comprovante (storage nunca apagado), OTP, CityInterest, dados do entregador e do dono | reproduzido | runtime-lgpd.json |
| R3-065 | S1 | Play/LGPD | Sem link público de exclusão; política de privacidade desatualizada | aberto | leitura + GET |
| R3-066 | S2 | Realtime | Socket.io reflete qualquer Origin; token de canal de 8 h sem revogação | reproduzido (parcial) | runtime-api.txt |
| R3-067 | S1 | Receita | URL assinada aponta para host interno; link de 5 min em tela aberta o dia todo; cache público; sem trilha de acesso | reproduzido offline | runtime-midia (cálculo) |
| R3-068 | S1 | LGPD | Entregador vê endereço do pedido e nome e telefone da avulsa antes de aceitar | reproduzido | runtime-lgpd.json |
| R3-069 | S2 | Push | `/api/push` aceita endpoint interno (SSRF cego) e troca o dono da inscrição | reproduzido | runtime-api.txt |
| R3-070 | S2 | Upload | Qualquer usuário sobe imagem em contexto público (produto, banner) | reproduzido até o storage | runtime-api.txt |
| R3-071 | S2 | Dinheiro | Limite de cupom fora da transação (M21 PIE ainda aberto) | não reproduzido (R3-077) | leitura |
| R3-072 | S2 | LGPD | Nada grava `marketingOptIn`; sem opt-in nem opt-out (reavalia R3-008) | aberto | leitura |
| R3-073 | S2 | LGPD | `/entregador` grava aceite sem aviso; cadastros sem ConsentRecord; nova versão dos termos sem novo aceite | aberto | leitura |
| R3-074 | S2 | LGPD | Sem rotina nem prazo de retenção (OTP, sessões, receitas, notificações) | aberto | banco local |
| R3-075 | S2 | Infra | Backup sem cifragem nem permissão restrita | aberto | leitura |
| R3-076 | S2 | Admin | ADMIN rebaixa outro ADMIN | reproduzido | matriz |
| R3-077 | S2 | Dev | Checkout local falha: cliente Prisma gerado antes da migração de idempotência | aberto | runtime-checkout |
| R3-078 | S1 | Dependências | next 15.5.25 (DoS por Server Action, RCE no otimizador) e sharp 0.33.5 alcançáveis | aberto | dependencias-classificacao.txt |
| R3-079 | S2 | LGPD | Ação do painel grava posição do entregador sem corrida ativa | reproduzido | runtime-cadastro-entregador.json |
| R3-080 | S3 | Sessão | Cookie de impersonation sem `Secure` | aberto | leitura |
| R3-081 | S1 | Permissão | Operador e Gerente alteram cardápio, cupons, horários e entrega, contra a decisão do dono | aberto (runtime bloqueado) | leitura |
| R3-082 | S3 | Matriz | Admin não age em `/loja` sem impersonation (matriz dizia S) | reproduzido | runtime-loja.json |

### R3-060 — Cadastro de loja permite tomar a conta de um telefone antes do dono dele

- **Onde:** `apps/web/src/app/cadastro-loja/actions.ts:127-140` cria o usuário com senha e e-mail do formulário, sem provar a posse do telefone (`phoneVerified` nulo). `packages/auth/src/otp.ts` `entrarComTelefoneConfirmado` reaproveita essa linha quando o dono real do número entra por SMS, sem anular senha, e-mail nem sessões anteriores.
- **Reproduzido (HTTP, banco local):** anônimo cadastra loja com telefone alheio, e-mail e senha próprios; entra no painel (303, sessão criada); a pessoa dona do número entra por código e cai **na mesma conta**; ela cadastra endereço; o atacante chama `/api/conta/exportar` com a sessão do painel e recebe o endereço dela (200). Evidência: `evidencias/fase3/runtime-cadastro-entregador.json`, linhas "cadastro anônimo cria conta", "dona do número entra por OTP" e "atacante lê dados da vítima".
- **Efeito:** leitura de endereço, pedidos, consentimentos e tudo o que a sessão alcança, além de agir como a vítima. Afeta qualquer número ainda sem conta.
- **Correção esperada:** no primeiro login por telefone, se `phoneVerified` for nulo e houver senha, invalidar senha e sessões (ou separar as contas); idealmente exigir prova de posse do telefone no cadastro. Regra de negócio do cadastro sem login é do dono: ver decisão 11 (segurança).

### R3-061 — Cadastro anônimo altera conta de outra pessoa pelo telefone

- **Onde:** `apps/web/src/app/entregador/actions.ts:50-53` e `:95-97`; `apps/web/src/app/cadastro-loja/actions.ts:127-130` e `:207-209`. O `upsert` por telefone tem `update: { name }`, sem autenticação, e promove quem é `CUSTOMER`.
- **Reproduzido:** visitante sem sessão, só com o telefone: cliente virou `COURIER` com nome forjado e chave Pix do atacante gravada; outro cliente virou `STORE_OWNER`, dono de loja forjada; conta `ADMIN` foi renomeada e ganhou cadastro de entregador. Evidência: `runtime-cadastro-entregador.json`.
- **Efeito:** mudança de papel e de dados de terceiros sem login. O aceite de termos também é gravado sem prova de quem aceitou. Não há limite por IP nessas duas ações, e cada uma dispara WhatsApp para o número informado (abuso e custo). A resposta distingue telefone cadastrado de novo (enumeração).
- **Correção esperada:** ação anônima nunca escreve em usuário existente; pedir login por SMS ou criar pedido pendente de confirmação. Limite por IP e resposta neutra.

### R3-062 — Convite de entregador renomeia usuário existente e o ativa sem aceite

- **Onde:** `apps/admin/src/app/loja/entregadores/actions.ts:58-69`.
- **Reproduzido:** dono da loja 1 informa o telefone de um cliente qualquer: o nome é sobrescrito, nasce `Courier` `ACTIVE` ligado à loja com CPF digitado, `acceptedTermsAt` nulo. Evidência: `runtime-cadastro-entregador.json`.
- **Relação com R3-007:** a correção anterior tirou o aceite em nome de terceiro no `create`; o caminho `update` e o vínculo sem concordância do titular continuam. Não reabre R3-007.
- **Correção esperada:** telefone já existente vira convite que o titular aceita; a loja nunca altera `User`.

### R3-063 — Exportação omite dados do titular

- **Onde:** `reunirDadosDoTitular`, hoje em `packages/services/src/regras/conta.ts`.
- **Reproduzido:** titular sintético completo; o JSON traz só `id, name, phone, email, createdAt, acceptedTermsAt, acceptedPrivacyAt, addresses, orders, reviews, consents`. Faltam favoritos, carrinho, push, receitas, comprovantes, `CityInterest`, notificações, documento, `marketingOptIn`, observações dos itens, endereço/nome/telefone do pedido, `dataRequests`. Para entregador e lojista faltam também veículo, Pix, CPF, loja e corridas. Exemplo em `export-exemplo-sintetico.json`.
- **Efeito:** LGPD art. 18, II e V, atendidos em parte; a tela diz "tudo o que guardamos".
- **Correção esperada:** incluir todo modelo com dado pessoal; receita e comprovante como link assinado curto, nunca chave crua.

### R3-064 — Exclusão deixa dado pessoal, inclusive receita

- **Onde:** `excluirConta` em `packages/services/src/regras/conta.ts`.
- **Reproduzido:** depois de excluir, continuam no banco CPF (`document`), `marketingOptIn`, favoritos, `OtpCode` com telefone e IP, `CityInterest` com telefone e nome, `NotificationLog`, `ConsentRecord` com IP, observação do item, nota do histórico, e o vínculo com a receita e o comprovante. **Nenhum objeto é apagado do storage**: não existe chamada a `storage.delete` em exclusão. Para entregador ficam CPF, placa, Pix, posição e `Courier` `ACTIVE`; para dono ficam `passwordHash`, vínculo `OWNER` e a loja no ar com e-mail e telefone dele. Evidência: `runtime-lgpd.json`.
- **Efeito:** a política promete "apagamos seus dados pessoais na hora", o que é falso. Receita é dado sensível (art. 11). Parte pode ter base para retenção; ver decisão 12 (segurança).
- **Cuidado na correção:** a chave do storage deriva do conteúdo (`checksum`), então duas pessoas com a mesma imagem dividem o objeto; só apagar quando nenhum outro `MediaAsset` o referencia.

### R3-065 — Play: sem link público de exclusão; política desatualizada

- **Onde:** não há rota pública de exclusão (`/excluir-conta`, `/conta/excluir` e similares respondem 404 ou exigem login; `/conta/dados` redireciona para `/entrar`, e login por SMS só existe no app, então quem desinstalou o app não entra). `apps/web/src/app/privacidade/page.tsx`.
- **Exigência:** a Play pede caminho no app **e** link da Web que funcione, cite o nome do app e permita solicitar a exclusão, para quem já desinstalou.
- **Política, fora da realidade:** não cita receita, comprovante, CPF, documentos, localização, IP, push, Sentry; diz "as senhas não existem (usamos código por WhatsApp)", mas o login é SMS e o painel usa senha; diz "não os mandamos para fora do Brasil", o que deixa de ser verdade com Firebase e Google Maps; diz "apagamos na hora" (R3-064); o canal do encarregado existe, mas `privacidade@` não foi testado.
- **Correção esperada:** página pública `/excluir-conta` que aceite o telefone e confirme a posse sem depender do app, registre `DataRequest` e informe o que fica retido e por quanto tempo. Reescrever a política (texto é do controlador).

### R3-067 — Receita: link assinado não abre em produção, expira e fica em cache público

- **Onde:** `packages/services/src/storage/s3.ts:83`, `apps/admin/src/app/loja/pedidos/page.tsx:150,170`, `s3.ts:48`.
- **Reproduzido (cálculo offline, sem MinIO):** com o `S3_ENDPOINT` do compose, a URL assinada sai com host `minio:9000`, que só existe na rede interna. A assinatura amarra o host, então o `/uploads` do Nginx não resolve. Evidência: `runtime-midia.json`. **Falta confirmar em produção**, o que está fora do alcance desta revisão.
- **Outros pontos, por leitura:** o link dura 5 min, mas nasce quando a tela carrega, e a tela de pedidos fica aberta o dia inteiro: "Ver receita" morre. `put` grava `public, max-age=31536000, immutable` também em receita e comprovante. O link vai para todo membro da loja, sem registro de quem abriu, e aparece enquanto o pedido estiver na lista.
- **Efeito:** farmacêutico pode não conseguir ler a receita, o que é o controle central do fluxo; e não há trilha de acesso a dado de saúde.
- **Correção esperada:** rota autenticada que confira loja e papel, grave quem abriu e redirecione para URL assinada gerada na hora, com host público; `Cache-Control: private, no-store` para `private/`.

### R3-068 — Entregador vê dados do cliente antes de aceitar a corrida

- **Onde:** `apps/admin/src/app/entregador/page.tsx:76` (`addressSnapshot` na lista de disponíveis) e `:117-139` (`selectDaAvulsa` usado também nas abertas).
- **Reproduzido:** com a corrida aberta, o HTML do painel de um entregador da cidade traz rua e número do pedido, e nome e telefone do cliente da corrida avulsa. Evidência: `runtime-lgpd.json`.
- **Efeito:** art. 6º, III (necessidade): toda a frota da cidade vê dados de quem não vai atender. O telefone do cliente também é exibido sem máscara depois de aceita.
- **Correção esperada:** antes do aceite, só bairro e distância; depois, o endereço; telefone apenas durante a corrida e, se possível, por número mascarado.

### R3-071 — Limite de cupom sob concorrência (M21 da auditoria PIE, ainda aberto)

- **Onde:** `packages/services/src/regras/checkout.ts:150-200` lê `usageCount` e `couponRedemption` fora da transação; `:678` incrementa sem condição. `CouponRedemption` não tem unicidade por cupom e usuário.
- **Situação:** **não reproduzido em runtime**: o checkout local está quebrado pelo cliente Prisma defasado (R3-077). O código continua com a janela de corrida; dois pedidos paralelos podem usar cupom de uso único. Perda de dinheiro limitada ao desconto, por isso S2 até reproduzir.
- **Clique duplo em "finalizar":** por leitura, o `tx.cart.delete` dentro da transação faz o segundo envio voltar; com chave de idempotência (app) responde o mesmo pedido. Não validado em runtime.
- **Correção esperada:** dentro da transação, `updateMany` condicionado a `usageCount < usageLimit` e checagem por usuário.

### R3-072 — Campanha filtra opt-in, mas ninguém consegue dar nem retirar (reavalia R3-008)

- **Onde:** `packages/services/src/notifications/campaign.ts:34` filtra `marketingOptIn: true` e o canal é só push (WhatsApp não é usado em campanha). Porém nenhum código de produção grava esse campo: só o seed. Não há tela de opt-in nem de opt-out, e `ConsentRecord` nunca recebe `marketing`.
- **Efeito:** em produção a campanha não alcança ninguém; o controle legal existe e é inútil. R3-008 confirmado como "não envia sem consentimento", mas art. 8º §5º (revogação fácil) não é atendido.
- **Correção esperada:** alternância em `/conta` e no app, gravando `ConsentRecord` com versão. Com Firebase, opção separada de avisos de pedido.

### R3-073 — Aceite sem aviso nos cadastros e sem renovação por versão (reavalia R3-001)

- **R3-001 confirmado no login:** novo login grava 2 `consent_records` com versão (`runtime-lgpd.json`, D5).
- **Falhas restantes:** `/entregador` grava `acceptedTermsAt` sem mostrar aviso nenhum no formulário e sem `ConsentRecord`; `/cadastro-loja` também não grava `ConsentRecord`; login por senha não registra aceite; confirmação reversa grava sem IP.
- **Decisão do dono (termos publicados no admin, com novo aceite):** ainda não implementada. Existe `termosPendentes` em `regras/termos.ts`, com versão fixa em constante; não há tela no admin nem bloqueio no site. Como o aceite só é gravado no login e a sessão dura 400 dias, cliente ativo não veria versão nova.

### R3-074 — Sem rotina de retenção

- **Onde:** `purgeExpiredOtpCodes` existe e não é chamada; nenhuma limpeza de `Session`, `NotificationLog`, `AuditLog` ou receitas. Nenhum prazo definido.
- **Medido no banco local:** `otp_codes` vencidos não somem; sessão de cliente dura 400 dias com renovação. PIE R3-025 cobre OTP e sessões; aqui amplia para receitas, comprovantes, notificações e posição.
- **Correção esperada:** job diário com prazos decididos pelo controlador (decisão 12 de segurança).

### R3-075 — Backup sem cifragem nem permissão restrita

- **Onde:** `scripts/backup-postgres.sh`: `pg_dump | gzip` para pasta local, sem `umask`, `chmod` ou criptografia. O dump contém CPF, telefones e endereços, e a chave do bucket não está nele, mas o histórico inteiro de pedidos sim. Restauração não testada nesta rodada (exige a VPS). Relaciona-se com A22 da PIE, que trata de disco único.

### R3-066 — Socket.io reflete qualquer Origin e não revoga inscrição

- **Onde:** `apps/realtime/src/server.ts:52` (`cors: { origin: true, credentials: true }`); token de canal de 8 h (`CHANNEL_TOKEN_TTL_SECONDS`) conferido só no `subscribe`.
- **Reproduzido:** handshake com `Origin: https://evil.example` volta `Access-Control-Allow-Origin: https://evil.example` e `credentials: true` (`evidencias/fase3/runtime-api.txt`). O teste de revogação com socket aberto não rodou (cliente socket indisponível no harness): **pendente**.
- **Efeito hoje:** baixo, porque a autorização é o token de canal e não há cookie no realtime. Vira risco com o app nativo e o rastreio ao vivo: o canal do pedido passa a levar a posição do entregador, e um token vazado vale 8 h mesmo depois de logout, exclusão ou bloqueio.
- **Correção esperada:** lista de origens; token curto (minutos) renovado pela API; derrubar sockets do usuário ao revogar sessão (canal Redis de revogação).

### R3-069 — `/api/push` aceita endpoint arbitrário e troca o dono da inscrição

- **Onde:** `apps/web/src/app/api/push/route.ts:16-38`.
- **Reproduzido:** `endpoint: http://127.0.0.1:6379/...` aceito (200): o worker passa a fazer POST para endereço interno (SSRF cego). Cliente A reenviou o endpoint do cliente B e o `upsert` mudou `userId` para A (`runtime-api.txt`).
- **Correção esperada:** só `https` de provedores conhecidos (FCM, Mozilla, Apple); `upsert` não troca dono.

### R3-070 — Qualquer usuário sobe imagem em contexto público da loja ou da plataforma

- **Onde:** `apps/web/src/app/api/uploads/route.ts` aceita todo `ASPECT_RATIOS` (PRODUCT, STORE_LOGO, PROMO_BANNER...) para qualquer sessão.
- **Reproduzido:** cliente passou da validação em PRODUCT e PROMO_BANNER; parou só no storage fora do ar (500, R3-011). Em produção vira hospedagem pública gratuita em `/uploads/public/`. A rota nova `/api/app/v1/uploads` restringe a receita, comprovante e documento (leitura de código).
- **Correção esperada:** contexto permitido por papel; cliente só PRESCRIPTION e PIX_PROOF.

### R3-076 — Admin rebaixa outro admin

- **Reproduzido:** `alterarPapel` de ADMIN para CUSTOMER sobre outro ADMIN, feito por ADMIN, foi aceito (`runtime-plataforma` em `scratchpad`; resultado na tabela da matriz). A elevação está protegida; o rebaixamento não. Um admin comprometido derruba os demais.
- **Correção esperada:** mexer em papel de ADMIN só com SUPER_ADMIN.

### R3-077 — Checkout local falha com cliente Prisma defasado

- **Observado:** todo `finalizarPedido` respondeu "Não foi possível concluir" a partir de 21:00. A migração `20261102180000_app_nativo_dispositivos_e_idempotencia` está aplicada, mas `packages/database/generated/client/schema.prisma` (19:56) não tem `idempotencyKey`, que `regras/checkout.ts:347` usa. Hipótese forte: o processo web roda com cliente gerado antes da migração (falta `pnpm db:generate` e reinício).
- **Efeito:** bloqueou os testes de clique duplo, cupom em duas abas e estoque (R3-071). Não mexi no ambiente.

### R3-078 — Dependências com falha alcançável em produção

- **Detalhe:** `evidencias/fase3/dependencias-classificacao.txt`. Alcançáveis: next 15.5.25 (DoS sem login por Server Action, GHSA-p3m5-59mp-jv5r; RCE no otimizador, GHSA-2464-fhr4-w9xw, reduzido por musl) e sharp 0.33.5 (libvips, libheif, librsvg; o decodificador roda antes da checagem de formato). Mínimo: next 15.5.28 e sharp 0.35.5. next-auth/@auth/core não alcançáveis hoje, mas `getToken` não pode ser usado na API móvel antes de 5.0.0-beta.32.

### R3-079 — Ação do painel grava posição do entregador sem corrida

- **Onde:** `apps/admin/src/app/entregador/actions.ts:234` (`atualizarLocalizacao`).
- **Reproduzido:** entregador sem corrida ativa gravou `latitude/longitude` (`runtime-cadastro-entregador.json`, "LGPD M5"). A rota nova do app (`regras/entregador.ts:234` `registrarPosicaoDoEntregador`) já faz o certo: sem corrida, apaga a posição. A ação antiga continua pública e deve usar a mesma regra ou ser removida.

### R3-080 — Cookie de impersonation sem `Secure`

- **Onde:** `apps/admin/src/app/admin/lojas/actions.ts:193` (`httpOnly`, `sameSite`, sem `secure`). Leitura de código. S3: o HSTS do host reduz o risco.

### R3-081 — Operador e Gerente fazem o que a decisão do dono proíbe

- **Decisão (2026-11-02):** Gerente opera tudo menos financeiro; Operador só pedidos; financeiro só o dono.
- **Onde:** cardápio, complementos, pizzas, importação, cupons, horários, entrega, avaliações e corridas usam `runStoreAction` (qualquer membro). Só configurações, entregadores próprios, plano e impulsionamento são `runStoreOwnerAction`.
- **Situação:** por leitura, Operador consegue alterar cardápio, cupons, horários e zonas, o que viola a decisão. Também não há guarda de papel na **leitura** dessas páginas. O teste em runtime ficou **bloqueado**, porque o painel (:3001) parou de responder durante a bateria. A tela de financeiro já barra funcionário (A8 da PIE): não reaberto.
- **Correção esperada:** `runStoreActionComPapel(['OWNER','MANAGER'])` e equivalente nas páginas.

### R3-082 — Admin da plataforma não age em `/loja` sem impersonation

- **Reproduzido:** ADMIN e SUPER_ADMIN chamando `mudarStatusDoPedido`, `cancelarPedido` e `confirmarPixDaLoja` da loja 1 recebem "Você não tem acesso a esta loja" e nada é gravado (`runtime-loja.json`). A matriz esperava S. Não é vazamento; é divergência entre matriz e código (`requireStoreAccess()` sem `storeId`). S3 / decisão: manter "admin só por impersonation" e corrigir a matriz.

## Decisões pendentes (segurança e LGPD)

11. Cadastro de loja e de entregador sem login (R3-060, R3-061): exigir SMS no app antes, ou aceitar e tratar o telefone como não verificado até o primeiro login?
12. Prazos de retenção (R3-064, R3-074): receita e comprovante (sugestão técnica: apagar do storage N dias após o pedido encerrar), OTP, sessões, notificações, auditoria, posição do entregador, `CityInterest`. O que fica por obrigação fiscal?
13. Exclusão de conta de dono: o que acontece com a loja (pausar, transferir, encerrar)? Hoje a loja segue no ar com e-mail e telefone do dono excluído.
14. Farmácia (levantamento de risco, **não é parecer jurídico**): ver LGPD.md, seção "Farmácia". Decidir se o segmento farmácia segue no marketplace antes da publicação na Play.
15. Rastreio ao vivo: confirmar que a posição em segundo plano é só do entregador e só em corrida; texto da divulgação em destaque e do vídeo exigido pela Play.

## Respostas do dono (2026-11-02)

- **8.** Desconto combinado: sim. A campanha define quanto do desconto a loja e a plataforma bancam; o relatório mostra a parte de cada um (R3-020).
- **9.** Entregador offline não aceita corrida; o aceite confere `isOnline`.
- **10.** Pedido com Pix na chave da loja expira sozinho em 2 horas sem confirmação da loja, com aviso ao cliente.
- **11.** Cadastro de loja e de entregador só depois de confirmar o telefone por SMS; nunca altera conta existente (R3-060, R3-061, R3-062).
- **12.** Retenção: receita e comprovante apagados do storage 90 dias após o pedido encerrar; OTP em 1 dia; sessões vencidas em 90 dias; posição do entregador apagada ao fim da corrida. Dados fiscais do pedido ficam 5 anos.
- **13.** Dono exclui a conta: a loja é pausada, sem os dados pessoais dele; o admin pode reativar para um novo dono.
- **14.** Farmácia na primeira versão: só itens que não são medicamento (higiene, beleza, fraldas, conveniência). Medicamentos bloqueados até parecer jurídico.
- **15.** Rastreio confirmado: segundo plano só do entregador e só em corrida aceita; texto da divulgação e roteiro do vídeo a escrever.
