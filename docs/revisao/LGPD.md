# LGPD — verificações técnicas

Não há checklist oficial da ANPD específico para desenvolvimento de software.
Esta lista traduz os artigos da Lei 13.709/2018 e o _Guia orientativo de
segurança da informação para agentes de tratamento de pequeno porte_ (ANPD, 2021) em itens verificáveis neste código. Cada item recebe: **atende**,
**atende parcialmente**, **não atende** ou **não se aplica**, com evidência
(arquivo:linha e, quando der, teste em runtime).

Isto não substitui parecer jurídico. Pontos que dependem de decisão do
controlador (base legal, prazos de retenção, texto da política) vão para
"Decisões pendentes" no REGISTRO.md.

## Dados tratados (mapa inicial — confirmar no schema)

| Titular    | Dados                                                        | Finalidade            | Base legal provável (art. 7º)                            |
| ---------- | ------------------------------------------------------------ | --------------------- | -------------------------------------------------------- |
| Cliente    | nome, telefone, e-mail, endereços, pedidos, avaliações, push | executar o pedido     | execução de contrato (V)                                 |
| Cliente    | receita médica (farmácia)                                    | dispensar medicamento | **dado sensível de saúde — art. 11**                     |
| Cliente    | campanhas de marketing                                       | promoção              | consentimento (I) ou legítimo interesse (IX) com opt-out |
| Lojista    | nome, telefone, CPF/CNPJ, dados bancários/Pix, documentos    | cadastro e repasse    | contrato (V), obrigação legal (II)                       |
| Entregador | nome, telefone, CPF, veículo, documentos, localização        | cadastro e corrida    | contrato (V)                                             |
| Todos      | IP, user agent, logs de auditoria                            | segurança, prova      | legítimo interesse (IX), Marco Civil art. 15             |

## Verificações

### Transparência e consentimento (arts. 6º VI, 8º, 9º)

| #   | Verificação                                                                        | Onde olhar                                                                       | Situação inicial        |
| --- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------- |
| T1  | Política de privacidade e termos acessíveis antes do cadastro, com versão          | `/privacidade`, `/termos`, `/entrar`                                             | parcial: `/privacidade` e `/termos` públicos com data, sem número de versão visível; texto desatualizado (R3-065) |
| T2  | O aceite do **cliente** é gravado com data e versão (prova do art. 8º §2º)         | `entrar/actions.ts:35` diz "termos vêm no checkout"; checkout não grava          | atende no login por SMS (2 `consent_records` com versão e IP, runtime); não atende em `/entregador` e no login por senha (R3-073) |
| T3  | `ConsentRecord` (histórico de versão, IP) é usado                                  | nenhum código grava ou lê                                                        | parcial: gravado no login; cadastros de loja e entregador não gravam (R3-073) |
| T4  | Aceite é dado pelo próprio titular — nunca por terceiro em nome dele               | `loja/entregadores/actions.ts:65` grava aceite do entregador convidado pela loja | parcial: R3-007 corrigido no `create`; o convite ainda altera usuário existente e ativa sem aceite (R3-062) |
| T5  | Marketing (campanhas) só para quem consentiu ou com opt-out claro em cada mensagem | `admin/notificacoes/actions.ts`, worker de campanhas                             | parcial: campanha só push e filtra `marketingOptIn`, mas nada grava o campo nem oferece opt-out (R3-072) |
| T6  | Mudança de versão dos termos pede novo aceite                                      | —                                                                                | não atende: decisão do dono (termos publicados no admin com novo aceite) não implementada; versão é constante (R3-073) |

### Direitos do titular (art. 18)

| #   | Verificação                                                                                   | Onde olhar                                   | Situação inicial                                                                                             |
| --- | --------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| D1  | Confirmação e acesso: exportação inclui **todos** os dados pessoais do titular                | `conta/dados/actions.ts` `exportarMeusDados` | não atende: faltam favoritos, receitas, comprovantes, push, CPF, opt-in, CityInterest, dados de entregador e lojista (R3-063) |
| D2  | Portabilidade: formato estruturado (JSON) e legível                                           | idem                                         | atende (JSON, `attachment`, `no-store`) |
| D3  | Exportação registra `DataRequest` `EXPORT` (prova de atendimento)                             | enum `DataRequestType.EXPORT` nunca usado    | atende (runtime: `DataRequest EXPORT` = 1) |
| D4  | Eliminação: excluir conta anonimiza o que precisa ficar (pedido fiscal) e apaga o resto       | `excluirMinhaConta`                          | não atende: ficam CPF, receita e comprovante no storage, OTP, CityInterest, notificações, dados do entregador e do dono (R3-064). Bloqueio com atividade: decisão implementada no código novo, revalidar |
| D5  | Depois de excluir, login com o mesmo telefone cria conta nova limpa, sem herdar nada          | runtime                                      | atende (runtime: id novo, sem pedidos nem endereços) |
| D6  | Lojista e entregador também conseguem exercer os direitos (hoje só há tela no app do cliente) | `/conta/dados` só no web                     | não atende: lojista e entregador sem tela própria; no app novo `/api/app/v1/eu/dados` existe, revalidar (R3-063, R3-065) |
| D7  | Alguém na plataforma vê e conclui os `DataRequest` dentro do prazo                            | nenhuma tela lê `DataRequest`                | não atende (R3-001b, pendente desde a PIE) |
| D8  | Correção de dados: o titular edita nome, telefone, e-mail, endereço                           | `/conta`                                     | parcial: nome e endereço editáveis; telefone e e-mail não (não testado em tela: navegador proibido) |

### Minimização, necessidade e retenção (art. 6º III, art. 15, 16)

| #   | Verificação                                                                                          | Situação inicial      |
| --- | ---------------------------------------------------------------------------------------------------- | --------------------- |
| M1  | Telefone/endereço do cliente aparece para a loja e o entregador **só** durante o pedido ativo        | parcial: a loja vê o telefone também em pedidos já encerrados no dia |
| M2  | O entregador vê só o necessário (nome, endereço, telefone mascarado ou temporário?)                  | não atende: entregador da cidade vê endereço e telefone antes de aceitar (R3-068) |
| M3  | Receitas médicas: acesso restrito à loja do pedido; URL não pública; prazo de descarte               | parcial: bucket privado e URL assinada; host interno, cache público, sem trilha nem descarte (R3-067, R3-064, R3-074) |
| M4  | `OtpCode`, `Session` expiradas, `NotificationLog`, `AuditLog`: há rotina de limpeza e prazo definido | não atende: nenhuma limpeza agendada nem prazo (R3-074) |
| M5  | Localização do entregador: só durante corrida, não guardada além do necessário                       | parcial: rota do app apaga a posição sem corrida; a ação do painel grava sem corrida (R3-079). Rastreio ao vivo: ver seção abaixo |
| M6  | Exportação e telas de admin não expõem dado além do necessário (CPF completo, etc.)                  | parcial: admin vê CPF completo do entregador (`formatDocument`); exportação não expõe dado de terceiro |

### Segurança (art. 46, Guia ANPD)

| #   | Verificação                                                                                                           | Situação inicial                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| S1  | Controle de acesso por perfil e por tenant (MATRIZ-DE-PERMISSOES.md 100% verde)                                       | parcial: IDOR sem achado nas ações testadas; falhas de papel e cadastro (R3-060, R3-061, R3-076, R3-081) |
| S2  | Senha do super admin com hash forte; política mínima; troca da senha provisória obrigatória                           | parcial: scrypt com sal; senha provisória sem troca obrigatória (PIE R4-014) |
| S3  | OTP: expira, tentativas limitadas, rate limit por telefone e IP, código nunca em log/resposta fora de `development`   | atende no runtime (tentativas, expiração, reuso, concorrência); `exposeCode` só com `NODE_ENV=development`, e as imagens fixam `production`. O `console` loga o código, recusado em produção |
| S4  | Cookies `HttpOnly`, `Secure` em produção, `SameSite`; sessão revogada ao bloquear usuário                             | parcial: `HttpOnly` e `SameSite=Lax`; `Secure` só em HTTPS; bloqueio revoga sessão; cookie de impersonation sem `Secure` (R3-080) |
| S5  | Cabeçalhos: CSP, `X-Frame-Options`/`frame-ancestors`, HSTS no Nginx                                                   | atende por leitura: CSP com nonce, `X-Frame-Options DENY`, HSTS no Nginx do host; não conferido em produção |
| S6  | Logs sem telefone completo, CPF, token, OTP, conteúdo de receita                                                      | parcial: pino redige `phone`, `code` e `token`; o `console` do OTP loga telefone e código em dev; erro do WhatsApp loga o corpo da resposta |
| S7  | Segredos fora do repositório e do histórico (`gitleaks`)                                                              | parcial: busca manual sem achado; gitleaks pendente (ausente) |
| S8  | Backups do Postgres cifrados ou em local de acesso restrito; restauração testada                                      | não atende: dump sem cifragem nem permissão (R3-075) |
| S9  | Uploads: tipo verificado pelo conteúdo, tamanho máximo, sem SVG executável, bucket privado para documentos e receitas | parcial: tipo pelo conteúdo, 8 MB, SVG recusado; contexto público aberto a todos (R3-070) |
| S10 | Webhook de pagamento com assinatura verificada e idempotência                                                         | atende (sem assinatura e assinatura errada 401; PIE A4) |
| S11 | Ações administrativas e impersonation auditadas com quem, quando, IP e motivo                                         | parcial: auditoria existe; runtime de impersonation bloqueado nesta rodada; R3-002 segue |
| S12 | Dependências sem vulnerabilidade alta/crítica conhecida (`pnpm audit --prod`, `osv-scanner`)                          | não atende: next e sharp com falha alcançável (R3-078) |

### Incidentes e governança (arts. 37, 41, 48)

| #   | Verificação                                                            | Situação inicial                                       |
| --- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| G1  | Canal do encarregado (DPO) publicado na política de privacidade        | parcial: e-mail do encarregado publicado; sem nome |
| G2  | Sentry/observabilidade não envia dado pessoal (scrubbing configurado)  | parcial: `beforeSend` remove e-mail, IP e telefone do usuário, mas não de `extra`/mensagem; DSN vazio no ambiente local |
| G3  | Registro das operações de tratamento (art. 37) — o mapa acima, mantido | parcial: mapa abaixo atualizado com receita, documentos, localização e Firebase |
| G4  | Procedimento de comunicação de incidente à ANPD e titulares (art. 48)  | não se aplica ao código: pendência do controlador |


## Rodada 3: decisões do dono e novos tratamentos (2026-11-02)

Comportamento esperado usado na verificação: push por Firebase; rastreio ao vivo com a posição do entregador em segundo plano e Google Maps; documentos só de farmácia e entregador; exclusão bloqueada com pedido ou corrida ativa; termos publicados no admin, com novo aceite.

| Titular | Dado novo | Finalidade | Observação técnica |
| --- | --- | --- | --- |
| Entregador | localização precisa em segundo plano | rastreio do pedido | só com corrida ativa; apagar ao encerrar; não guardar trilha; no Google Maps só para exibir |
| Cliente e entregador | token FCM do aparelho | aviso de pedido | apagar na exclusão e no logout (`PushDevice` já sai na exclusão) |
| Todos | telefone e idToken no Firebase Auth | login | Google como operador: transferência internacional (art. 33) precisa estar na política |
| Entregador e farmácia | documentos | cadastro | bucket privado, prazo de retenção, fora da exportação em claro |

## Play: Segurança dos dados (rascunho para o dono revisar)

Com base no que o código coleta hoje (`apps/mobile`, `/api/app/v1`, schema):

- **Informações pessoais:** nome, telefone, e-mail (opcional), endereço; CPF e chave Pix (entregador). Coletados, não vendidos; necessários para a função.
- **Localização precisa:** entregador, também em segundo plano. Exige o formulário de declaração de permissões, um vídeo com a divulgação em destaque e o pedido de permissão, e a divulgação no app antes do pedido. Para o cliente, só se o app usar `expo-location` (está nas dependências): conferir.
- **Fotos:** receita, comprovante Pix e documentos.
- **Saúde:** receita médica (farmácia), declarar como "informações de saúde".
- **Financeiro:** histórico de compras; chave Pix do entregador.
- **IDs do aparelho:** token de push (FCM/Expo).
- **Diagnóstico:** só se o Sentry for ligado.
- **Compartilhamento:** loja e entregador recebem por ação do usuário (pedido); Google (Firebase e Maps) como prestador de serviço.
- **Segurança:** criptografia em trânsito (HTTPS); exclusão por pedido, e o link Web é obrigatório (falta: R3-065).

## Farmácia: levantamento de risco frente à RDC 44/2009 e à RDC 812/2023

**Isto não é parecer jurídico.** É uma comparação técnica do fluxo do código com o texto das normas, para o dono decidir com a assessoria. Textos lidos: RDC 44/2009 (BVS/MS) e RDC 812/2023 (Anvisalegis), que altera a Portaria 344/98 e o art. 52 §2º da RDC 44.

| Norma | O que diz (resumo) | O app hoje | Risco |
| --- | --- | --- | --- |
| RDC 44 art. 52 caput | dispensação remota só por farmácia aberta com farmacêutico presente o tempo todo | não confere farmacêutico responsável nem horário | médio |
| art. 52 §1º | receita apresentada e avaliada pelo farmacêutico | foto enviada; "avaliar" é texto na tela; nenhum registro de quem avaliou nem do CRF | médio |
| art. 52 §2º (RDC 812) | controlado por meio remoto vedado, salvo legislação específica | `CONTROLLED` bloqueado no carrinho e no checkout (runtime ok) | baixo |
| Portaria 344 art. 34-A/34-B (RDC 812) | entrega remota de controlado permitida ao dispensador com retenção da via original; **vedada compra e venda pela internet** | coerente com o bloqueio; não tentar liberar controlado pelo app | baixo, se mantido |
| art. 53 caput e §1º | pedido pela internet pelo site da própria farmácia ou rede, `.com.br`, com razão social, CNPJ, RT/CRF, licença, AFE na página | marketplace de terceiros; a loja não exibe RT, CRF, licença nem AFE | **alto** |
| art. 53 §2º | vedada oferta de medicamento em site que não pertença a farmácia licenciada | a vitrine do Rapidinho oferece medicamentos | **alto**: principal ponto para a decisão |
| art. 54 | vedada imagem, propaganda e promoção de medicamento sob prescrição; lista só com nome, princípio ativo, apresentação, registro, detentor e preço | cadastro aceita foto, destaque, cupom e impulsionamento em qualquer produto, e não tem campo de registro na Anvisa | alto |
| art. 56 | transporte é responsabilidade da farmácia; terceirizado só por empresa regularizada | entregador da plataforma pode levar | médio |
| art. 58 | canal direto com o farmacêutico; cartão impresso com nome e telefone | telefone da loja aparece; sem farmacêutico identificado | médio |
| LGPD art. 11 | receita é dado sensível; finalidade, acesso e descarte | R3-064, R3-067, R3-074 | alto |

Opções para o dono: (a) farmácia só com produtos isentos de prescrição na vitrine, e receita por contato direto com a farmácia; (b) manter, com campos obrigatórios de RT/CRF/AFE por farmácia, lista sem imagem para Rx, registro da avaliação da receita e descarte com prazo, após consulta jurídica; (c) tirar o segmento até a consulta.
