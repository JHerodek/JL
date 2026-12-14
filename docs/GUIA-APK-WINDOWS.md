# Guia: gerar o APK do LJ no Windows e instalar nos celulares

Guia passo a passo para quem nunca fez isso. Leia tudo uma vez antes de começar.

**Importante:** o APK (o "instalador" do app) **não é gerado no celular**. Ele é gerado num computador com Windows e depois passado para os dois celulares por um cabo USB.

**Quanto tempo leva:** a primeira vez leva de 2 a 4 horas, contando downloads (vários GB). As próximas atualizações levam uns 15 minutos.

**O que você precisa:**

- Um computador com Windows 10 ou 11, internet e uns 30 GB livres no disco (valor aproximado).
- Um cabo USB que **transfira dados** (alguns cabos só carregam).
- Os dois celulares Android.
- O servidor do LJ já no ar, com o endereço dele (ex.: `https://lj.seudominio.com`).

Sempre que este guia disser **"abra o PowerShell"**: clique no menu Iniciar, digite `PowerShell` e clique em **Windows PowerShell**. Para rodar um comando, copie a linha, cole na janela (botão direito do mouse cola) e aperte **Enter**.

---

## Parte 1. Instalar os programas (só na primeira vez)

### 1.1 Node.js

1. Acesse https://nodejs.org e baixe a versão **22 LTS** para Windows (arquivo `.msi`).
2. Abra o arquivo e clique em **Next** em todas as telas, aceitando o padrão.

### 1.2 Git

1. Acesse https://git-scm.com/download/win e baixe o instalador.
2. Abra e clique em **Next** em todas as telas, aceitando o padrão.

### 1.3 Java (JDK 17)

1. Acesse https://adoptium.net, escolha **Temurin 17 (LTS)**, sistema **Windows**, arquivo `.msi`.
2. No instalador, na tela de recursos (_Custom Setup_), clique no item **Set JAVA_HOME variable** e escolha **"Will be installed on local hard drive"**. Sem isso o build não encontra o Java.
3. Conclua com **Next** e **Install**.

### 1.4 Android Studio (traz as ferramentas do Android)

1. Acesse https://developer.android.com/studio, baixe e instale com as opções padrão.
2. Abra o Android Studio. No assistente inicial, escolha **Standard**, aceite todas as licenças (**Accept** em cada item) e espere terminar o download.
3. Depois disso você pode fechar o Android Studio: só as ferramentas que ele baixou serão usadas.

### 1.5 Avisar o Windows onde estão as ferramentas do Android

1. Menu Iniciar → digite `variáveis de ambiente` → clique em **Editar as variáveis de ambiente para sua conta**.
2. Em **Variáveis de usuário**, clique em **Novo...**:
   - Nome: `ANDROID_HOME`
   - Valor: `%LOCALAPPDATA%\Android\Sdk`
3. Ainda em **Variáveis de usuário**, selecione **Path**, clique em **Editar...** → **Novo** e cole: `%LOCALAPPDATA%\Android\Sdk\platform-tools`
4. **OK** em todas as janelas.
5. **Feche e abra de novo** qualquer PowerShell aberto (as variáveis só valem em janelas novas).

### 1.6 Conferir se deu tudo certo

Abra o PowerShell e rode, uma linha por vez:

```powershell
node -v
git --version
java -version
adb version
```

Cada comando deve mostrar uma versão (o `node` deve começar com `v22`, o `java` com `17`). Se algum disser "não é reconhecido", refaça o passo correspondente e abra um PowerShell novo.

Se aparecer um erro dizendo que **a execução de scripts foi desabilitada** ao rodar `npm`, rode uma vez:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

e responda `S` (ou `Y`).

---

## Parte 2. Baixar o código do LJ (só na primeira vez)

Use uma pasta com caminho curto (`C:\lj`): caminhos longos dão erro no build do Android no Windows.

```powershell
git clone https://github.com/JHerodek/JL.git C:\lj
```

Como o repositório é privado, o Git abre o navegador pedindo login no GitHub. Entre com a conta que tem acesso ao repositório.

---

## Parte 3. Preparar chaves e arquivos (só na primeira vez)

Tudo desta parte fica numa pasta **fora** do código: `C:\lj-segredos`. Nunca coloque esses arquivos dentro de `C:\lj`.

```powershell
mkdir C:\lj-segredos
```

### 3.1 Criar a chave de assinatura (keystore)

A keystore é a "assinatura" do app. **Ela precisa ser sempre a mesma.** Se perder a keystore ou a senha, o próximo APK não instala por cima do antigo: vai ser preciso desinstalar o app nos dois celulares, e isso apaga os dados locais, inclusive as chaves da área privada.

```powershell
keytool -genkeypair -v -storetype PKCS12 -keystore C:\lj-segredos\lj-release.keystore -alias lj -keyalg RSA -keysize 2048 -validity 10000
```

- Ele pede uma **senha** (digite e confirme; nada aparece na tela enquanto digita, é normal). Anote num gerenciador de senhas.
- Depois pergunta nome, empresa, cidade etc. Pode preencher qualquer coisa ou só apertar Enter, e no fim responder `sim` (ou `yes`).

**Faça backup agora** do arquivo `C:\lj-segredos\lj-release.keystore` e da senha (pendrive, nuvem pessoal). Sem eles não há como atualizar o app sem perder dados.

### 3.2 Arquivo do Firebase (notificações)

1. Acesse https://console.firebase.google.com e abra o projeto do LJ (ou crie um).
2. Adicione um app **Android** com o nome do pacote `dev.lj.app` (se ainda não existir).
3. Baixe o arquivo **`google-services.json`** e salve em `C:\lj-segredos\`.

### 3.3 Chave do Google Maps (mapa de localização)

1. Pegue a "impressão digital" (SHA-1) da sua keystore:

   ```powershell
   keytool -list -v -keystore C:\lj-segredos\lj-release.keystore -alias lj
   ```

   Digite a senha e copie a linha que começa com **SHA1:**.

2. Acesse https://console.cloud.google.com, no mesmo projeto do Firebase.
3. Ative a API **Maps SDK for Android** (menu **APIs e serviços** → **Biblioteca**).
4. Em **APIs e serviços** → **Credenciais** → **Criar credenciais** → **Chave de API**.
5. Restrinja a chave a **Apps Android**, adicionando o pacote `dev.lj.app` e o SHA-1 copiado no passo 1.
6. Copie a chave (começa com `AIza...`).

### 3.4 Arquivo com as variáveis do build

Crie o arquivo `C:\lj-segredos\variaveis.ps1` no Bloco de Notas (Arquivo → Salvar como → Tipo: **Todos os arquivos**) com este conteúdo, trocando o que está entre `< >`:

```powershell
$env:EXPO_PUBLIC_API_URL = "<endereço do servidor, ex.: https://lj.seudominio.com, sem barra no fim>"
$env:GOOGLE_MAPS_ANDROID_API_KEY = "<chave AIza... do passo 3.3>"
$env:LJ_ANDROID_KEYSTORE_PATH = "C:\lj-segredos\lj-release.keystore"
$env:LJ_ANDROID_KEY_ALIAS = "lj"
$env:LJ_ANDROID_KEYSTORE_PASSWORD = "<senha da keystore>"
$env:LJ_ANDROID_KEY_PASSWORD = "<a mesma senha da keystore>"
```

Esse arquivo tem senha: mantenha-o só em `C:\lj-segredos`, nunca dentro de `C:\lj` e nunca envie para ninguém.

---

## Parte 4. Gerar o APK (toda vez que houver atualização)

Abra o PowerShell e rode, um bloco por vez:

```powershell
cd C:\lj
git pull
npm install
copy C:\lj-segredos\google-services.json C:\lj\apps\mobile\
. C:\lj-segredos\variaveis.ps1
```

(O ponto e o espaço no começo da última linha são necessários.)

```powershell
cd C:\lj\apps\mobile
npx expo prebuild --platform android --clean
cd android
.\gradlew.bat assembleRelease
```

- A **primeira** vez demora bastante (30 a 60 minutos, valor aproximado), porque baixa muita coisa. As próximas são bem mais rápidas.
- No fim deve aparecer **BUILD SUCCESSFUL**.
- O APK fica em: `C:\lj\apps\mobile\android\app\build\outputs\apk\release\app-release.apk`

Se aparecer **"Release signing needs these environment variables"**, você esqueceu de rodar `. C:\lj-segredos\variaveis.ps1` nessa janela do PowerShell (ou faltou alguma linha no arquivo). Se aparecer **"Release keystore not found"**, o caminho da keystore no arquivo está errado.

### Conferir a assinatura (recomendado na primeira vez)

```powershell
& (Get-ChildItem "$env:ANDROID_HOME\build-tools\*\apksigner.bat" | Select-Object -Last 1).FullName verify --print-certs C:\lj\apps\mobile\android\app\build\outputs\apk\release\app-release.apk
```

O resultado deve mostrar os dados que você digitou ao criar a keystore. Se aparecer **"Android Debug"**, o APK saiu com a chave errada: não instale e revise a Parte 3.

---

## Parte 5. Instalar no celular (repita em cada um dos dois)

O jeito recomendado é **pelo cabo USB, com o comando `adb`**. Desde 30/09/2026, o Android no Brasil passou a exigir desenvolvedor verificado pelo Google para instalar apps fora da loja pelo jeito comum (abrindo o arquivo no celular). A instalação pelo `adb` continua permitida para apps não verificados, segundo o [blog oficial do Android](https://developer.android.com/blog/posts/android-developer-verification-rolling-out-to-all-developers-on-play-console-and-android-developer-console).

### 5.1 Ativar o modo desenvolvedor (só na primeira vez)

1. No celular: **Configurações** → **Sobre o telefone**. Em alguns aparelhos (Samsung) entre também em **Informações do software**.
2. Toque **7 vezes** em **Número da versão** (ou **Número de compilação**). Se pedir, digite o PIN. Aparece "Você agora é um desenvolvedor".
3. Volte para **Configurações** → **Opções do desenvolvedor** (em alguns aparelhos fica em **Sistema**) e ative **Depuração USB**.

### 5.2 Conectar e instalar

1. Ligue o celular no computador pelo cabo.
2. No celular aparece **"Permitir depuração USB?"**: marque **Sempre permitir deste computador** e toque em **Permitir**.
3. No PowerShell, confira se o celular aparece:

   ```powershell
   adb devices
   ```

   Deve aparecer uma linha terminando em **device**. Se aparecer **unauthorized**, olhe a tela do celular e aceite o aviso. Se não aparecer nada, troque o cabo ou a porta USB (em alguns aparelhos, como Samsung, pode ser preciso instalar o driver USB do fabricante).

4. Instale:

   ```powershell
   adb install -r C:\lj\apps\mobile\android\app\build\outputs\apk\release\app-release.apk
   ```

   Deve aparecer **Success**. O LJ já aparece na lista de apps do celular.

5. Desconecte o cabo. Se quiser, desative **Depuração USB** nas Opções do desenvolvedor (reative só quando for atualizar).

6. Repita no outro celular.

### 5.3 Alternativa sem o comando adb

Também dá para copiar o APK para o celular (pelo cabo, como se fosse uma foto, ou pelo Google Drive) e tocar no arquivo para instalar. O Android pede para **permitir instalar apps desconhecidos** para o app usado (ex.: Arquivos ou Drive). Num aparelho com as regras novas de 2026, ele também pode exigir o "fluxo avançado": em **Opções do desenvolvedor**, ativar **Permitir apps de desenvolvedores não verificados** (nome pode variar), passar pelos avisos e **esperar 24 horas** antes de poder instalar. Por isso o caminho do item 5.2 é o recomendado.

---

## Atualizar o app depois

1. Refaça a **Parte 4** (gerar o APK).
2. Refaça o item **5.2** em cada celular, com o mesmo comando `adb install -r`. O `-r` atualiza mantendo os dados.

**Nunca desinstale o LJ para atualizar.** Desinstalar apaga os dados do aparelho, inclusive as chaves da área privada.

---

## Problemas comuns

| Mensagem | O que fazer |
|---|---|
| `'node'` (ou `git`, `java`, `adb`) não é reconhecido | Reinstale o programa da Parte 1 e abra um PowerShell novo. |
| A execução de scripts foi desabilitada | Rode `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `SDK location not found` | Revise a Parte 1.5 (`ANDROID_HOME`) e abra um PowerShell novo. |
| Erro de caminho muito longo (`Filename longer than 260 characters`) | Confirme que o código está em `C:\lj`, não dentro de Documentos ou Área de Trabalho. |
| `Release signing needs these environment variables` | Rode `. C:\lj-segredos\variaveis.ps1` na mesma janela antes do build. |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` no `adb install` | O APK foi assinado com outra keystore. **Não desinstale**: use a keystore original do backup. Só desinstale se aceitar perder os dados do aparelho. |
| Mapa abre e fecha o app | Confira a chave do Maps (Parte 3.3) e se o SHA-1 cadastrado é o da sua keystore. |
| App abre mas não conecta | Confira `EXPO_PUBLIC_API_URL` no `variaveis.ps1` (com `https://`, sem barra no fim) e se o servidor está no ar. Gere o APK de novo depois de corrigir. |
