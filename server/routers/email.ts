import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { sendTicketEmail } from "../email/sender";

export const emailRouter = router({
  sendTicketEmail: protectedProcedure
    .input(
      z.object({
        ticketId: z.number(),
        to: z.union([z.string().email(), z.array(z.string().email())]),
        subject: z.string().min(1),
        body: z.string().min(1),
        html: z.string().optional(),
        accountId: z.number().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { ticketId, to, subject, body, html, accountId } = input;
      const result = await sendTicketEmail({
        ticketId,
        to,
        subject,
        text: body,
        html,
        accountId,
      });
      return result;
    }),
});


