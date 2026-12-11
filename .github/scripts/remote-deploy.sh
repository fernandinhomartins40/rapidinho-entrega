#!/usr/bin/env bash
#
# Executado NA VPS pelo workflow de deploy.
#
# Recebe por ambiente: APP_ROOT, RELEASE e (opcional) DEPLOY_PORT.
# Sobe a release nova, aplica as migrations e só troca o link `current` depois
# que a aplicação responde. Se a release nova subir e não responder, a anterior
# é recolocada no ar automaticamente (ver `reverter_para_anterior`).

set -euo pipefail

APP_ROOT="${APP_ROOT:?APP_ROOT não informado}"
RELEASE="${RELEASE:?RELEASE não informada}"
# Sem isto o compose cairia na tag `dev` e subiria outra imagem que não a desta
# release — o pior tipo de deploy: o que diz que funcionou.
RELEASE_TAG="${RELEASE_TAG:?RELEASE_TAG não informada}"
GHCR_OWNER="${GHCR_OWNER:?GHCR_OWNER não informado}"
export RELEASE_TAG

RELEASE_DIR="$APP_ROOT/releases/$RELEASE"
CURRENT_LINK="$APP_ROOT/current"
ENV_FILE="$APP_ROOT/.env"

cd "$RELEASE_DIR"

# O .env vive fora da release: sobrevive a deploy e guarda as senhas geradas.
ln -sfn "$ENV_FILE" "$RELEASE_DIR/.env"

DEPLOY_PORT="$(awk -F= '$1=="DEPLOY_PORT"{sub(/^[^=]*=/,"");print;exit}' "$ENV_FILE" | tr -d '\r')"
: "${DEPLOY_PORT:?DEPLOY_PORT ausente no .env}"

compose() {
  docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"
}

# Release que está no ar ANTES deste deploy: o diretório para onde `current`
# aponta e a tag gravada no .env. Lidas agora, antes de qualquer troca.
RELEASE_ANTERIOR_DIR="$(readlink -f "$CURRENT_LINK" 2>/dev/null || true)"
RELEASE_ANTERIOR_TAG="$(awk -F= '$1=="RELEASE_TAG"{sub(/^[^=]*=/,"");print;exit}' "$ENV_FILE" | tr -d '\r')"

saude_ok() {
  curl -fsS --max-time 5 "http://127.0.0.1:${DEPLOY_PORT}/api/health" >/dev/null 2>&1
}

# Chamado quando a release nova já substituiu os containers e não respondeu.
# Sem isto, o site ficava com a versão quebrada no ar até um rollback manual.
# Não desfaz migrations: elas precisam continuar compatíveis com a versão
# anterior (ver DEPLOY.md). Sempre termina com erro, para o workflow falhar.
reverter_para_anterior() {
  if [ -z "$RELEASE_ANTERIOR_DIR" ] || [ ! -d "$RELEASE_ANTERIOR_DIR" ] \
    || [ -z "$RELEASE_ANTERIOR_TAG" ] || [ "$RELEASE_ANTERIOR_TAG" = "$RELEASE_TAG" ]; then
    echo "Não há release anterior registrada para recolocar no ar." >&2
    exit 1
  fi

  echo "==> Recolocando no ar a release anterior ($RELEASE_ANTERIOR_TAG)" >&2
  # A imagem anterior costuma estar no disco; o pull só cobre o caso de ela ter
  # sido apagada. Falhar aqui não impede a tentativa com o que estiver local.
  for servico in web admin realtime worker nginx; do
    DOCKER_CONFIG="$GHCR_DOCKER_CONFIG" docker pull \
      "ghcr.io/${GHCR_OWNER}/rapidinho-${servico}:${RELEASE_ANTERIOR_TAG}" >/dev/null 2>&1 || true
  done

  (
    cd "$RELEASE_ANTERIOR_DIR"
    RELEASE_TAG="$RELEASE_ANTERIOR_TAG" compose up -d --remove-orphans
  ) || {
    echo "::error::Falha ao recolocar a release anterior no ar." >&2
    exit 1
  }

  for tentativa in $(seq 1 30); do
    if saude_ok; then
      echo "::error::A release $RELEASE_TAG não respondeu; a anterior ($RELEASE_ANTERIOR_TAG) voltou ao ar." >&2
      exit 1
    fi
    sleep "${ESPERA_SAUDE:-4}"
  done

  echo "::error::Nem a release nova nem a anterior responderam. Verifique a VPS." >&2
  RELEASE_TAG="$RELEASE_ANTERIOR_TAG" compose logs --tail=80 nginx web admin >&2 || true
  exit 1
}

# Credencial do GHCR isolada numa pasta só desta aplicação.
#
# A VPS é compartilhada, e outros projetos guardam o PRÓPRIO login do GHCR no
# ~/.docker do root. Um `docker login`/`docker logout` global sobrescreveria e
# depois apagaria essa credencial, quebrando o deploy deles. Aqui o login (feito
# pelo workflow com o GITHUB_TOKEN do job) mora em $GHCR_DOCKER_CONFIG, vale só
# para os `pull` abaixo e é apagado ao final, com sucesso ou falha.
GHCR_DOCKER_CONFIG="$APP_ROOT/.docker-ghcr"
trap 'rm -rf "$GHCR_DOCKER_CONFIG"' EXIT

echo "==> Baixando imagens da release $RELEASE_TAG do GHCR"
for servico in web admin realtime worker migrate nginx; do
  DOCKER_CONFIG="$GHCR_DOCKER_CONFIG" docker pull "ghcr.io/${GHCR_OWNER}/rapidinho-${servico}:${RELEASE_TAG}"
done

echo "==> Subindo banco, cache e storage"
compose up -d postgres redis minio minio-init

# `depends_on: service_healthy` cobre o boot dos apps, mas a migration roda
# fora do compose e precisa do banco pronto antes.
echo "==> Aguardando o Postgres aceitar conexão"
for tentativa in $(seq 1 30); do
  if compose exec -T postgres pg_isready -q; then
    echo "    Postgres pronto (tentativa $tentativa)"
    break
  fi
  if [ "$tentativa" -eq 30 ]; then
    echo "Postgres não respondeu em 60s" >&2
    compose logs --tail=50 postgres >&2
    exit 1
  fi
  sleep 2
done

echo "==> Aplicando migrations"
# O estágio `migrator` do Dockerfile: a imagem final é o standalone do Next e
# não carrega o CLI do Prisma, que é devDependency.
# `-T` e `< /dev/null`: sem eles o `run` herda a entrada padrão do script.
# Quando o script chegava por `bash -s`, isso consumia o resto dele em silêncio.
compose --profile ferramentas run --rm -T migrate < /dev/null || {
  echo "Falha ao aplicar migrations — a versão anterior segue no ar." >&2
  exit 1
}

# Cidade, bairros, categorias e planos são configuração, não dado de teste:
# sem eles a home não tem nem cidade para oferecer. Roda sempre, porque é
# idempotente, e nunca semeia lojas ou produtos fictícios.
echo "==> Semeando dados essenciais"
compose --profile ferramentas run --rm -T \
  -e SEED_MODE=essencial \
  migrate pnpm --filter @rapidinho/database seed:essencial < /dev/null || {
  echo "Falha ao semear os dados essenciais — a versão anterior segue no ar." >&2
  exit 1
}

echo "==> Subindo aplicação"
# Com `depends_on: service_healthy`, um web ou admin que não fica saudável faz
# o próprio `up` devolver erro ("dependency failed to start"). Com `set -e` o
# script saía aqui, sem voltar para a release anterior.
SUBIU=1
compose up -d --remove-orphans || SUBIU=0

SAUDAVEL=0
if [ "$SUBIU" -eq 1 ]; then
  echo "==> Verificando saúde na porta $DEPLOY_PORT"
  for tentativa in $(seq 1 30); do
    if saude_ok; then
      echo "    Aplicação respondendo (tentativa $tentativa)"
      SAUDAVEL=1
      break
    fi
    sleep "${ESPERA_SAUDE:-4}"
  done
else
  echo "O compose não conseguiu subir a release $RELEASE_TAG." >&2
fi

if [ "$SAUDAVEL" -ne 1 ]; then
  echo "A aplicação não ficou de pé. Logs recentes:" >&2
  compose ps >&2 || true
  compose logs --tail=80 nginx web admin >&2 || true
  reverter_para_anterior
fi

# Só agora a release vira a atual: até aqui um erro deixaria o link apontando
# para uma versão que sobe.
ln -sfn "$RELEASE_DIR" "$CURRENT_LINK"
if grep -q '^RELEASE_TAG=' "$ENV_FILE"; then
  sed -i "s/^RELEASE_TAG=.*/RELEASE_TAG=$RELEASE_TAG/" "$ENV_FILE"
else
  printf 'RELEASE_TAG=%s\n' "$RELEASE_TAG" >> "$ENV_FILE"
fi
echo "==> Release $RELEASE publicada"

# Mantém as 5 últimas releases para rollback manual; o resto é lixo em disco.
if [ -d "$APP_ROOT/releases" ]; then
  cd "$APP_ROOT/releases"
  ls -1dt */ 2>/dev/null | tail -n +6 | while read -r antiga; do
    alvo="${antiga%/}"
    if [ "$alvo" != "$RELEASE" ]; then
      rm -rf -- "$alvo"
      echo "    Release antiga removida: $alvo"
    fi
  done
fi

echo "==> Deploy concluído"
