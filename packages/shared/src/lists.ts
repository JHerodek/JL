import { z } from 'zod';

/** Listas do casal (F6-T02): compras e tarefas, em tempo real. */

export const LIST_NAMES = ['shopping', 'tasks'] as const;
export type ListName = (typeof LIST_NAMES)[number];

/** Item como o servidor guarda e repassa. `removed` marca item apagado (sincroniza a remoção). */
export const listItemSchema = z
  .object({
    id: z.string().min(1),
    list: z.enum(LIST_NAMES),
    text: z.string(),
    done: z.boolean(),
    removed: z.boolean(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    updatedBy: z.string().min(1),
  })
  .strict();

/**
 * Mudança enviada pelo app. Para criar, `text` e `list` são obrigatórios (checado no servidor).
 * Campos omitidos mantêm o valor atual.
 */
export const listChangeSchema = z
  .object({
    id: z.string().min(1).max(64),
    list: z.enum(LIST_NAMES),
    text: z.string().trim().min(1).max(200).optional(),
    done: z.boolean().optional(),
    removed: z.boolean().optional(),
  })
  .strict();

/** Estado enviado a quem conecta: os itens que não foram apagados. */
export const listStateSchema = z.object({ items: z.array(listItemSchema) }).strict();

export type ListItem = z.infer<typeof listItemSchema>;
export type ListChange = z.infer<typeof listChangeSchema>;
export type ListState = z.infer<typeof listStateSchema>;
