# GitHub nesta nuvem: só API REST

Nas sessões do Claude Code na nuvem, a API GraphQL do GitHub é bloqueada. Comandos `gh` que dependem dela (`gh pr create`, `gh pr list`, `gh pr view`, `gh issue view`) falham com HTTP 403. Use `gh api` (REST).

O `gh auth status` acusa token inválido, mas isso é esperado: o token é injetado pelo proxy da sessão e o `gh api` funciona. Teste com `gh api repos/JHerodek/JL --jq .full_name`.

| Ação | Comando |
|---|---|
| Abrir PR (draft) | `gh api repos/JHerodek/JL/pulls -f title='<título>' -f head='<branch>' -f base='<base>' -f body="$BODY" -F draft=true --jq .html_url` |
| Listar PRs abertos | `gh api 'repos/JHerodek/JL/pulls?state=open&per_page=100' --jq '.[] \| "\(.number) \(.head.ref) <- \(.base.ref)"'` |
| Ver um PR | `gh api repos/JHerodek/JL/pulls/<n> --jq '{title, state, head: .head.ref, base: .base.ref}'` |
| Diff de um PR | `gh api repos/JHerodek/JL/pulls/<n> -H 'Accept: application/vnd.github.diff'` |
| Ler uma issue | `gh api repos/JHerodek/JL/issues/<n> --jq '{title, body, state}'` |

- Monte o corpo do PR numa variável (`BODY=$(cat <<'EOF' ... EOF)`) para preservar quebras de linha.
- **Nunca** use a API para merge (`/merge`), para apagar algo (`-X DELETE`) ou para mudar configurações do repositório. O hook `validate-bash.sh` bloqueia esses casos.
- Fora da nuvem (terminal local com `gh auth login` feito), os comandos `gh pr ...` normais também funcionam, mas os de cima valem nos dois ambientes.
