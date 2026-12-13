---
name: build-apk
description: Gera o APK release do LJ assinado e orienta a instalação manual nos dois celulares Android. Use quando o usuário pedir para gerar, assinar ou instalar o APK.
disable-model-invocation: true
---

Gere o APK release do app (`apps/mobile`) e oriente a instalação. Sem EAS pago e sem loja.

Para quem nunca fez isso, o passo a passo completo no Windows está em `docs/GUIA-APK-WINDOWS.md`.

## Pré-checagem

1. Verifique se há Android SDK e JDK 17 (`echo $ANDROID_HOME`, `java -version`). **Na nuvem não há:** nesse caso, não tente o build; entregue ao usuário os comandos abaixo para rodar no computador dele e pare.
2. Confira se existem `apps/mobile/google-services.json` (push via Firebase) e a keystore de release. Se faltarem, explique como gerar e pare. Nunca crie, leia em voz alta nem versione a keystore ou as senhas dela.

## Build (no computador do usuário)

Antes do build, defina `GOOGLE_MAPS_ANDROID_API_KEY` (chave do Maps SDK for Android, restrita ao pacote `dev.lj.app`; nome no `.env.example`). Sem ela, o `app.config.ts` avisa e o mapa pode fechar o app.

```bash
cd apps/mobile
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease
```

- A assinatura vem do config plugin `apps/mobile/plugins/with-release-signing.ts`: o `build.gradle` gerado lê `LJ_ANDROID_KEYSTORE_PATH`, `LJ_ANDROID_KEYSTORE_PASSWORD`, `LJ_ANDROID_KEY_ALIAS` e `LJ_ANDROID_KEY_PASSWORD` do ambiente na hora do build, sem valores fixos em arquivo. Sem elas (ou com a keystore inexistente), qualquer tarefa release falha; o build de debug continua normal.
- Primeira vez, sem keystore: gere uma só vez, fora do repositório, e guarde a keystore e as senhas em backup (perder a keystore obriga a reinstalar o app nos dois celulares):

  ```bash
  keytool -genkeypair -v -storetype PKCS12 -keystore ~/lj-release.keystore -alias lj -keyalg RSA -keysize 2048 -validity 10000
  ```

  Depois exporte `LJ_ANDROID_KEYSTORE_PATH="$HOME/lj-release.keystore"`, `LJ_ANDROID_KEY_ALIAS=lj` e as duas senhas (em PKCS12 a senha da chave é a mesma da keystore).
- O APK sai em `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

## Instalação

- Por USB: `adb install -r app-release.apk` em cada celular.
- Sem USB: copiar o arquivo para o celular e abrir, permitindo "instalar apps desconhecidos" só para o app usado na instalação.
- Use sempre a **mesma keystore**; outra keystore obriga a desinstalar o app e perde os dados locais, inclusive as chaves da área +18.

Antes de qualquer passo irreversível (gerar nova keystore, desinstalar o app), pergunte pela caixa de perguntas (`.claude/rules/asking-questions.md`).
