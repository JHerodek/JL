# Privacidade: área +18, mídia e localização

## Área +18 (escondida nas mensagens)

- Acesso: gesto secreto dentro da tela de mensagens + biometria do aparelho (`expo-local-authentication`). Nenhum ícone, texto ou item de menu indica que a área existe.
- **Criptografia ponta a ponta:** texto e mídia são cifrados no aparelho antes do envio. O servidor guarda e repassa só texto cifrado e metadados mínimos (id, remetente, horário, tamanho). Chaves nunca saem dos aparelhos e nunca vão para o servidor, logs ou git.
- Mídia +18 **nunca** vai para a galeria nem para pastas públicas: fica só no armazenamento privado do app, decifrada em memória ou em cache temporário apagado ao sair da área.
- Notificação de conteúdo +18 é genérica ("Nova mensagem"), sem preview e sem indicar a área.
- Tela da área com `FLAG_SECURE` (sem print nem preview na lista de apps recentes).
- Ao sair do app ou bloquear a tela, a área se fecha e exige biometria de novo.

## Geral

- Nenhuma URL pública de mídia: todo download é autenticado.
- Logs do servidor sem conteúdo de mensagens, mídia ou coordenadas: só metadados técnicos.
- Localização compartilhada: o usuário pode pausar o compartilhamento a qualquer momento; o servidor guarda só a última posição de cada um, sem histórico (salvo decisão registrada no plano).
- Dados de teste são sempre fictícios.
