# Design do LJ

Tema inspirado nas telas de referência enviadas pelo usuário (vinho + tons claros), com **creme no lugar de todo branco**. A área +18 usa o **mesmo tema com as cores invertidas**. Toda tela tem o **botão SOS** fixo no topo.

> Referência visual: as telas mostravam início, chat, agenda, lista de compras e mapa. Recursos que apareciam nelas e não estão no escopo (chamadas, memórias, lista de desejos, álbum, bateria, "avisar que cheguei") estão em "Sugestões fora do escopo" no plano. Não implemente o que não estiver no backlog.

## 1. Cores (tokens)

Implementar como tokens em `apps/mobile/src/theme/` (nenhuma cor solta em componente). Valores aproximados das referências, ajustáveis por contraste.

| Token | Tema claro (padrão) | Tema invertido (área +18) | Uso |
|---|---|---|---|
| `background` | `#F7F0E6` creme | `#3B0F1D` vinho escuro | Fundo das telas |
| `surface` | `#FCF7F0` creme claro | `#4E1627` | Cards, barra de abas, campos |
| `surfaceAlt` | `#F2E4DA` blush | `#5E1D31` | Bolha recebida, chips, destaques suaves |
| `border` | `#E8D9CC` | `#6E2A3F` | Bordas de cards e campos |
| `primary` | `#7A1F35` vinho | `#F7F0E6` creme | Títulos, botões, bolha enviada, abas ativas |
| `onPrimary` | `#FCF7F0` | `#3B0F1D` | Texto/ícone sobre `primary` |
| `text` | `#2E1B20` | `#F7F0E6` | Texto principal |
| `textMuted` | `#6B585D` | `#D9C2C8` | Texto secundário, horários |
| `accent` | `#C98B95` rosé | `#C98B95` | Corações, detalhes decorativos |
| `sos` | `#C62828` vermelho | `#FF5A5A` | **Só** o botão e o alerta SOS |
| `success` | `#2E7D32` | `#81C784` | Status online, confirmações |

Regras:
- Nenhum branco puro (`#FFFFFF`) em tela; o mais claro é `surface`.
- Contraste mínimo 4.5:1 para texto (`text`/`background` e `onPrimary`/`primary` nos dois temas).
- O vermelho `sos` é exclusivo do SOS, para nunca ser confundido com o vinho `primary`.

## 2. Tipografia

- Títulos de tela: serifada em negrito, cor `primary` (ex.: "Nossa Agenda"). Fonte: **Lora** (`@expo-google-fonts/lora`, licença OFL).
- Texto e interface: sem serifa, **Inter** (`@expo-google-fonts/inter`).
- Escala: título 26, seção 17 semibold, corpo 15, legenda 12.

## 3. Componentes

| Componente | Aparência |
|---|---|
| Cabeçalho | Título serifado à esquerda, avatares do casal + subtítulo abaixo; à direita o **botão SOS** |
| Card | `surface`, borda `border` 1 px, raio 16, sombra leve |
| Card de destaque (dias juntos) | Fundo `primary` com gradiente sutil, número grande em `onPrimary` |
| Chip (humor, filtros) | Pílula, `surfaceAlt`; selecionado em `primary`/`onPrimary` |
| Bolha de mensagem | Recebida: `surfaceAlt` + `text`; enviada: `primary` + `onPrimary`; raio 18 |
| Botão principal | Pílula `primary`, texto `onPrimary` |
| Botão flutuante (+) | Círculo `primary` 56 px, canto inferior direito (listas, agenda) |
| Barra de abas | `surface`, 5 ícones de traço; ativo em `primary` com ponto abaixo |
| Campo de texto | Pílula `surface` com borda; ícones de mídia e microfone dentro |

Abas: **Início** (contador, humor, atalhos para listas e datas) · **Mensagens** · **Desenho** · **Agenda** · **Mapa**.

## 4. Área +18 (tema invertido)

- Ao abrir a área escondida, o app troca o tema para os valores da coluna "Tema invertido": fundo vinho escuro, texto e bolhas enviadas em creme.
- A troca é imediata e restrita às telas da área; ao sair, volta o tema claro.
- Continua valendo tudo de `.claude/rules/privacy.md` (FLAG_SECURE, sem preview, sem galeria).
- Nada do tema invertido aparece fora da área (nem miniatura, nem transição lenta que denuncie).

## 5. Botão SOS

- **Onde:** fixo no cabeçalho, à direita, em **todas** as telas, inclusive na área +18.
- **Aparência:** círculo 40 px com borda e ícone/texto "SOS" na cor `sos`.
- **Disparo:** **segurar 2 s**. Um anel de progresso em `sos` preenche durante o toque; soltar antes cancela. Vibração ao começar e ao disparar.
- **Depois do disparo:** faixa vermelha no topo "SOS enviado • compartilhando sua localização" com o botão **"Estou bem"**, que encerra o alerta.
- **No celular do parceiro:** alerta em tela cheia com som de alarme (mesmo no silencioso), vibração contínua, mapa com a posição de quem disparou atualizada ao vivo, horário do disparo e o botão "Ver no mapa".
- Comportamento técnico e decisões em aberto estão nas tarefas F5-T04 a F5-T06 do plano.
