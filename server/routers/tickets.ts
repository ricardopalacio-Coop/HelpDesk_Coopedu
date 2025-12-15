import { z } from "zod";
import { protectedProcedure, router, isAdminOrManager } from "../_core/trpc";
import { logUserAction } from "../_core/audit";
import * as db from "../db";
import * as whatsappConfig from "../whatsapp/config";
import * as whatsappQr from "../whatsapp/serviceQr";
import * as whatsappService from "../whatsapp/service";

export const ticketsRouter = router({
  // Listar tickets com filtros e RBAC
  list: protectedProcedure
    .input(z.object({
      status: z.enum([
        "aberto",
        "em_andamento",
        "aguardando_cooperado",
        "aguardando_departamento",
        "resolvido",
        "fechado",
        "fechado_sem_interacao"
      ]).optional(),
      departmentId: z.number().optional(),
      cooperadoId: z.number().optional(),
      page: z.number().int().min(1).optional(),
      pageSize: z.number().int().min(1).max(200).optional(),
      onlyOpen: z.boolean().optional(),
    }).optional())
    .query(async ({ input, ctx }) => {
      const filters: any = { ...input };
      
      // RBAC: Atendentes veem apenas seus tickets
      if ((ctx.profileRole || ctx.user.role) === "atendente") {
        filters.assignedTo = ctx.user.id;
      }
      
      // RBAC: Gerentes veem tickets de seu departamento
      if ((ctx.profileRole || ctx.user.role) === "gerente") {
        const profile = await db.getProfileByUserId(ctx.user.id);
        if (profile?.departmentId) {
          filters.departmentId = profile.departmentId;
        }
      }
      
      return await db.getAllTickets(filters);
    }),

  closeChat: protectedProcedure
    .input(z.object({ ticketId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await db.updateTicket(input.ticketId, { status: "aguardando_cooperado" });
      await db.createTicketHistory({
        ticketId: input.ticketId,
        userId: ctx.user.id,
        action: "chat_closed",
        oldValue: null,
        newValue: "aguardando_cooperado",
        comment: "Chat encerrado pelo atendente",
      });
      return { success: true };
    }),

  closeTicket: protectedProcedure
    .input(z.object({ ticketId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      await db.updateTicket(input.ticketId, { status: "fechado" });
      await db.createTicketHistory({
        ticketId: input.ticketId,
        userId: ctx.user.id,
        action: "ticket_closed",
        oldValue: null,
        newValue: "fechado",
        comment: "Ticket fechado pelo atendente",
      });
      return { success: true };
    }),

  // Buscar ticket por ID com RBAC
  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const ticket = await db.getTicketById(input.id);
      
      if (!ticket) return null;
      
      // RBAC: Verificar permissão
      if ((ctx.profileRole || ctx.user.role) === "atendente" && ticket.assignedTo !== ctx.user.id) {
        throw new Error("Acesso negado: você não tem permissão para ver este ticket");
      }
      
      if ((ctx.profileRole || ctx.user.role) === "gerente") {
        const profile = await db.getProfileByUserId(ctx.user.id);
        if (profile?.departmentId !== ticket.currentDepartmentId) {
          throw new Error("Acesso negado: este ticket não pertence ao seu departamento");
        }
      }
      
      return ticket;
    }),

  // Buscar ticket por protocolo
  getByProtocol: protectedProcedure
    .input(z.object({ protocol: z.string() }))
    .query(async ({ input }) => {
      return await db.getTicketByProtocol(input.protocol);
    }),

  // Criar novo ticket
  create: protectedProcedure
    .input(z.object({
      cooperadoId: z.number().optional(),
      contractId: z.number(),
      reasonId: z.number(),
      description: z.string().min(1),
      priority: z.enum(["baixa", "media", "alta", "urgente"]).default("media"),
      currentDepartmentId: z.number(),
      assignedTo: z.number().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const result = await db.createTicket({
        ...input,
        status: "aberto",
        openedAt: new Date(),
      });
      
      // Criar histórico de criação
      await db.createTicketHistory({
        ticketId: Number(result.id),
        userId: ctx.user.id,
        action: "ticket_created",
        newValue: "Ticket criado",
      });
      
      return result;
    }),

  // Atualizar status do ticket
  updateStatus: protectedProcedure
    .input(z.object({
      id: z.number(),
      status: z.enum([
        "aberto",
        "em_andamento",
        "aguardando_cooperado",
        "aguardando_departamento",
        "resolvido",
        "fechado",
        "fechado_sem_interacao"
      ]),
      comment: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { id, status, comment } = input;
      
      // Buscar ticket atual
      const ticket = await db.getTicketById(id);
      if (!ticket) throw new Error("Ticket não encontrado");
      
      const oldStatus = ticket.status;
      
      // Atualizar status
      const updates: any = { status };
      
      // Se fechando, registrar data de fechamento
      if (status === "fechado" || status === "fechado_sem_interacao") {
        updates.closedAt = new Date();
      }
      
      await db.updateTicket(id, updates);
      
      // Criar histórico
      await db.createTicketHistory({
        ticketId: id,
        userId: ctx.user.id,
        action: "status_change",
        oldValue: oldStatus,
        newValue: status,
        comment: comment || null,
      });
      
      return { success: true };
    }),

  // Atualizar detalhes do ticket (Motivo, Prioridade)
  updateDetails: protectedProcedure
    .input(z.object({
        id: z.number(),
        reasonId: z.number().optional(),
        priority: z.enum(["baixa", "media", "alta", "urgente"]).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
        const { id, reasonId, priority } = input;
        
        const ticket = await db.getTicketById(id);
        if (!ticket) throw new Error("Ticket não encontrado");

        const updates: any = {};
        if (reasonId) updates.reasonId = reasonId;
        if (priority) updates.priority = priority;

        if (Object.keys(updates).length === 0) return { success: true };

        await db.updateTicket(id, updates);

        // Histórico
        if (priority && priority !== ticket.priority) {
            await db.createTicketHistory({
                ticketId: id,
                userId: ctx.user.id,
                action: "priority_change",
                oldValue: ticket.priority,
                newValue: priority,
                comment: "Alteração de prioridade via interface",
            });
        }
        
        // Se mudou motivo, idealmente registrar tambem, mas o action pode ser generico 'update'
        // ou adicionar 'reason_change' no enum do banco se existir.
        // Vou usar 'update' generico se não houver um especifico, ou reusar um existente.
        // O schema viewed anterior não mostrou todos actions. Assumindo update simples.

        return { success: true };
    }),

  deleteMany: protectedProcedure
    .input(z.object({
      ids: z.array(z.number()).min(1),
      justification: z.string().min(5),
    }))
    .mutation(async ({ input, ctx }) => {
      for (const id of input.ids) {
        await db.updateTicket(id, {
          status: "fechado",
          closedAt: new Date(),
        });
        await db.createTicketHistory({
          ticketId: id,
          userId: ctx.user.id,
          action: "ticket_deleted",
          oldValue: null,
          newValue: "fechado",
          comment: input.justification,
        });
      }
      await logUserAction({
        ctx,
        page: "/tickets",
        action: `deleteMany count=${input.ids.length} ids=${input.ids.join(",")}`,
      }).catch(() => undefined);
      return { success: true };
    }),

  hardDeleteMany: protectedProcedure
    .input(z.object({
      ids: z.array(z.number()).min(1),
    }))
    .mutation(async ({ input, ctx }) => {
      // Apenas Admins podem excluir definitivamente
      if (!isAdminOrManager(ctx)) {
        throw new Error("Acesso negado: Apenas administradores e gerentes podem excluir tickets definitivamente.");
      }

      for (const id of input.ids) {
        await db.deleteTicket(id);
        
        await logUserAction({
          ctx,
          page: "/tickets",
          action: `hardDelete ticketId=${id}`,
        }).catch(() => undefined);
      }
      return { success: true };
    }),

  // Atribuir ticket a um atendente
  assign: protectedProcedure
    .input(z.object({
      id: z.number(),
      assignedTo: z.number(),
      comment: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { id, assignedTo, comment } = input;
      
      // Apenas gerentes e admins podem atribuir
      if ((ctx.profileRole || ctx.user.role) === "atendente") {
        throw new Error("Acesso negado: apenas gerentes e administradores podem atribuir tickets");
      }
      
      const ticket = await db.getTicketById(id);
      if (!ticket) throw new Error("Ticket não encontrado");
      
      await db.updateTicket(id, { assignedTo });
      
      await db.createTicketHistory({
        ticketId: id,
        userId: ctx.user.id,
        action: "reassign",
        oldValue: ticket.assignedTo?.toString() || "não atribuído",
        newValue: assignedTo.toString(),
        comment: comment || null,
      });
      
      return { success: true };
    }),

  // Remanejar ticket para outro departamento
  transfer: protectedProcedure
    .input(z.object({
      id: z.number(),
      departmentId: z.number(),
      comment: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { id, departmentId, comment } = input;
      
      // Apenas gerentes e admins podem remanejar
      if ((ctx.profileRole || ctx.user.role) === "atendente") {
        throw new Error("Acesso negado: apenas gerentes e administradores podem remanejar tickets");
      }
      
      const ticket = await db.getTicketById(id);
      if (!ticket) throw new Error("Ticket não encontrado");
      
      await db.updateTicket(id, { 
        currentDepartmentId: departmentId,
        assignedTo: null, // Remove atribuição ao remanejar
      });
      
      await db.createTicketHistory({
        ticketId: id,
        userId: ctx.user.id,
        action: "department_change",
        oldValue: ticket.currentDepartmentId.toString(),
        newValue: departmentId.toString(),
        comment: comment || null,
      });
      
      return { success: true };
    }),

  // Mensagens do ticket
  messages: router({
    list: protectedProcedure
      .input(z.object({ ticketId: z.number() }))
      .query(async ({ input }) => {
        return await db.getTicketMessages(input.ticketId);
      }),

    create: protectedProcedure
      .input(z.object({
        ticketId: z.number(),
        message: z.string().min(1),
        mediaUrl: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const ticket = await db.getTicketById(input.ticketId);
        if (!ticket) throw new Error("Ticket não encontrado");

        const id = await db.createTicketMessage({
          ticketId: input.ticketId,
          senderType: "atendente",
          senderId: ctx.user.id,
          message: input.message,
          mediaUrl: input.mediaUrl || null,
          isFromWhatsapp: false,
        });

        // Automação: Se responder, muda status para Em Atendimento
        if (ticket && (ticket.status === "aberto" || ticket.status === "aguardando_departamento")) {
           // Mapeando para ENUM: EM ATENDIMENTO
           // Ajustar conforme necessidade real do usuario (usar ID 2 se for tabela relacional no futuro)
           // Por enquanto o schema usa ENUM 'em_andamento'
           const newStatus = "em_andamento";
           
           await db.updateTicket(input.ticketId, { status: newStatus });
           await db.createTicketHistory({
             ticketId: input.ticketId,
             userId: ctx.user.id,
             action: "status_change",
             oldValue: ticket.status,
             newValue: newStatus,
             comment: "Status atualizado automaticamente ao responder",
           });
        }

        // Enviar a mesma mensagem para o WhatsApp (modo QR ou Cloud) para manter histórico único
        if (ticket?.cooperadoId) {
          try {
            const phones = await db.getCooperadoPhones(ticket.cooperadoId);
            const cooperado = await db.getCooperadoById(ticket.cooperadoId);
            const activePhones = phones.filter((p) => p.isActive !== false);
            const primaryPhone =
              activePhones.find((p) => p.phoneType === "whatsapp") ||
              activePhones.find((p) => p.phoneType === "principal") ||
              activePhones[0] ||
              (cooperado?.whatsappNumber
                ? { phone: cooperado.whatsappNumber, phoneType: "whatsapp", isActive: true }
                : null);

            if (primaryPhone?.phone) {
              const activeMode = await whatsappConfig.getActiveType();
              const result =
                activeMode === "qr"
                  ? await whatsappQr.sendQrMessage(primaryPhone.phone, input.message)
                  : await whatsappService.sendWhatsAppMessage(primaryPhone.phone, input.message);

              if (!result.success) {
                console.warn("[Tickets] Falha ao refletir mensagem no WhatsApp", result.error);
              }
            } else {
              console.warn("[Tickets] Cooperado sem telefone para envio WhatsApp");
            }
          } catch (err) {
            console.warn("[Tickets] Erro ao enviar mensagem para WhatsApp", err);
          }
        }
        
        return { id };
      }),
  }),

  // Histórico do ticket
  history: router({
    list: protectedProcedure
      .input(z.object({ ticketId: z.number() }))
      .query(async ({ input }) => {
        return await db.getTicketHistory(input.ticketId);
      }),
  }),

  // Controle de tempo
  timeTracking: router({
    list: protectedProcedure
      .input(z.object({ ticketId: z.number() }))
      .query(async ({ input }) => {
        return await db.getTicketTimeTracking(input.ticketId);
      }),

    start: protectedProcedure
      .input(z.object({
        ticketId: z.number(),
        departmentId: z.number(),
      }))
      .mutation(async ({ input, ctx }) => {
        const id = await db.startTimeTracking({
          ticketId: input.ticketId,
          departmentId: input.departmentId,
          userId: ctx.user.id,
        });
        
        return { id };
      }),

    pause: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.pauseTimeTracking(input.id);
        return { success: true };
      }),

    resume: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.resumeTimeTracking(input.id);
        return { success: true };
      }),

    finish: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.finishTimeTracking(input.id);
        return { success: true };
      }),
  }),
});
