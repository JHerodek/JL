#!/usr/bin/env bash
# PreToolUse (Bash): bloqueia comandos perigosos antes de rodar.
# ATENÇÃO: filtro por padrão de texto é rede de proteção, não fronteira de segurança.
# A barreira real são as regras "deny" em .claude/settings.json e credenciais de
# escopo mínimo (o Claude não tem chave SSH da AWS nem acesso ao banco de produção).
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
if printf '%s' "$cmd" | grep -Eq '(^|[;&|[:space:]])(ssh|scp|rsync|sftp)([[:space:]]|$)'; then
  block "acesso remoto (ssh/scp/rsync/sftp) é proibido; deploy e produção são manuais e feitos pelo usuário."
fi
if printf '%s' "$cmd" | grep -Eq '(^|[;&|[:space:]])aws[[:space:]]+(ec2|ssm|s3|rds|lightsail)'; then
  block "comandos da AWS contra a infraestrutura de produção são proibidos."
fi

# Git: sem force push, sem push na main, sem merge de PR.
if printf '%s' "$cmd" | grep -Eq 'git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+push'; then
  if printf '%s' "$cmd" | grep -Eq '(--force|--force-with-lease|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[^[:space:]]+)'; then
    block "force push é proibido."
  fi
  if printf '%s' "$cmd" | grep -Eq '[[:space:]](origin[[:space:]]+)?(HEAD:)?(refs/heads/)?main([[:space:]]|$)'; then
    block "push na branch main é proibido; abra um PR."
  fi
fi
if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+pr[[:space:]]+merge'; then
  block "merge de PR é feito só pelo usuário."
fi

# rm -rf em alvos amplos.
if printf '%s' "$cmd" | grep -Eq 'rm[[:space:]]+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)[a-zA-Z]*[[:space:]]+(/|~|\$HOME|\.|\*|\.\.)([[:space:]]|/?$)'; then
  block "rm -rf em diretório amplo (/, ~, ., .., *) é proibido."
fi

exit 0
