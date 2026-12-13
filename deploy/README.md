# Deploy do LJ (manual, feito por você)

O Claude não acessa a máquina da AWS. Estes passos são seus. O servidor sobe com Docker Compose; o Caddy cuida do HTTPS.

## 1. Máquina e rede

1. Crie uma instância Linux na AWS (Ubuntu LTS, cerca de 1 GB de RAM). Confira em aws.amazon.com/free até quando ela fica sem custo.
2. No grupo de segurança, libere as portas **80** e **443** (entrada, de qualquer lugar). A porta 22 só para o seu IP.
3. No DNS do seu domínio, crie um registro **A** apontando para o IP público da instância. Espere propagar antes do passo 5, senão o certificado falha.
4. Crie um swap de 2 GB, porque o build em 1 GB de RAM pode faltar memória:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

## 2. Docker

Instale o Docker e o plugin do Compose pelo guia oficial (docs.docker.com/engine/install). Confira:

```bash
docker compose version
```

## 3. Código e configuração

```bash
git clone https://github.com/JHerodek/JL.git lj
cd lj
git checkout <branch-do-deploy>   # use a branch ou tag que você quer rodar
cp .env.example deploy/.env
```

Edite `deploy/.env` e preencha `LJ_DOMAIN` com o seu domínio (ex.: `lj.seudominio.com.br`). Esse arquivo não vai para o git.

## 3b. Push (Firebase)

Sem a conta de serviço do Firebase, o servidor sobe mas **não envia push**: com o app fechado, o parceiro não recebe mensagem, SOS nem a atualização do widget. O log mostra "Push desligado".

1. No console do Firebase, abra o projeto do LJ, depois Configurações do projeto → Contas de serviço → Gerar nova chave privada. Baixe o JSON.
2. Coloque o arquivo em `deploy/fcm-service-account.json`. Ele é ignorado pelo git; não o envie para nenhum lugar público.
3. Deixe o arquivo legível pelo usuário `node` do container (que tem UID 1000 na imagem `node`):

```bash
sudo chown 1000:1000 fcm-service-account.json && sudo chmod 400 fcm-service-account.json
```

Se o arquivo não existir na hora de subir, o Docker cria uma **pasta** com esse nome no lugar. Nesse caso, apague a pasta, coloque o JSON e suba de novo.

## 4. Subir

```bash
cd deploy
docker compose up -d --build
docker compose ps
```

O servidor roda as migrações sozinho ao iniciar. Para ver o log:

```bash
docker compose logs -f server
```

### Push (FCM)

Sem a conta de serviço do Firebase, o servidor sobe mas desliga o push: o parceiro não recebe aviso de mensagem, de SOS nem de atualização do widget com o app fechado.

1. No console do Firebase, em Configurações do projeto > Contas de serviço, gere uma nova chave privada (arquivo JSON).
2. Copie o JSON para `deploy/fcm-service-account.json` na máquina da AWS (ex.: com `scp`, feito por você).
3. Deixe o arquivo legível pelo usuário `node` do container (uid 1000 na imagem `node`): `chmod 644 deploy/fcm-service-account.json`.
4. Suba de novo com `docker compose up -d` (o `--build` não é preciso).

O arquivo está no `.gitignore` e nunca vai para o git. Para conferir: `docker compose logs server` não deve mostrar "Push desligado".

## 5. Conferir

Com o DNS já apontando, abra no navegador:

```
https://<seu-domínio>/health
```

Deve responder `{"status":"ok"}` com cadeado válido. Se o certificado não sair, veja `docker compose logs caddy`; quase sempre é DNS ou porta 80/443 fechada.

## Atualizar

```bash
cd lj && git pull
cd deploy && docker compose up -d --build
```

## Backup

```bash
cd lj/deploy
./backup.sh
```

Cada execução cria `deploy/backups/<data>/` com o `lj.db` (e `media.tar.gz`, quando houver mídia). Os últimos 14 ficam guardados (`KEEP_BACKUPS` muda isso).

**Importante:** o backup só protege de falha se sair da máquina. Copie a pasta `deploy/backups/` para o seu computador (ex.: `scp -r ubuntu@<ip>:lj/deploy/backups ./backups-lj`) com a frequência que você aceita perder dados.

## Notas

- A porta do Node (3000) não é publicada; só o Caddy fala com o mundo.
- Logs têm rotação (10 MB × 3), para não encher o disco.
- Os dados ficam no volume `lj-data` (SQLite e mídia). Não rode `docker compose down -v`: isso apaga o volume.
