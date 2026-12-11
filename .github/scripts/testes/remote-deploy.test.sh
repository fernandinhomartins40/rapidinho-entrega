#!/usr/bin/env bash
#
# Testa o remote-deploy.sh sem VPS: `docker` e `curl` são trocados por stubs
# que registram as chamadas e respondem à saúde conforme a release que está
# "no ar". Roda no CI (job verificar) e localmente:
#   bash .github/scripts/testes/remote-deploy.test.sh

set -uo pipefail

SCRIPT="$(cd "$(dirname "$0")/.." && pwd)/remote-deploy.sh"
FALHAS=0

preparar() {
  # $1 = tags saudáveis (separadas por espaço); $2 = "sim" se já há release no ar;
  # $3 = tags cujo "up" falha, como quando um serviço fica unhealthy (opcional)
  BASE="$(mktemp -d)"
  APP_ROOT="$BASE/app"
  mkdir -p "$APP_ROOT/releases/nova" "$BASE/bin"
  printf 'DEPLOY_PORT=3100\n' > "$APP_ROOT/.env"
  if [ "$2" = "sim" ]; then
    mkdir -p "$APP_ROOT/releases/antiga"
    ln -s "$APP_ROOT/releases/antiga" "$APP_ROOT/current"
    printf 'RELEASE_TAG=antiga\n' >> "$APP_ROOT/.env"
    printf 'antiga' > "$BASE/no-ar"
  fi
  printf '%s' "$1" > "$BASE/saudaveis"
  printf '%s' "${3:-}" > "$BASE/falha-up"

  cat > "$BASE/bin/docker" <<STUB
#!/usr/bin/env bash
echo "\$(basename "\$PWD")|\${RELEASE_TAG:-}|\$*" >> "$BASE/chamadas"
case "\$*" in
  *" up -d --remove-orphans"*)
    printf '%s' "\${RELEASE_TAG:-}" > "$BASE/no-ar"
    for tag in \$(cat "$BASE/falha-up"); do
      [ "\$tag" = "\${RELEASE_TAG:-}" ] && { echo "dependency failed to start" >&2; exit 1; }
    done ;;
esac
exit 0
STUB
  cat > "$BASE/bin/curl" <<STUB
#!/usr/bin/env bash
no_ar="\$(cat "$BASE/no-ar" 2>/dev/null)"
for tag in \$(cat "$BASE/saudaveis"); do
  [ "\$tag" = "\$no_ar" ] && exit 0
done
exit 7
STUB
  chmod +x "$BASE/bin/docker" "$BASE/bin/curl"
}

rodar() {
  PATH="$BASE/bin:$PATH" APP_ROOT="$APP_ROOT" RELEASE=nova RELEASE_TAG=nova \
    GHCR_OWNER=dono ESPERA_SAUDE=0 bash "$SCRIPT" > "$BASE/saida" 2>&1
  STATUS=$?
}

conferir() {
  # $1 = descrição; $2 = condição já avaliada (0 = ok)
  if [ "$2" -eq 0 ]; then
    echo "ok   - $1"
  else
    echo "FALHA - $1"
    sed 's/^/       /' "$BASE/saida" | tail -n 15
    FALHAS=$((FALHAS + 1))
  fi
}

tag_no_env() { awk -F= '$1=="RELEASE_TAG"{print $2}' "$APP_ROOT/.env"; }

# 1. Release nova saudável: vira a atual.
preparar "nova antiga" sim; rodar
conferir "release saudável termina com sucesso" "$([ "$STATUS" -eq 0 ]; echo $?)"
conferir "current aponta para a nova" "$([ "$(readlink -f "$APP_ROOT/current")" = "$APP_ROOT/releases/nova" ]; echo $?)"
conferir ".env registra a tag nova" "$([ "$(tag_no_env)" = "nova" ]; echo $?)"
conferir "sem rollback" "$(! grep -q 'antiga|antiga|compose' "$BASE/chamadas"; echo $?)"

# 2. Nova não responde e a anterior sim: a anterior volta ao ar e o deploy falha.
preparar "antiga" sim; rodar
conferir "deploy falha" "$([ "$STATUS" -ne 0 ]; echo $?)"
conferir "a release anterior volta ao ar" "$([ "$(cat "$BASE/no-ar")" = "antiga" ]; echo $?)"
conferir "o up da anterior roda na pasta dela" "$(grep -q '^antiga|antiga|compose .* up -d --remove-orphans' "$BASE/chamadas"; echo $?)"
conferir "current continua na anterior" "$([ "$(readlink -f "$APP_ROOT/current")" = "$APP_ROOT/releases/antiga" ]; echo $?)"
conferir ".env continua com a tag anterior" "$([ "$(tag_no_env)" = "antiga" ]; echo $?)"
conferir "o log diz que a anterior voltou" "$(grep -q 'a anterior (antiga) voltou ao ar' "$BASE/saida"; echo $?)"

# 3. Nenhuma das duas responde: falha e avisa.
preparar "" sim; rodar
conferir "deploy falha sem nenhuma saudável" "$([ "$STATUS" -ne 0 ]; echo $?)"
conferir "avisa que nenhuma respondeu" "$(grep -q 'Nem a release nova nem a anterior' "$BASE/saida"; echo $?)"
conferir "current não muda" "$([ "$(readlink -f "$APP_ROOT/current")" = "$APP_ROOT/releases/antiga" ]; echo $?)"

# 4. Primeiro deploy (nada no ar) e a nova não responde: falha sem tentar rollback.
preparar "" nao; rodar
conferir "primeiro deploy falha" "$([ "$STATUS" -ne 0 ]; echo $?)"
conferir "diz que não há anterior" "$(grep -q 'Não há release anterior' "$BASE/saida"; echo $?)"
conferir "current não é criado" "$([ ! -e "$APP_ROOT/current" ]; echo $?)"

# 5. O próprio up da nova falha (serviço unhealthy): a anterior volta do mesmo jeito.
preparar "antiga" sim "nova"; rodar
conferir "up falha: deploy falha" "$([ "$STATUS" -ne 0 ]; echo $?)"
conferir "up falha: a release anterior volta ao ar" "$([ "$(cat "$BASE/no-ar")" = "antiga" ]; echo $?)"
conferir "up falha: o log diz que a anterior voltou" "$(grep -q 'a anterior (antiga) voltou ao ar' "$BASE/saida"; echo $?)"
conferir "up falha: current continua na anterior" "$([ "$(readlink -f "$APP_ROOT/current")" = "$APP_ROOT/releases/antiga" ]; echo $?)"

if [ "$FALHAS" -gt 0 ]; then
  echo "$FALHAS verificação(ões) falharam."
  exit 1
fi
echo "Todas as verificações passaram."
