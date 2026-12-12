#!/usr/bin/env bash
# PreToolUse (Bash): bloqueia comandos perigosos antes de rodar.
# ATENÇÃO: filtro por padrão de texto é rede de proteção, não fronteira de segurança.
# A barreira real são as regras "deny" em .claude/settings.json e credenciais de
# escopo mínimo (o Claude não tem chave SSH da AWS nem acesso ao banco de produção).
#
# O comando é dividido em segmentos (;, &&, ||, |, quebra de linha) e cada segmento
# é avaliado sozinho, para que a flag de um comando não seja atribuída a outro
# (ex.: "git push ... && gh api ... -f title=x" não é force push).
set -u

input="$(cat)"
if command -v jq >/dev/null 2>&1; then
  cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"
else
  cmd="$(printf '%s' "$input" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("command",""))' 2>/dev/null)"
fi
[ -z "$cmd" ] && exit 0

block() {
  echo "Bloqueado pelo hook validate-bash: $1" >&2
  exit 2
}

# Produção: nenhum acesso remoto ao servidor da AWS, ao banco ou à mídia reais.
# (checado no comando inteiro: o nome do programa não depende de flags de outro segmento)
if printf '%s' "$cmd" | grep -Eq '(^|[;&|(`[:space:]])(ssh|scp|rsync|sftp)([[:space:]]|$)'; then
  block "acesso remoto (ssh/scp/rsync/sftp) é proibido; deploy e produção são manuais e feitos pelo usuário."
fi
if printf '%s' "$cmd" | grep -Eq '(^|[;&|(`[:space:]])aws[[:space:]]+(ec2|ssm|s3|rds|lightsail)'; then
  block "comandos da AWS contra a infraestrutura de produção são proibidos."
fi

# Avaliação por segmento.
segments="$(printf '%s\n' "$cmd" | sed -E 's/(\&\&|\|\||;|\|)/\n/g')"
while IFS= read -r seg; do
  [ -z "${seg//[[:space:]]/}" ] && continue

  # Git: sem force push e sem push na main.
  if printf '%s' "$seg" | grep -Eq '(^|[[:space:]])git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+push([[:space:]]|$)'; then
    if printf '%s' "$seg" | grep -Eq '([[:space:]](--force|--force-with-lease|--force-if-includes)(=|[[:space:]]|$)|[[:space:]]-[a-zA-Z]*f[a-zA-Z]*([[:space:]]|$)|[[:space:]]\+[^[:space:]]+)'; then
      block "force push é proibido."
    fi
    if printf '%s' "$seg" | grep -Eq '[[:space:]:](refs/heads/)?main([[:space:]]|$)'; then
      block "push na branch main é proibido; abra um PR."
    fi
  fi

  # GitHub: merge de PR só pelo usuário; nada de apagar via API.
  if printf '%s' "$seg" | grep -Eq '(^|[[:space:]])gh[[:space:]]+pr[[:space:]]+merge'; then
    block "merge de PR é feito só pelo usuário."
  fi
  if printf '%s' "$seg" | grep -Eq '(^|[[:space:]])gh[[:space:]]+api([[:space:]]|$)'; then
    if printf '%s' "$seg" | grep -Eq '/merge([[:space:]/?'"'"'"]|$)'; then
      block "merge de PR pela API é feito só pelo usuário."
    fi
    if printf '%s' "$seg" | grep -Eiq '(-X|--method)[[:space:]=]*DELETE'; then
      block "DELETE pela API do GitHub é proibido."
    fi
  fi

  # rm -rf em alvos amplos.
  if printf '%s' "$seg" | grep -Eq '(^|[[:space:]])rm[[:space:]]+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)[a-zA-Z]*[[:space:]]+(/|~|\$HOME|\.|\*|\.\.)([[:space:]]|/?$)'; then
    block "rm -rf em diretório amplo (/, ~, ., .., *) é proibido."
  fi
done <<< "$segments"

exit 0
