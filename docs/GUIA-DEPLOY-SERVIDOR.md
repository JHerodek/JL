# Guia: colocar o servidor do LJ no ar (para leigo)

Passo a passo para quem nunca fez isso, feito a partir de um computador com **Windows**. Leia tudo uma vez antes de começar.

**O que é o servidor:** um computador alugado na nuvem (AWS) que fica ligado o tempo todo e passa as mensagens, fotos, desenhos e localização de um celular para o outro. Sem ele o app não funciona: nem o pareamento acontece.

**Ordem certa:** primeiro este guia (servidor no ar), depois o [guia do APK](GUIA-APK-WINDOWS.md), usando o endereço do servidor.

**Quanto tempo leva:** de 2 a 3 horas na primeira vez, contando a espera do DNS (valor aproximado).

**O que você precisa:**

- Um cartão de crédito (a AWS pede mesmo no plano gratuito).
- Um endereço (domínio) para o servidor. Veja a Parte 2.
- O mesmo projeto do Firebase usado no guia do APK.
- A pasta `C:\lj-segredos` no seu computador (criada no guia do APK; se ainda não existe, crie com `mkdir C:\lj-segredos` no PowerShell).

Sempre que este guia disser **"no PowerShell"**, é no seu computador (menu Iniciar → digite `PowerShell`). Quando disser **"no servidor"**, é na janela conectada à máquina da AWS (Parte 4). Copie cada comando, cole (botão direito do mouse) e aperte **Enter**.

---

## Parte 1. Criar a máquina na AWS

### 1.1 Conta e alerta de gastos

1. Crie uma conta em https://aws.amazon.com (botão **Criar uma conta da AWS**).
2. **Antes de tudo, crie um alerta de gastos**, para não ter surpresa na fatura: no console, busque **Budgets** → **Criar orçamento** → modelo **Orçamento de gasto zero** (_Zero spend budget_) → coloque seu e-mail → **Criar**. Você recebe um e-mail se qualquer centavo for cobrado.
3. As regras do plano gratuito mudam com o tempo. Confira em https://aws.amazon.com/free o que está incluído e até quando.

### 1.2 Criar a máquina (instância EC2)

1. No canto superior direito do console, escolha a região **América do Sul (São Paulo)**.
2. Busque **EC2** → **Executar instância**.
3. Preencha:
   - **Nome:** `lj`
   - **Imagem (AMI):** **Ubuntu**, versão **Ubuntu Server 24.04 LTS**.
   - **Tipo de instância:** uma marcada como **Qualificado para o nível gratuito** com 1 GB de memória (ex.: `t3.micro` ou `t2.micro`).
   - **Par de chaves (login):** **Criar novo par de chaves** → nome `lj-aws`, tipo **RSA**, formato **.pem** → **Criar**. O navegador baixa o arquivo `lj-aws.pem`. **Mova esse arquivo para `C:\lj-segredos\`** e guarde uma cópia em backup: sem ele você não entra mais na máquina.
   - **Configurações de rede** → marque:
     - **Permitir tráfego SSH de** → **Meu IP**
     - **Permitir tráfego HTTPS da internet**
     - **Permitir tráfego HTTP da internet**
   - **Armazenamento:** troque 8 por **30** GB (fotos e vídeos ficam aqui; confira no site da AWS quanto entra no plano gratuito).
4. **Executar instância**.

### 1.3 IP fixo (IP elástico)

Sem isso, o endereço da máquina muda se ela for reiniciada pelo console, e o app para de achar o servidor.

1. No EC2, menu da esquerda → **IPs elásticos** → **Alocar endereço IP elástico** → **Alocar**.
2. Selecione o IP criado → **Ações** → **Associar endereço IP elástico** → escolha a instância `lj` → **Associar**.
3. **Anote esse IP** (ex.: `18.230.10.20`). Ele é chamado de `<IP>` no resto do guia.

A AWS cobra pelo IPv4 público (cerca de US$ 3,60 por mês pelo preço de 2024), coberto pelos créditos do plano gratuito enquanto eles durarem. Confira o valor atual.

---

## Parte 2. Endereço do servidor (domínio)

O app precisa de um endereço com HTTPS (cadeado), como `lj.seudominio.com.br`. Escolha **uma** opção:

**Opção A: domínio próprio (recomendado, uns R$ 40 por ano para `.com.br`, valor aproximado)**

1. Compre um domínio, por exemplo em https://registro.br.
2. No painel de DNS do domínio, crie um registro do tipo **A**:
   - Nome: `lj` (o endereço fica `lj.seudominio.com.br`)
   - Valor: o `<IP>` da Parte 1.3
3. Seu endereço é `lj.seudominio.com.br`.

**Opção B: endereço gratuito no DuckDNS**

1. Acesse https://www.duckdns.org e entre com uma conta Google ou GitHub.
2. Crie um subdomínio (ex.: `nossolj`) e, no campo **current ip**, coloque o `<IP>` → **update ip**.
3. Seu endereço é `nossolj.duckdns.org`.

**Confira se o endereço já aponta para a máquina** (pode levar de minutos a algumas horas). No PowerShell:

```powershell
nslookup lj.seudominio.com.br
```

Só siga para a Parte 6 quando a resposta mostrar o seu `<IP>`. Antes disso o HTTPS falha.

---

## Parte 3. Arquivos que você prepara no computador

### 3.1 Chave do Firebase para o servidor (notificações)

Sem ela o servidor funciona, mas **não manda notificação**: com o app fechado, o outro não recebe aviso de mensagem, de SOS nem a atualização do widget.

1. Acesse https://console.firebase.google.com → projeto do LJ.
2. Engrenagem → **Configurações do projeto** → aba **Contas de serviço** → **Gerar nova chave privada** → **Gerar chave**.
3. Salve o arquivo baixado como `C:\lj-segredos\fcm-service-account.json`.

Esse arquivo dá acesso ao seu Firebase: nunca envie para ninguém nem coloque dentro de `C:\lj`.

### 3.2 Token do GitHub (para o servidor baixar o código)

O repositório é privado, então o servidor precisa de uma "senha" só de leitura.

1. No GitHub: foto (canto superior direito) → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Preencha:
   - **Token name:** `lj-servidor`
   - **Expiration:** 1 ano (ou o que preferir)
   - **Repository access:** **Only select repositories** → `JHerodek/JL`
   - **Permissions** → **Repository permissions** → **Contents:** **Read-only**
3. **Generate token** e copie o token (começa com `github_pat_`). Guarde num gerenciador de senhas: ele não aparece de novo.

---

## Parte 4. Entrar no servidor

### 4.1 Proteger a chave (só na primeira vez)

O Windows recusa a chave se outras contas puderem lê-la. No PowerShell, rode as três linhas:

```powershell
icacls.exe C:\lj-segredos\lj-aws.pem /reset
icacls.exe C:\lj-segredos\lj-aws.pem /grant:r "$($env:USERNAME):(R)"
icacls.exe C:\lj-segredos\lj-aws.pem /inheritance:r
```

### 4.2 Conectar

No PowerShell (troque `<IP>`):

```powershell
ssh -i C:\lj-segredos\lj-aws.pem ubuntu@<IP>
```

- Na primeira vez ele pergunta `Are you sure you want to continue connecting?`: digite `yes` e Enter.
- Quando aparecer algo como `ubuntu@ip-...:~$`, você está **no servidor**. Os próximos comandos marcados "no servidor" são digitados nessa janela.
- Para sair, digite `exit`.

Se demorar e der **Connection timed out**, provavelmente o IP da sua internet mudou: no EC2, abra a instância → aba **Segurança** → grupo de segurança → **Editar regras de entrada** → na regra SSH, escolha **Meu IP** de novo → **Salvar**.

---

## Parte 5. Preparar o servidor (só na primeira vez)

Tudo **no servidor**, um bloco por vez.

### 5.1 Memória extra (swap)

A máquina tem só 1 GB de memória; o swap evita que o build trave.

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

A segunda linha mantém o swap depois de reiniciar.

### 5.2 Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
exit
```

Conecte de novo (Parte 4.2) e confira:

```bash
docker compose version
```

Deve mostrar uma versão. Se disser "permission denied", saia e entre de novo.

### 5.3 Baixar o código

```bash
git clone https://github.com/JHerodek/JL.git lj
```

- **Username:** seu usuário do GitHub
- **Password:** cole o **token** da Parte 3.2 (nada aparece enquanto cola, é normal)

### 5.4 Configurar o endereço

Troque pelo seu endereço da Parte 2, sem `https://` e sem barra:

```bash
echo "LJ_DOMAIN=lj.seudominio.com.br" > ~/lj/deploy/.env
```

### 5.5 Enviar a chave do Firebase

**No PowerShell** (no seu computador, não no servidor; abra uma janela nova), troque `<IP>`:

```powershell
scp -i C:\lj-segredos\lj-aws.pem C:\lj-segredos\fcm-service-account.json ubuntu@<IP>:lj/deploy/fcm-service-account.json
```

Depois, **no servidor**:

```bash
cd ~/lj/deploy
sudo chown 1000:1000 fcm-service-account.json && sudo chmod 400 fcm-service-account.json
```

Faça este passo **antes** da Parte 6. Se o arquivo não existir na hora de subir, o Docker cria uma pasta com esse nome no lugar; nesse caso rode `rm -r ~/lj/deploy/fcm-service-account.json`, refaça este passo e suba de novo.

---

## Parte 6. Ligar o servidor

**No servidor:**

```bash
cd ~/lj/deploy
docker compose up -d --build
```

A primeira vez leva de 5 a 20 minutos (valor aproximado). Depois confira:

```bash
docker compose ps
```

Os dois serviços (`server` e `caddy`) devem aparecer como **running** (o `server` pode mostrar **healthy** depois de alguns segundos).

Veja se a notificação ficou ligada:

```bash
docker compose logs server | grep -i push
```

Se aparecer **"Push desligado"**, revise a Parte 5.5.

### Conferir no navegador

Abra `https://lj.seudominio.com.br/health` (com o seu endereço). Deve aparecer `{"status":"ok"}` com o **cadeado** na barra do navegador.

Se não abrir ou o cadeado der erro, veja o log do HTTPS:

```bash
docker compose logs caddy
```

Quase sempre é o DNS ainda não apontando para o `<IP>` (Parte 2) ou as portas 80/443 não liberadas (Parte 1.2).

---

## Parte 7. Parear os celulares logo em seguida

**Atenção:** o servidor aceita **um único casal**, e o primeiro aparelho que fizer o pareamento fica com ele. Por isso, assim que o `/health` responder:

1. Gere o APK com `EXPO_PUBLIC_API_URL = "https://lj.seudominio.com.br"` ([guia do APK](GUIA-APK-WINDOWS.md)).
2. Instale nos dois celulares e faça o pareamento.

Não divulgue o endereço do servidor.

### Testar sozinho antes, num celular só

Não é preciso um segundo celular (nem um "celular falso") para ver o app:

1. No seu celular, na tela de pareamento, escolha **Criar casal**, digite seu nome e toque em **Criar casal**. Aparece um código e o botão **Continuar**: toque em **Continuar** sem usar o código. Você entra no app sozinho e pode navegar pelas telas.
2. Quando for parear de verdade: na tela de mensagens toque em **Sair**, espere **pelo menos 10 minutos** desde que o código apareceu (é quando ele expira) e toque em **Criar casal** de novo. O servidor apaga sozinho o pareamento de teste, que nunca foi completado, junto com tudo que você enviou nele.
3. O outro celular usa o código novo em até 10 minutos.

**Não complete o pareamento com um segundo aparelho de teste** (outro celular, emulador ou comando). Com duas pessoas, o casal fica fechado e o servidor recusa qualquer pareamento novo. Não existe botão para desfazer: só apagando todos os dados do servidor.

---

## Atualizar o servidor

Quando houver código novo, **no servidor**:

```bash
cd ~/lj && git pull
cd deploy && docker compose up -d --build
```

O `git pull` pede usuário e token de novo (Parte 3.2). As migrações do banco rodam sozinhas ao iniciar. Os dados não se perdem.

---

## Backup (faça com frequência)

**No servidor:**

```bash
cd ~/lj/deploy && ./backup.sh
```

Isso cria uma pasta em `~/lj/deploy/backups/` com o banco e as mídias. Os 14 últimos backups ficam guardados.

**O backup só protege se sair da máquina.** Copie para o seu computador, **no PowerShell**:

```powershell
scp -i C:\lj-segredos\lj-aws.pem -r ubuntu@<IP>:lj/deploy/backups C:\lj-backups
```

Faça com a frequência de dados que você aceita perder (ex.: toda semana).

---

## Nunca faça

- **`docker compose down -v`**: o `-v` apaga o volume com o banco e todas as mídias.
- Encerrar (_Terminate_) a instância no console da AWS: apaga a máquina e o disco. Para desligar, use **Interromper** (_Stop_), mas lembre que com ela parada o app não funciona.
- Enviar `lj-aws.pem`, `fcm-service-account.json` ou o token do GitHub para alguém.

## Manutenção opcional

Uma vez por mês, **no servidor**, atualize o sistema e reinicie:

```bash
sudo apt update && sudo apt upgrade -y && sudo reboot
```

Os containers voltam sozinhos depois do reinício (`restart: unless-stopped`). Espere 1 ou 2 minutos e confira o `/health`.

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| `Permission denied (publickey)` no `ssh` | Confira o caminho do `.pem` e se o usuário é `ubuntu`. |
| `UNPROTECTED PRIVATE KEY FILE` | Refaça a Parte 4.1. |
| `Connection timed out` no `ssh` | Atualize a regra SSH para **Meu IP** (fim da Parte 4.2). |
| `permission denied ... docker.sock` | Saia (`exit`) e entre de novo depois da Parte 5.2. |
| `defina LJ_DOMAIN em deploy/.env` | Refaça a Parte 5.4. |
| `Authentication failed` no `git clone`/`git pull` | Use o **token** como senha, não a senha do GitHub; confira se ele não expirou. |
| `/health` sem cadeado ou não abre | `docker compose logs caddy`; confira DNS (`nslookup`) e portas 80/443. |
| "Push desligado" no log | Refaça a Parte 5.5 e rode `docker compose up -d`. |
| Build trava ou é encerrado | Confira o swap com `free -h` (linha **Swap** deve mostrar 2,0Gi). |
| App diz que o servidor já tem um casal | Alguém pareou antes. Peça ajuda antes de mexer no banco: não apague nada. |
