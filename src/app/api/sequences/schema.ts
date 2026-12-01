import { z } from "zod";

export const sequenceInput = z.object({
  name: z.string().trim().min(1).max(100),
  trigger: z.enum(["lead_created", "no_answer", "visit_completed", "lost", "manual"]),
  active: z.boolean().default(true),
  steps: z.array(z.object({
    delayMinutes: z.coerce.number().int().min(0).max(60 * 24 * 365),
    channel: z.enum(["WHATSAPP", "SMS", "EMAIL", "VOICE"]),
    subject: z.string().max(200).optional(),
    template: z.string().max(2000),
    aiPersonalize: z.boolean().default(false),
  })).max(20),
});
