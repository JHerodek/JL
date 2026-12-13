import { z } from 'zod';

/** Agenda do casal (F6-T04): compromissos com lembrete. Horário em UTC (ISO 8601). */

/** Minutos antes do compromisso em que o lembrete toca (até uma semana). */
export const MAX_REMIND_BEFORE_MIN = 10_080;

export const appointmentRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    startsAt: z.iso.datetime(),
    remindBeforeMin: z.number().int().min(0).max(MAX_REMIND_BEFORE_MIN),
  })
  .strict();

export const appointmentSchema = z
  .object({
    id: z.string().min(1),
    title: z.string(),
    startsAt: z.iso.datetime(),
    remindBeforeMin: z.number().int().min(0).max(MAX_REMIND_BEFORE_MIN),
    createdBy: z.string().min(1),
  })
  .strict();

export const agendaResponseSchema = z.object({ appointments: z.array(appointmentSchema) }).strict();

export type AppointmentRequest = z.infer<typeof appointmentRequestSchema>;
export type Appointment = z.infer<typeof appointmentSchema>;
export type AgendaResponse = z.infer<typeof agendaResponseSchema>;
