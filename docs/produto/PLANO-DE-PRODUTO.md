# Rapidinho Entrega: plano de produto

> Gerado em 13/12/2026 a partir da auditoria FUSE e de pesquisa de mercado. Commit: 4b4c8c9 (clone raso da main). Para implementar com o Claude Code: comece pela seção 9.

## 1. Resumo em uma página

**O que é.** Um app de delivery multi-cidade para o interior, que junta numa só vitrine restaurantes, mercados, farmácias e outros comércios da cidade. Tem app do cliente (PWA em `apps/web` e app nativo Expo em `apps/mobile`), painel do lojista, painel do entregador e super admin (`apps/admin`), tempo real (`apps/realtime`), filas (`apps/worker`) e um app Android que recebe SMS de confirmação de login (`apps/sms-gateway`). A operação começou em Palmital/PR (README.md).

**Para quem.** Comércios de cidades pequenas e médias que estão fora do iFood ou pagam caro por ele, e moradores dessas cidades que querem pedir comida, mercado e farmácia num app só.

**Por que alguém pagaria.** O lojista do interior paga 12% a 23% de comissão no iFood mais mensalidade (seção 5.2). O Rapidinho já tem planos de mensalidade fixa sem comissão para mercado e farmácia (`packages/database/prisma/seed/data/catalog.ts`), entregadores próprios ou da cidade, e um painel feito para quem não é técnico.

**Estado atual em uma frase.** Produto publicado e tecnicamente o mais maduro do lote (matriz 80, classe B), com núcleo de delivery funcionando e auditado, mas sem faturar a própria receita: a comissão, o impulsionamento e os repasses nunca são cobrados (`docs/pie/ACHADOS_CONSOLIDADOS.md`, A19 e A20), e pagamento online e WhatsApp estão em modo `fake` por padrão (`.github/scripts/preparar-env.sh:134-135`).

**Nota da matriz.** 80 (referência, classe B).

**Recomendação.** Levar ao mercado. Antes, ligar a cobrança da plataforma e o pagamento online. O caminho de crescimento mais promissor (inferido) é vender o Rapidinho como "app da cidade" para um operador local por cidade, já que o código é multi-cidade e já mede demanda de cidades novas (`CityInterest` em `packages/database/prisma/schema.prisma`).

**Três próximos passos.**

1. Fazer a plataforma cobrar o que já está nos planos: comissão do plano Grátis, impulsionamento e mensalidade (seção 9, tarefas 1 e 2).
2. Ligar o Pix pelo gateway (Mercado Pago já implementado em `packages/services/src/payments/mercadopago.ts`) e o aviso por WhatsApp (Evolution já implementado), com decisão do Charles sobre contas.
3. Fechar Palmital como caso de referência (números reais de pedidos, lojas e economia contra o iFood) e abrir a página comercial para lojistas e para operadores de outras cidades.

## 2. Nome, marca e domínio

- **Domínio:** rapidinhoentrega.com.br, com `@`, `www` e `painel` apontando para a VPS-A (mapa DNS no contexto). O nome fica.
- **O nome combina?** Sim para o cliente final: "Rapidinho" é curto, informal, fácil de falar no interior e remete a velocidade. Para o lojista e para o mercado nacional ele é genérico e difícil de proteger como marca (inferido). Recomendação: manter "Rapidinho" como marca do app e usar "Rapidinho Entrega" no domínio e nos documentos formais.
- **Pacote dos apps:** `br.com.rapidinhoentrega.app` (apps/mobile/PUBLICAR-IOS.md). Já existe app iOS registrado na conta Apple da Fuse Agência e fluxo de TestFlight.
- **Pendência de marca:** verificar registro no INPI da marca "Rapidinho" na classe de serviços de entrega antes de investir em mídia (não verificado aqui).

## 3. O que o produto faz hoje

### 3.1 Cliente final (apps/web e apps/mobile)

| Funcionalidade                                                                                                                          | Evidência                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Escolher a cidade e lembrar dela                                                                                                        | `apps/web/src/app/minha-cidade`, `apps/web/src/app/[cidade]`, `apps/mobile/src/app/cidades.tsx`                                           |
| Vitrine por cidade e loja, busca                                                                                                        | `apps/web/src/app/[cidade]/[loja]`, `apps/web/src/app/[cidade]/busca`, `apps/mobile/src/app/busca.tsx`                                    |
| "Tô com fome": baralho de pratos de vários restaurantes, com votação em grupo por link (dá match quando todos curtem o mesmo prato)     | `apps/web/src/app/[cidade]/fome`, `apps/web/src/app/[cidade]/fome/g/[id]`, modelos `CravingSession` e `CravingVote`                       |
| Produto com complementos, pizza por tamanho e sabores (meio a meio), marmita montada                                                    | `apps/web/src/app/[cidade]/pizza/[loja]`, `apps/mobile/src/app/marmita`, modelos `PizzaSize`, `PizzaFlavor`, `MarmitaSize`, `MarmitaItem` |
| Mercado com item por peso, separação e política de substituição                                                                         | enums `SellingUnit`, `PickStatus`, `SubstitutionPolicy` no schema                                                                         |
| Farmácia com foto de receita e item +18 conferido na entrega                                                                            | enum `PrescriptionRule`; `docs/pie/OPORTUNIDADES_PRODUTO.md`                                                                              |
| Carrinho, cupom, entrega ou retirada, troco                                                                                             | `apps/web/src/app/carrinho`, `apps/web/src/app/checkout/[storeId]`, `packages/services/src/regras/checkout.ts`                            |
| Pagamento: dinheiro, cartão na entrega, Pix na chave da loja com confirmação no painel                                                  | `docs/pie/OPORTUNIDADES_PRODUTO.md` (R3-001 corrigido)                                                                                    |
| Acompanhar pedido em tempo real, cancelar antes do aceite, avaliar, pedir de novo                                                       | `apps/web/src/app/pedidos/[id]`, `apps/web/src/app/pedidos/[id]/avaliar`                                                                  |
| Favoritos, endereços, dados da conta, lista de compras e "itens que odeio"                                                              | `apps/web/src/app/favoritos`, `apps/web/src/app/enderecos`, `apps/mobile/src/app/lista.tsx`, `apps/mobile/src/app/itens-que-odeio.tsx`    |
| LGPD: termos e privacidade, exportar e excluir dados                                                                                    | `apps/web/src/app/privacidade`, `apps/web/src/app/termos`, `apps/web/src/app/excluir-conta`, modelos `ConsentRecord`, `DataRequest`       |
| Login por telefone: OTP e, no Android, SMS enviado pelo próprio cliente para o celular da operação (sem custo de SMS para a plataforma) | `packages/services/src/messaging/otp.ts`, `apps/sms-gateway/README.md`                                                                    |
| "Quero o Rapidinho na minha cidade": cadastro de interesse de cliente, loja e motoboy por cidade                                        | modelo `CityInterest`                                                                                                                     |
| PWA offline e instalação                                                                                                                | `apps/web/src/app/offline`, `apps/web/src/app/app`                                                                                        |

### 3.2 Lojista (apps/admin, rotas /loja)

| Funcionalidade                                                                                                 | Evidência                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Pedidos com alerta sonoro, aceite, recusa com motivo, separação, situação do entregador em tempo real          | `apps/admin/src/app/loja/pedidos`, `docs/IMPLEMENTATION_REPORT.md`                                                              |
| Cardápio: categorias, produtos, complementos, pizzas, marmitas, importação por planilha                        | `apps/admin/src/app/loja/categorias`, `.../produtos`, `.../produtos/importar`, `.../complementos`, `.../pizzas`, `.../marmitas` |
| Esgotado com um toque, volta sozinho à meia-noite                                                              | `docs/IMPLEMENTATION_REPORT.md`                                                                                                 |
| Horários, fechamentos, área e taxa de entrega por zona                                                         | `apps/admin/src/app/loja/horarios`, `.../entrega`, modelos `StoreHour`, `StoreClosure`, `DeliveryZone`                          |
| Cupons, promoções, impulsionar a loja (pacotes pagos)                                                          | `apps/admin/src/app/loja/cupons`, `.../promocoes`, `.../impulsionar`                                                            |
| Avaliações com fila "para responder" e respostas prontas                                                       | `apps/admin/src/app/loja/avaliacoes`                                                                                            |
| Entregadores próprios e corridas avulsas (pedido feito fora do app que vai para a fila dos motoboys da cidade) | `apps/admin/src/app/loja/entregadores`, `apps/admin/src/app/loja/corridas`, modelo `Errand`                                     |
| Financeiro da loja                                                                                             | `apps/admin/src/app/loja/financeiro/page.tsx`                                                                                   |

### 3.3 Entregador

| Funcionalidade                                                                   | Evidência                                                                     |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Fila de corridas da cidade ou da loja, aceite atômico sem disputa, ganhos do dia | `apps/admin/src/app/entregador`, `packages/services/src/regras/entregador.ts` |
| Avança "saiu para entrega" e "entregue", com aviso ao cliente                    | `apps/admin/src/app/entregador/actions.ts`                                    |

### 3.4 Plataforma (super admin, rotas /admin)

| Funcionalidade                                                          | Evidência                                                                                                            |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Cidades e mapas, lojas (aprovação), usuários, entregadores              | `apps/admin/src/app/admin/cidades`, `.../mapas`, `.../lojas`, `.../usuarios`, `.../entregadores`                     |
| Planos, cupons, banners, impulsionamento, campanhas de notificação, SMS | `apps/admin/src/app/admin/planos`, `.../cupons`, `.../banners`, `.../impulsionamento`, `.../notificacoes`, `.../sms` |
| Financeiro com baixa de fatura manual                                   | `apps/admin/src/app/admin/financeiro/baixa-de-fatura.tsx`                                                            |
| Auditoria e log de personificação                                       | `apps/admin/src/app/admin/auditoria`, modelos `AuditLog`, `ImpersonationLog`                                         |
| Conector para o super painel Fuse Admin                                 | `apps/admin/src/app/api/fuse-admin/v1/[...rota]/route.ts`, `apps/admin/src/lib/fuse-admin.ts`                        |

### 3.5 Integrações e infraestrutura

- Pagamento: provedor Mercado Pago implementado e provedor `fake` (`packages/services/src/payments/`). Em produção o padrão é `fake`.
- Mensagens: WhatsApp (Evolution), push web e Expo, e-mail com modelos (`packages/services/src/messaging/`).
- Arquivos em MinIO com processamento de imagem (`packages/services/src/images/processor.ts`).
- Deploy por GitHub Actions para a VPS (`.github/workflows`: CI, Deploy Production, App iOS, App iOS prints), backup diário do Postgres com retenção de 14 dias (README.md).
- Qualidade: 37 arquivos de teste, Vitest e Playwright em viewport de celular; auditoria PIE com 5 revisores e veredito "aprovado para deploy, com ressalvas" (`docs/pie/VEREDITO_PRE_DEPLOY.md`).
- No ar: rapidinhoentrega.com.br respondeu em 11/12/2026 (contexto). Telas internas não foram abertas nesta etapa.

## 4. O que falta ou está quebrado

| #   | Problema                                                                                                                      | Evidência                                                                                  | Impacto                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| F1  | A comissão do plano Grátis nunca é faturada; impulsionamento é ativado sem cobrança; o financeiro soma receita que não entrou | `docs/pie/ACHADOS_CONSOLIDADOS.md`, A19 (pendente, regra comercial)                        | A plataforma não tem receita própria                         |
| F2  | Repasses (`Payout`) aparecem na tela e nunca são gerados                                                                      | A20 (pendente)                                                                             | Lojista e entregador não confiam no financeiro               |
| F3  | Loja que cancela pedido pago online não registra o estorno                                                                    | A21 (parcial)                                                                              | Risco financeiro e de reclamação                             |
| F4  | Pagamento online desligado: `PAYMENT_PROVIDER=fake` no deploy; cartão escondido por falta de tokenização                      | `.github/scripts/preparar-env.sh:134`, `docs/pie/OPORTUNIDADES_PRODUTO.md` P2              | Loja confere Pix à mão; cliente acostumado ao iFood estranha |
| F5  | Aviso com app fechado depende de WhatsApp, que está `fake` por padrão                                                         | `.github/scripts/preparar-env.sh:135`, P1                                                  | Cliente não sabe que o pedido saiu                           |
| F6  | Mapa do entregador: a ação de localização existe e ninguém chama nem escuta                                                   | P4, R3-023                                                                                 | Falta uma função que todo app de delivery tem                |
| F7  | Dono da loja não consegue adicionar funcionário (papel existe, tela não)                                                      | P5, R3-019                                                                                 | Loja com caixa e balconista divide uma senha                 |
| F8  | Busca não entende termos regionais ("xis", "coca", "refri")                                                                   | R2-017                                                                                     | Cliente não acha o que quer                                  |
| F9  | Painel do lojista pouco legível no celular                                                                                    | R2-021                                                                                     | O lojista do interior usa o celular                          |
| F10 | Senha provisória não é forçada a trocar no primeiro acesso                                                                    | H3 em `OPORTUNIDADES_PRODUTO.md`                                                           | Segurança                                                    |
| F11 | Backup só no mesmo disco; MinIO sem cópia externa; rollback real do deploy dependia de VPS                                    | A7, A22; o piloto FUSE fez o rollback automático em commit local ainda sem push (contexto) | Perda de dados em falha de disco                             |
| F12 | Deploy entra como root por senha                                                                                              | A23                                                                                        | Segurança da VPS compartilhada                               |
| F13 | Regras novas de login sem teste de integração no repositório                                                                  | A24 (parcial)                                                                              | Regressão silenciosa no login                                |
| F14 | Nenhum arquivo de instruções para agentes (AGENTS.md ou CLAUDE.md) na raiz; existe só `.claude/agents` e `.claude/skills`     | listagem da raiz                                                                           | Claude Code começa sem contexto                              |
| F15 | Itens que só se comprovam em produção ficaram "não comprovados": fotos com cache longo, IP real no OTP                        | `docs/pie/VEREDITO_PRE_DEPLOY.md` §3                                                       | Confirmar depois do deploy                                   |
| F16 | Piloto FUSE: dois commits locais de rollback automático (5d26098 e fbd8692) esperando o sim do Charles para push              | contexto, registro do piloto                                                               | Melhorias prontas fora do ar                                 |

## 5. Pesquisa de mercado

### 5.1 Público e problema

- **Cliente final:** morador de cidade pequena que quer pedir comida, mercado e farmácia sem ligar para cada lugar. O ticket médio em apps de delivery no Brasil foi de R$ 45 no 1º trimestre de 2025, com 4,9 pedidos por mês por usuário (estudo da Klavi citado pelo Giro News, 07/10/2025).
- **Lojista:** restaurante, lanchonete, mercado, farmácia, petshop e distribuidora de água e gás do interior. Problema: comissão alta nos grandes apps, ou nenhum canal digital além do WhatsApp. O setor de alimentação fora do lar tem cerca de 1,35 milhão de empresas e abriu 148.232 empresas não MEI em 12 meses (Abrasel via Mercado&Consumo, 08/01/2025).
- **Entregador:** motoboy autônomo da cidade, que hoje trabalha por indicação e WhatsApp.

### 5.2 Concorrentes

| Nome                      | País   | O que faz                                                                                                                              | Preço público (visto em 13/12/2026)                                                                                                                                   | Ponto forte                                                                                                                                                     | Ponto fraco                                                     | Fonte                                                                                        |
| ------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| iFood                     | Brasil | Marketplace nacional de delivery                                                                                                       | Plano Básico: 12% de comissão, 3,2% sobre pagamento online, R$ 110/mês; Plano Entrega: 23%, 3,2%, R$ 150/mês (mensalidade para faturamento acima de R$ 1.800)         | Domínio de mercado (cerca de 92% no 1º tri de 2025, estudo Klavi)                                                                                               | Custo alto para o lojista pequeno                               | saipos.com/integracoes/ifood/planos-ifood (atualizado 23/06/2025); gironews.com (07/10/2025) |
| Aiqfome / Magalu Delivery | Brasil | Delivery do interior; em 2026 virou o Magalu Delivery dentro do app do Magazine Luiza, com refeições, mercado, farmácia e conveniência | Não achei taxa pública para lojistas                                                                                                                                  | Mais de 400 cidades em MG, PR e SP; potencial de 1.170 cidades por agregação de deliveries regionais; coalizão de 9 marcas com cerca de 55 mil estabelecimentos | Concorre exatamente no Paraná do interior; marca nacional forte | mercadoeconsumo.com.br (02/09/2026)                                                          |
| 99Food                    | Brasil | Marketplace de delivery                                                                                                                | Página oficial cita comissão, mensalidade, taxa de pagamento e taxa de entrega, sem valores; oferta de 12 meses com 0% de comissão para quem assinar até o fim do ano | Subsídio agressivo                                                                                                                                              | Foco em capitais                                                | 99app.com/ajuda/99food (atualizado 01/07/2025)                                               |
| Delivery Much             | Brasil | Marketplace de delivery focado no interior                                                                                             | Não achei preço público                                                                                                                                               | Pioneiro no interior (meta de mil cidades em 2021)                                                                                                              | Pouca informação recente                                        | mercadoeconsumo.com.br (06/09/2021)                                                          |
| Anota AI (do iFood)       | Brasil | Cardápio digital e atendimento por WhatsApp para delivery próprio                                                                      | R$ 99,99 até 150 pedidos; R$ 199,99 de 151 a 250; R$ 299,99 acima de 250                                                                                              | Robô de WhatsApp; integra com iFood                                                                                                                             | Não é vitrine da cidade: o lojista traz o próprio cliente       | hackceleration.com/pt/labs/melhor/cardapio-digital-restaurante (2026)                        |
| Goomer                    | Brasil | Cardápio digital, delivery próprio e mesa                                                                                              | Grátis até 30 pedidos; R$ 99,90; R$ 184,90; R$ 299,90                                                                                                                 | Plano grátis                                                                                                                                                    | Também é canal próprio, não marketplace                         | mesma fonte                                                                                  |
| Foody Delivery            | Brasil | Gestão de entregadores e logística para restaurantes                                                                                   | Não achei preço público                                                                                                                                               | Foco em motoboy                                                                                                                                                 | Não traz cliente                                                | saipos.com/foody-delivery                                                                    |

### 5.3 Tamanho e tendências

- Receita prevista do delivery no Brasil em 2025: US$ 21,18 bilhões (Statista, citado pela Saipos em 19/08/2025).
- Concentração: iFood com cerca de 92% das transações da amostra no 1º tri de 2025 (Klavi, Giro News, 07/10/2025). Há disputa no CADE e entrada de 99Food e Keeta (Forbes Brasil, 09/2025, na lista de fontes).
- Interior virou campo de batalha: o Magalu lançou o Magalu Delivery com a tecnologia do Aiqfome em mais de 400 cidades e quer chegar a 1.170 agregando deliveries regionais (Mercado&Consumo, 02/09/2026). Isso é ameaça e oportunidade: um app regional bem operado vira alvo de parceria ou aquisição (inferido).

### 5.4 O que faz o cliente pagar e o que reclama dos concorrentes

- **Lojista paga** quando vê pedido novo entrando e custo menor que o do iFood. A diferença é concreta: num pedido de R$ 45, 12% são R$ 5,40 e 23% são R$ 10,35 (cálculo sobre os percentuais da seção 5.2).
- **Mercado e farmácia não aceitam comissão** porque trabalham com margem pequena; o próprio código registra essa decisão (`catalog.ts`, comentário dos planos Comércio). Mensalidade fixa é o argumento.
- **Reclamações recorrentes nos grandes apps** (inferido a partir das fontes de preço e da disputa no CADE): comissão alta, mensalidade além da comissão, falta de atendimento local, regras mudando sem aviso. Não levantei reclamações no Reclame Aqui nesta etapa.
- **Cliente final paga** pela conveniência: tudo da cidade num app, aviso de que o pedido saiu e pagamento pelo app. Hoje faltam os dois últimos (F4, F5).

### 5.5 Diferencial possível

1. **Tudo da cidade num app só**, inclusive mercado com pesagem justa, farmácia com receita e água e gás (categoria já cadastrada no seed).
2. **Sem comissão para comércio**, com mensalidade fixa.
3. **Corridas avulsas**: o lojista manda para os motoboys da cidade também os pedidos que chegam por telefone e balcão (`Errand`). É um produto de logística local que o iFood não oferece para pedidos de fora dele.
4. **Login sem custo de SMS** pelo gateway próprio, o que reduz o custo por cliente.
5. **Operação local**: cada cidade com um operador que conhece os lojistas (modelo de negócio, inferido).

## 6. Proposta de produto

**Posicionamento.** "O app de entrega da sua cidade: comida, mercado e farmácia, com o comércio local pagando bem menos que no iFood."

**Cliente ideal.** Cidades de 10 mil a 150 mil habitantes, sem presença forte do iFood ou com lojistas insatisfeitos com ele; lojista com 20 a 300 pedidos por mês. Primeiro foco: cidades vizinhas de Palmital/PR (inferido).

**Proposta de valor.**

- Para o lojista: "Venda no app pelo preço do balcão. Mensalidade fixa, sem surpresa."
- Para o cliente: "Tudo da sua cidade, em um app, com entrega de quem você conhece."
- Para o operador de cidade: "Um negócio de delivery pronto, com app nas lojas e painel."

**Planos e preços sugeridos (inferido, a validar com 5 lojistas).** A tabela abaixo mantém a estrutura do seed e corrige o que não fecha. Valores ficam editáveis em `/admin/planos`.

| Plano              | Para quem                              | Mensal                                                 | Comissão       | Lógica                                                                                           |
| ------------------ | -------------------------------------- | ------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------ |
| Grátis             | Restaurante que quer testar            | R$ 0                                                   | 10% (hoje 12%) | Fica abaixo dos 12% do iFood Básico, sem mensalidade                                             |
| Essencial          | Restaurante ativo                      | R$ 69,90 (hoje 49,90)                                  | 6% (hoje 8%)   | Abaixo de R$ 110 + 12% do iFood; empata com o Grátis a partir de cerca de R$ 1.750/mês de vendas |
| Comércio           | Mercado, farmácia, petshop, água e gás | R$ 79,90 (hoje 49,90)                                  | 0%             | Mensalidade fixa, sem comissão                                                                   |
| Comércio Plus      | Mercado grande com motoboy próprio     | R$ 149,90 (hoje 129,90)                                | 0%             | Catálogo ilimitado, importação, entregadores próprios                                            |
| Corridas avulsas   | Qualquer loja                          | R$ 1,50 por corrida (novo)                             | n/a            | Monetiza o `Errand`; a loja paga o motoboy direto                                                |
| Impulsionamento    | Qualquer loja                          | já existe: R$ 39,90 a R$ 89,90 por 7 a 15 dias         | n/a            | Precisa ser cobrado de fato (F1)                                                                 |
| Operador de cidade | Empreendedor local                     | taxa de entrada mais participação na receita da cidade | n/a            | Modelo de licença, a desenhar com o Charles                                                      |

**Canais de venda e aquisição.**

- Venda porta a porta pelo operador local, com celular na mão e o painel aberto.
- Página comercial com calculadora "quanto você economiza contra o iFood" (tarefa 11).
- Cadastro de interesse por cidade (`CityInterest`) como lista de espera e argumento para abrir uma cidade quando houver demanda dos três lados.
- Indicação: um mês grátis para a loja que indicar outra que assinar.
- Rádio local, Instagram da cidade e cupons de primeira compra para o cliente.

**Funil de teste.** Lojista entra no plano Grátis ou com 30 dias grátis no Comércio (já previsto no seed: `trialDays: 30`), recebe ajuda para montar o cardápio por planilha, e o operador acompanha os 10 primeiros pedidos.

## 7. Inventário completo de melhorias

Prioridade: P0 bloqueia venda ou é risco sério; P1 necessário para o produto vendável; P2 crescimento; P3 desejável. Esforço: P pequeno (até 1 dia), M médio (2 a 5 dias), G grande (mais de 1 semana).

| ID    | Área            | Melhoria                                                                                    | Por que importa                  | Prio | Esforço | Critério de pronto                                                                   |
| ----- | --------------- | ------------------------------------------------------------------------------------------- | -------------------------------- | ---- | ------- | ------------------------------------------------------------------------------------ |
| RE-01 | vendas/cobrança | Faturar a comissão por loja e período a partir dos pedidos entregues                        | A19: a plataforma não recebe     | P0   | M       | `PlanInvoice` gerada por período com itens de comissão; teste com pedidos de exemplo |
| RE-02 | vendas/cobrança | Cobrar o impulsionamento antes de ativar                                                    | A19                              | P0   | P       | Boost só fica `ACTIVE` com fatura paga ou baixa manual registrada                    |
| RE-03 | vendas/cobrança | Financeiro só soma receita efetivamente recebida                                            | A19                              | P0   | P       | Tela do admin separa "a receber" de "recebido"                                       |
| RE-04 | vendas/cobrança | Cobrança automática das faturas (Pix e boleto) por gateway com webhook idempotente          | Tirar a baixa manual             | P1   | M       | Webhook marca fatura paga; repetição não duplica                                     |
| RE-05 | vendas/cobrança | Suspensão por inadimplência com tolerância configurável                                     | Disciplina de cobrança           | P1   | P       | Loja vencida há N dias fica fora da vitrine e é avisada                              |
| RE-06 | vendas/cobrança | Gerar `Payout` de fato, ou esconder a tela até decidir o modelo                             | A20                              | P1   | M       | Nenhuma tela mostra repasse que não existe                                           |
| RE-07 | produto         | Pix pelo gateway com confirmação automática do pedido                                       | F4                               | P0   | M       | Pedido pago entra sozinho; e2e com provedor de teste                                 |
| RE-08 | produto         | Cartão pela tela de tokenização do gateway                                                  | F4                               | P2   | M       | Pagamento com cartão de teste aprovado e estornado                                   |
| RE-09 | produto         | Registrar estorno quando a loja cancela pedido pago                                         | A21                              | P0   | P       | Cancelamento cria registro de estorno e avisa o cliente                              |
| RE-10 | produto         | Aviso com app fechado: ligar WhatsApp (Evolution) e push nativo no app Expo                 | F5                               | P0   | M       | "Saiu para entrega" chega com app fechado em Android e iOS                           |
| RE-11 | produto         | Mapa do entregador: posição a cada 15 s durante a corrida                                   | F6                               | P1   | M       | Cliente e loja veem o ponto no mapa; posição para de ser enviada ao entregar         |
| RE-12 | produto         | Equipe da loja: dono adiciona funcionário com senha provisória                              | F7                               | P1   | P       | Tela Configurações > Equipe; funcionário não vê o financeiro                         |
| RE-13 | produto         | Busca com sinônimos regionais                                                               | F8                               | P1   | P       | "xis", "refri", "coca" retornam os produtos certos; teste unitário                   |
| RE-14 | produto         | Tempo estimado de entrega por loja e por zona                                               | Expectativa do cliente           | P2   | M       | Vitrine mostra faixa de tempo; calculada pelos últimos pedidos                       |
| RE-15 | produto         | Taxa de entrega dinâmica por distância (além de zona)                                       | Lojas com área grande            | P2   | M       | Checkout calcula por km com mínimo e máximo                                          |
| RE-16 | produto         | Agendamento de pedido                                                                       | Mercado e almoço                 | P2   | M       | Cliente escolhe horário; loja recebe na fila do horário                              |
| RE-17 | produto         | Programa de fidelidade da plataforma (cashback em crédito)                                  | Retenção                         | P3   | G       | Crédito acumulado e usado no checkout com regra configurável                         |
| RE-18 | produto         | Categoria "Água e gás" com fluxo de troca de vasilhame                                      | Categoria já cadastrada no seed  | P2   | M       | Produto "recarga" pede confirmação de vasilhame                                      |
| RE-19 | produto         | Corridas avulsas cobradas por corrida                                                       | Nova receita (seção 6)           | P2   | P       | Contador por loja entra na fatura                                                    |
| RE-20 | produto         | Pedido mínimo e frete grátis acima de valor por loja                                        | Padrão de mercado                | P2   | P       | Regras aplicadas no checkout com teste                                               |
| RE-21 | UX              | Painel do lojista legível no celular (360 px)                                               | F9                               | P1   | M       | Pedidos, cardápio e financeiro sem rolagem horizontal em 360 px                      |
| RE-22 | UX              | "Reconectando..." com orientação ao lojista                                                 | R2-027                           | P2   | P       | Mensagem e botão de recarregar após 10 s sem socket                                  |
| RE-23 | UX              | Unir endereço e checkout numa tela                                                          | H1 do R2                         | P2   | M       | Teste com 5 usuários; menos passos medidos                                           |
| RE-24 | UX              | Enter aplica o cupom                                                                        | R2-018                           | P3   | P       | Teste e2e                                                                            |
| RE-25 | UX              | Estado vazio útil nas cidades sem lojas (convite para lojistas e motoboys)                  | Conversão do `CityInterest`      | P2   | P       | Tela mostra formulário de interesse pré-preenchido                                   |
| RE-26 | UX              | Acessibilidade: contraste, rótulos e foco nos fluxos de pedido                              | Público amplo e idoso            | P2   | M       | axe sem violações sérias nas 5 telas principais                                      |
| RE-27 | onboarding      | Assistente de cadastro da loja em etapas, com cardápio por planilha ou por foto do cardápio | Lojista leigo                    | P1   | M       | Loja nova publica cardápio em menos de 30 min                                        |
| RE-28 | onboarding      | Senha provisória obrigatória de trocar no primeiro acesso                                   | F10                              | P1   | P       | Login com senha provisória leva à troca                                              |
| RE-29 | onboarding      | Checklist "loja pronta para vender" no painel                                               | Ativação                         | P1   | P       | Mostra horários, zona, 10 produtos, Pix, foto de capa                                |
| RE-30 | onboarding      | Kit de divulgação da loja (QR e arte para Instagram) gerado no painel                       | Aquisição de clientes pela loja  | P2   | M       | PDF e PNG baixáveis com link da loja                                                 |
| RE-31 | segurança       | Deploy com chave SSH e usuário sem root                                                     | A23                              | P0   | P       | Workflow usa chave; senha removida dos secrets                                       |
| RE-32 | segurança       | Subir os commits do rollback automático do piloto                                           | F16                              | P0   | P       | Push feito e um deploy com rollback simulado registrado                              |
| RE-33 | segurança       | Testes de integração do login (OTP, gateway SMS, sessão longa)                              | A24                              | P1   | M       | Suíte cobre os caminhos felizes e de abuso                                           |
| RE-34 | segurança       | 2FA para super admin                                                                        | Conta com acesso total           | P1   | M       | TOTP obrigatório para papel super admin                                              |
| RE-35 | segurança       | Revisão de CSRF nas server actions e rotas de API                                           | Sinal csrf=0 na ficha            | P2   | P       | Checagem de origem documentada e testada                                             |
| RE-36 | LGPD            | Tela de atendimento ao titular no admin                                                     | Veredito: falta                  | P1   | M       | Admin lista e conclui pedidos de exportação e exclusão com prazo                     |
| RE-37 | LGPD            | Revisão jurídica de termos e privacidade                                                    | Veredito: falta                  | P1   | P       | Texto revisado publicado com versão                                                  |
| RE-38 | LGPD            | Política de retenção (pedidos, OTP, logs) com limpeza automática                            | Minimização                      | P2   | M       | Job do worker apaga OTP e logs vencidos                                              |
| RE-39 | infraestrutura  | Backup externo do Postgres e do MinIO                                                       | A7, A22                          | P0   | M       | Cópia diária fora da VPS; restauração testada                                        |
| RE-40 | infraestrutura  | Monitoramento de disponibilidade e alerta (Sentry já previsto no código)                    | Saber antes do cliente           | P1   | P       | DSN configurado; alerta por e-mail                                                   |
| RE-41 | infraestrutura  | Verificação pós-deploy automática dos itens não comprovados (fotos, IP real)                | F15                              | P1   | P       | Script no workflow falha se a foto não vier com cache longo                          |
| RE-42 | infraestrutura  | Publicar o app Android na Google Play                                                       | P3 de oportunidades              | P1   | M       | App aprovado; link na landing                                                        |
| RE-43 | infraestrutura  | Publicar o app iOS na App Store (TestFlight já existe)                                      | Clientes com iPhone              | P1   | M       | App aprovado na loja                                                                 |
| RE-44 | qualidade       | AGENTS.md e CLAUDE.md na raiz                                                               | F14                              | P0   | P       | Arquivo com comandos, regras e mapa do monorepo                                      |
| RE-45 | qualidade       | Testes de unidade para a geração de faturas                                                 | Dinheiro                         | P0   | P       | Cobertura dos cenários de plano, troca de plano e cancelamento                       |
| RE-46 | qualidade       | E2E do fluxo de pagamento Pix com provedor de teste                                         | F4                               | P1   | M       | Playwright cobre Pix pago e expirado                                                 |
| RE-47 | qualidade       | Painel de métricas da plataforma (GMV, pedidos, lojas ativas, cidades)                      | Gestão e venda para investidores | P1   | M       | Página `/admin` com números do período e exportação CSV                              |
| RE-48 | marketing/SEO   | Página comercial para lojistas com planos e calculadora contra o iFood                      | Aquisição                        | P1   | M       | Página pública com formulário que cria lead                                          |
| RE-49 | marketing/SEO   | Página para operadores de cidade                                                            | Expansão                         | P2   | P       | Página com formulário e prova de Palmital                                            |
| RE-50 | marketing/SEO   | SEO local: página indexável por cidade e por loja com dados estruturados                    | Busca "delivery em <cidade>"     | P2   | M       | `LocalBusiness` e sitemap por cidade                                                 |
| RE-51 | marketing/SEO   | Caso de Palmital com números reais                                                          | Prova social                     | P1   | P       | Página com pedidos, lojas e economia medida                                          |
| RE-52 | marketing/SEO   | Cupom de primeira compra e campanha de indicação de cliente                                 | Aquisição de cliente             | P2   | M       | Cupom por convite com limite por telefone                                            |
| RE-53 | suporte         | Botão de ajuda com WhatsApp do operador da cidade                                           | Suporte local                    | P1   | P       | Cada cidade tem contato de suporte configurável                                      |
| RE-54 | suporte         | Central de ajuda com perguntas frequentes para cliente, loja e entregador                   | Reduz chamados                   | P2   | M       | Páginas publicadas e linkadas nos três painéis                                       |
| RE-55 | suporte         | Registro de ocorrência do pedido (atraso, item errado) com resposta da loja                 | Pós-venda                        | P2   | M       | Cliente abre ocorrência; loja responde; admin vê                                     |
| RE-56 | produto         | Multi-operador: papel "operador de cidade" com acesso só às suas cidades                    | Modelo de licença                | P2   | G       | Operador vê e aprova lojas só da sua cidade; testes de isolamento                    |
| RE-57 | vendas/cobrança | Divisão de receita com operador de cidade                                                   | Modelo de licença                | P3   | M       | Relatório mensal por cidade com a parte do operador                                  |
| RE-58 | produto         | Integração com PDV ou impressora térmica                                                    | Loja com balcão                  | P3   | M       | Impressão automática do pedido aceito                                                |

## 8. Roteiro em fases

**Fase 0, arrumar a casa (1 a 2 semanas).** Objetivo: nada de risco aberto e o Claude Code com contexto. Itens: RE-31, RE-32, RE-39, RE-40, RE-41, RE-44. Saída: deploy por chave, rollback no ar, backup externo restaurado uma vez, AGENTS.md na raiz.

**Fase 1, produto vendável mínimo (3 a 5 semanas).** Objetivo: a plataforma cobra e o cliente paga pelo app. Itens: RE-01 a RE-07, RE-09, RE-10, RE-12, RE-13, RE-21, RE-27 a RE-29, RE-33, RE-36, RE-37, RE-45, RE-47. Saída: um mês fechado em Palmital com faturas emitidas e pagas, Pix automático em produção e aviso com app fechado.

**Fase 2, lançamento (4 a 6 semanas).** Objetivo: vender para lojistas novos e abrir uma segunda cidade. Itens: RE-11, RE-42, RE-43, RE-46, RE-48, RE-49, RE-51, RE-53, RE-25, RE-30. Saída: apps nas duas lojas, página comercial com leads, segunda cidade com 15 lojas ativas.

**Fase 3, crescimento.** Objetivo: modelo de operador de cidade e retenção. Itens: RE-14 a RE-20, RE-22 a RE-24, RE-26, RE-34, RE-35, RE-38, RE-50, RE-52, RE-54 a RE-58, RE-08. Saída: 5 cidades, churn mensal de lojistas abaixo de 4%.

## 9. Plano de execução para o Claude Code

Regras do repositório: não há AGENTS.md nem CLAUDE.md na raiz (a tarefa 1 cria). Respeite o que está em `README.md`, `ARCHITECTURE.md` e `DEPLOY.md`: regra de negócio em `packages/shared`, implementação em `packages/services`, TypeScript estrito sem `any`, dinheiro em centavos, push na `main` dispara deploy. Trabalhe em branch e abra PR; não faça push na `main`.

### Tarefa 1: instruções para agentes

- **Objetivo:** dar contexto fixo ao Claude Code. **Fecha:** RE-44.
- **Arquivos:** `AGENTS.md`, `CLAUDE.md` (novo, apontando para o AGENTS.md).
- **Passos:** ler README, ARCHITECTURE, DEPLOY e `docs/pie/VEREDITO_PRE_DEPLOY.md`; escrever mapa dos apps e pacotes, comandos, regras (centavos, Zod em `packages/shared`, guardas multi-tenant em `packages/auth`), o que dispara deploy e onde ficam os achados pendentes.
- **Aceite:** um agente novo consegue rodar `pnpm test` e saber onde mexer em pagamento seguindo só o arquivo.
- **Testar:** `pnpm lint` e `pnpm typecheck` continuam verdes.

```text
Prompt para o Claude Code:
Leia README.md, ARCHITECTURE.md, DEPLOY.md e docs/pie/VEREDITO_PRE_DEPLOY.md.
Crie AGENTS.md na raiz com: o que é o produto, mapa de apps/* e packages/*,
comandos (pnpm dev, test, test:e2e, typecheck, lint, db:migrate, db:seed),
regras (dinheiro em centavos, schemas Zod em packages/shared, provedores em
packages/services, guardas de loja em packages/auth, nunca filtrar loja pelo
corpo da requisição), aviso de que push na main faz deploy, e a lista dos
achados pendentes A19 a A24 com o arquivo de origem. Crie CLAUDE.md com uma
linha que manda ler o AGENTS.md. Não altere código. Abra um PR.
```

### Tarefa 2: faturar comissão, impulsionamento e mensalidade

- **Objetivo:** a plataforma passar a cobrar. **Fecha:** RE-01, RE-02, RE-03, RE-45.
- **Arquivos:** `packages/database/prisma/schema.prisma` (modelos `PlanInvoice`, `StoreSubscription`, `StoreBoost`), `packages/services/src/regras/` (novo `faturamento.ts`), `apps/worker/src/main.ts`, `apps/admin/src/app/admin/financeiro/`, `apps/admin/src/app/loja/financeiro/page.tsx`.
- **Passos:** escrever em `packages/shared` a função pura que calcula a fatura de um período (mensalidade proporcional, comissão sobre pedidos entregues e não cancelados, boosts do período); job mensal no worker que gera `PlanInvoice` idempotente por loja e período; boost só ativa com fatura paga ou baixa manual; telas separam "a receber" e "recebido".
- **Aceite:** gerar duas vezes o mesmo período não duplica; troca de plano no meio do mês é proporcional; pedido cancelado não entra.
- **Testar:** testes Vitest da função pura com pelo menos 8 cenários; teste de integração do job com banco semeado.

```text
Prompt para o Claude Code:
Contexto: docs/pie/ACHADOS_CONSOLIDADOS.md, item A19. A comissão do plano
Grátis, o impulsionamento e a mensalidade não são faturados.
1) Em packages/shared, crie calcularFaturaDoPeriodo(loja, plano, pedidos,
   boosts, inicio, fim) pura, em centavos, com mensalidade proporcional,
   comissão só de pedidos DELIVERED não cancelados e boosts do período.
2) Em packages/services/src/regras, crie faturamento.ts que gera PlanInvoice
   idempotente por (storeId, período). Se faltar campo para itens da fatura,
   crie migration aditiva.
3) No apps/worker, agende o job no dia 1 de cada mês às 03:30 de Brasília.
4) Impeça que StoreBoost fique ativo sem fatura paga ou baixa manual.
5) No admin, separe "a receber" de "recebido" no financeiro.
Escreva os testes antes do código e mostre que falham. Rode pnpm test,
pnpm typecheck e pnpm lint. Abra PR descrevendo a regra.
```

### Tarefa 3: cobrança automática das faturas

- **Objetivo:** a fatura ser paga por Pix ou boleto sem baixa manual. **Fecha:** RE-04, RE-05.
- **Arquivos:** `packages/services/src/payments/` (novo provedor de cobrança, por exemplo Asaas, como já feito no Garfeed em `docs/COBRANCA.md` daquele repositório), rota de webhook em `apps/web` ou `apps/admin`, `apps/worker`.
- **Passos:** interface `CobrancaProvider` com implementação fake e real; webhook com token comparado em tempo constante e idempotência por id do evento; suspensão após `BILLING_GRACE_DAYS`.
- **Aceite:** evento repetido não reprocessa; loja paga volta à vitrine na hora.
- **Testar:** testes com webhook simulado; sem chave configurada a cobrança fica desligada e o resto funciona.

```text
Prompt para o Claude Code:
Implemente cobrança automática das PlanInvoice. Crie em packages/services
uma interface CobrancaProvider (criarCliente, criarCobranca, cancelar) com
implementação fake e uma real via API do Asaas (sandbox fora de produção).
Variáveis: ASAAS_API_KEY, ASAAS_WEBHOOK_TOKEN, BILLING_GRACE_DAYS (padrão 7);
documente no .env.example sem valores. Webhook público com token comparado
em tempo constante, idempotente por id do evento. Fatura vencida há mais de
BILLING_GRACE_DAYS suspende a loja da vitrine e avisa o dono; pagamento
reativa. Sem ASAAS_API_KEY, tudo continua funcionando com baixa manual.
Testes de unidade e de integração; atualize DEPLOY.md. Abra PR.
```

### Tarefa 4: Pix pelo gateway no checkout

- **Objetivo:** cliente paga Pix e o pedido entra sozinho. **Fecha:** RE-07, RE-46.
- **Arquivos:** `packages/services/src/payments/mercadopago.ts`, `packages/services/src/regras/checkout.ts`, `apps/web/src/app/checkout/[storeId]`, `apps/mobile/src/app/checkout`, `e2e/tests`.
- **Passos:** revisar o provedor existente; QR e copia e cola com expiração; webhook já endurecido (R3-003, R3-004); estado "aguardando pagamento" e "expirado"; e2e com provedor fake.
- **Aceite:** pedido só aparece para a loja depois de pago; Pix expirado libera o carrinho.
- **Testar:** Playwright com provedor fake; teste manual em sandbox antes de ligar em produção.

```text
Prompt para o Claude Code:
Leia packages/services/src/payments/mercadopago.ts e fake.ts e
docs/pie/OPORTUNIDADES_PRODUTO.md (P2). Ligue o Pix pelo gateway no checkout
web e mobile: gerar cobrança, mostrar QR e copia e cola com contagem,
confirmar pelo webhook, expirar em 15 minutos. O pedido só entra na fila da
loja quando pago. Mantenha dinheiro, cartão na entrega e Pix da loja.
Crie testes de unidade e um e2e Playwright com o provedor fake cobrindo
pago e expirado. Não ative em produção: a troca de PAYMENT_PROVIDER fica
com o Charles. Abra PR.
```

### Tarefa 5: estorno registrado no cancelamento pela loja

- **Fecha:** RE-09. **Arquivos:** `apps/admin/src/app/loja/pedidos/*`, `packages/services/src/regras/pedidos.ts`, modelo `Payment`/`PaymentEvent`.
- **Passos:** ao cancelar pedido pago online, criar evento de estorno pendente, chamar o estorno do provedor quando existir e avisar o cliente.
- **Aceite:** nenhum pedido pago cancelado fica sem registro de estorno. **Testar:** teste de integração.

```text
Prompt para o Claude Code:
Item A21 de docs/pie/ACHADOS_CONSOLIDADOS.md. Quando a loja cancela um
pedido com pagamento online aprovado, registre um PaymentEvent de estorno,
chame o estorno do provedor (fake e Mercado Pago), marque o Payment como
reembolsado quando confirmado e avise o cliente por push e WhatsApp.
Teste de integração cobrindo cancelamento com e sem pagamento online.
Abra PR.
```

### Tarefa 6: aviso com app fechado

- **Fecha:** RE-10. **Arquivos:** `packages/services/src/messaging/whatsapp.ts`, `expo-push.ts`, `packages/shared/src/domain/order-status.ts` (`avisoDeStatusAoCliente`), `apps/mobile`.
- **Passos:** garantir que toda mudança de status relevante dispara push Expo para o app nativo e WhatsApp quando configurado; registrar entrega no `NotificationLog`.
- **Aceite:** "saiu para entrega" e "entregue" chegam com app fechado. **Testar:** testes de unidade com provedores fake; teste manual em aparelho.

```text
Prompt para o Claude Code:
Garanta que avisoDeStatusAoCliente (packages/shared/src/domain/order-status.ts)
seja enviado por push Expo ao app nativo (apps/mobile) e por WhatsApp
(provedor evolution, quando WHATSAPP_PROVIDER=evolution), além do push web.
Registre cada envio em NotificationLog com status. Respeite a preferência
do cliente. Testes com provedores fake. Documente no DEPLOY.md o que o
Charles precisa configurar. Abra PR.
```

### Tarefa 7: equipe da loja

- **Fecha:** RE-12, RE-28. **Arquivos:** `apps/admin/src/app/loja/configuracoes`, `packages/auth`, modelo `StoreStaff`.
- **Aceite:** dono cria funcionário com senha provisória, funcionário troca a senha no primeiro acesso e não vê financeiro. **Testar:** teste de permissão e e2e.

```text
Prompt para o Claude Code:
Crie a seção Equipe em /loja/configuracoes: listar, convidar (nome, telefone
ou e-mail, papel), redefinir senha provisória e desativar. Reaproveite a
lógica de senha provisória existente. Obrigue a troca da senha provisória no
primeiro acesso para qualquer papel. Funcionário não acessa /loja/financeiro
nem planos (teste de permissão). Respeite maxStaff do plano. Abra PR.
```

### Tarefa 8: busca com sinônimos regionais

- **Fecha:** RE-13. **Arquivos:** `packages/services/src/regras/catalogo.ts`, novo `packages/shared/src/domain/sinonimos.ts`.
- **Aceite:** "xis", "refri", "coca", "marmitex" encontram os produtos certos. **Testar:** testes unitários.

```text
Prompt para o Claude Code:
Implemente expansão de sinônimos na busca (R2-017): dicionário em
packages/shared (xis/x-burguer/x, refri/refrigerante, coca/coca-cola,
marmitex/marmita, etc.), busca sem acento e sem diferença de maiúsculas.
Admin pode acrescentar sinônimos por cidade em PlatformSetting. Testes
unitários com 15 casos. Abra PR.
```

### Tarefa 9: painel do lojista no celular

- **Fecha:** RE-21, RE-22. **Arquivos:** `apps/admin/src/components/loja-shell.tsx`, `apps/admin/src/app/loja/*`.
- **Aceite:** nenhuma rolagem horizontal em 360 px nas telas de pedidos, produtos, horários e financeiro; aviso de reconexão. **Testar:** Playwright em 360 e 390 px.

```text
Prompt para o Claude Code:
Revise o painel do lojista para uso no celular (R2-021): menu inferior ou
gaveta, cartões de pedido legíveis, botões de 44 px, sem rolagem horizontal
em 360 px. Adicione aviso "Reconectando..." com botão de recarregar quando o
socket ficar 10 s fora (R2-027). Testes Playwright em 360 e 390 px para
pedidos, produtos, horários e financeiro. Abra PR.
```

### Tarefa 10: mapa do entregador

- **Fecha:** RE-11. **Arquivos:** `apps/admin/src/app/entregador/actions.ts`, `apps/realtime/src/server.ts`, `apps/web/src/app/pedidos/[id]`.
- **Aceite:** posição enviada a cada 15 s só durante a corrida e só visível para o cliente e a loja do pedido. **Testar:** teste de autorização do evento.

```text
Prompt para o Claude Code:
R3-023: a ação de localização do entregador existe e não é usada. Faça o
painel do entregador enviar a posição a cada 15 s enquanto houver corrida
em andamento (com permissão do navegador), publique no realtime numa sala
do pedido e mostre o ponto no acompanhamento do cliente e no cartão da
loja. Pare ao entregar. Só o cliente e a loja do pedido entram na sala
(teste). Não guarde histórico de posição além do pedido. Abra PR.
```

### Tarefa 11: página comercial com calculadora

- **Fecha:** RE-48, RE-51. **Arquivos:** `apps/web/src/app/cadastro-loja`, nova rota `apps/web/src/app/para-lojistas`.
- **Aceite:** página com planos lidos do banco, calculadora que compara com os percentuais públicos do iFood (12% e 23% mais mensalidade, com a fonte citada) e formulário que cria lead. **Testar:** e2e do formulário.

```text
Prompt para o Claude Code:
Crie /para-lojistas: planos lidos da tabela Plan, calculadora (faturamento
mensal e ticket médio) que compara o custo no Rapidinho com iFood Básico
(12% + 3,2% online + R$ 110) e Entrega (23% + 3,2% + R$ 150), citando a
fonte e a data, e formulário que grava lead e avisa o admin. SEO básico e
Open Graph. Não invente números de Palmital; deixe um bloco de caso que
lê valores de PlatformSetting. Abra PR.
```

### Tarefa 12: painel de métricas da plataforma

- **Fecha:** RE-47. **Arquivos:** `apps/admin/src/app/admin/page.tsx`, `packages/services/src/regras/leituras.ts`.
- **Aceite:** GMV, pedidos, ticket médio, lojas ativas, clientes ativos e cancelamentos por cidade e período, com CSV. **Testar:** teste das consultas com seed.

```text
Prompt para o Claude Code:
Na home do super admin, mostre por cidade e período: GMV entregue, pedidos,
ticket médio, lojas com pedido no período, clientes ativos, taxa de
cancelamento e receita da plataforma (faturas pagas). Exportação CSV.
Consultas em packages/services com testes sobre o seed. Abra PR.
```

### Tarefa 13: backup externo e verificação pós-deploy

- **Fecha:** RE-39, RE-41. **Arquivos:** `scripts/`, `.github/workflows/deploy.yml`, `DEPLOY.md`.
- **Aceite:** script envia o dump e o MinIO para armazenamento compatível com S3 configurado por variáveis; workflow confere a imagem pública com cache longo. **Testar:** teste do script com destino simulado.

```text
Prompt para o Claude Code:
Crie scripts/backup-externo.sh que envia o último dump do Postgres e um
espelho do bucket MinIO para um destino compatível com S3 definido por
BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, BACKUP_S3_KEY e BACKUP_S3_SECRET (só
nomes no .env.example). Sem destino configurado, avisa e sai sem erro.
Adicione ao deploy.yml uma verificação pós-deploy que faz curl -I numa
imagem pública e exige 200 com Cache-Control immutable. Documente a
restauração no DEPLOY.md. Abra PR.
```

### Tarefa 14: atendimento ao titular (LGPD)

- **Fecha:** RE-36. **Arquivos:** `apps/admin/src/app/admin/usuarios`, modelo `DataRequest`.
- **Aceite:** admin vê pedidos de exportação e exclusão, prazo de 15 dias e conclusão registrada. **Testar:** teste de permissão.

```text
Prompt para o Claude Code:
Crie /admin/privacidade listando DataRequest com tipo, status, data e prazo
de 15 dias, filtros e ação de concluir com registro em AuditLog. Só super
admin acessa. Teste de permissão e teste do cálculo de prazo. Abra PR.
```

## 10. Métricas de sucesso

- Receita da plataforma: faturas pagas por mês (meta da Fase 1: 100% das faturas emitidas; 85% pagas em até 10 dias).
- GMV por cidade e pedidos por semana.
- Lojas ativas (com pedido nos últimos 7 dias) e churn mensal de lojistas (meta abaixo de 4%).
- Clientes ativos no mês e recompra em 30 dias.
- Tempo médio do pedido até entregue; taxa de cancelamento (meta abaixo de 5%).
- Participação do Pix pelo app nos pedidos (após a tarefa 4).
- Leads de lojistas por mês e conversão em loja ativa.
- Cidades com interesse acumulado (`CityInterest`) acima do limiar de abertura.

## 11. Riscos, dependências e decisões do Charles

**Só o Charles pode:**

1. Dar o sim para o push dos commits do piloto (rollback automático) e criar a chave de deploy na VPS (A23).
2. Decidir a regra comercial da comissão, do impulsionamento e dos repasses (A19, A20) e os preços finais da seção 6.
3. Abrir conta e chaves de produção no Mercado Pago e no gateway de cobrança; trocar `PAYMENT_PROVIDER` em produção.
4. Contratar o número e o servidor da Evolution para WhatsApp, ou decidir só push nativo.
5. Conta Google Play (US$ 25, citada em `OPORTUNIDADES_PRODUTO.md`) e revisão da App Store.
6. Destino e custo do backup externo.
7. Revisão jurídica de termos e privacidade.
8. Definir o modelo de operador de cidade (contrato, divisão de receita).

**Riscos.**

- Magalu Delivery entrando no interior do PR com marca nacional (seção 5.3).
- Subsídio do 99Food e do iFood para segurar lojistas.
- Dependência de uma VPS compartilhada com outros apps.
- Operação local é a parte difícil: sem gente na cidade, o app não cresce (inferido).

## 12. Fontes

Consultadas em 13/12/2026, salvo indicação.

- https://saipos.com/integracoes/ifood/planos-ifood (planos e taxas do iFood, atualizado 23/06/2025)
- https://gironews.com/food-service/ifood-domina-92-do-mercado-de-delivery-no-brasil-no-1o-trimestre-de-2025-aponta-estudo/ (estudo Klavi, 07/10/2025)
- https://saipos.com/noticia/alimentos-e-bebidas-sao-os-mais-vendidos-pela-internet (Statista, US$ 21,18 bi, 19/08/2025)
- https://mercadoeconsumo.com.br/02/09/2026/noticias/magalu-lanca-servico-de-delivery-em-mais-de-400-cidades/ (Magalu Delivery e Aiqfome)
- https://99app.com/ajuda/99food/quais-taxas-a-plataforma-cobra/ (taxas do 99Food, 01/07/2025)
- https://mercadoeconsumo.com.br/06/09/2021/destaque-do-dia/delivery-much-plataforma-que-atua-no-interior-do-pais-quer-atingir-mil-cidades/ (Delivery Much)
- https://hackceleration.com/pt/labs/melhor/cardapio-digital-restaurante (preços de Anota AI e Goomer, 2026)
- https://saipos.com/foody-delivery (Foody Delivery)
- https://mercadoeconsumo.com.br/08/01/2025/foodservice/em-12-meses-brasil-registra-mais-de-148-mil-novas-empresas-no-setor-de-foodservice/ (Abrasel, 08/01/2025)
- https://forbes.com.br/forbes-money/2025/09/nova-corrida-do-delivery-99food-retorna-keeta-estreia-e-ifood-e-rappi-ganham-novos-desafios/ (contexto competitivo; só o título foi usado)
- Documentos do repositório: `README.md`, `docs/IMPLEMENTATION_REPORT.md`, `docs/pie/VEREDITO_PRE_DEPLOY.md`, `docs/pie/OPORTUNIDADES_PRODUTO.md`, `docs/pie/ACHADOS_CONSOLIDADOS.md`, `apps/mobile/PUBLICAR-IOS.md`, `apps/sms-gateway/README.md`.
