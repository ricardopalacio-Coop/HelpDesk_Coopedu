import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { normalizeText } from "../../shared/textUtils";

export const departmentsRouter = router({
  // Listar todos os departamentos
  list: protectedProcedure
    .query(async () => {
      return await db.getAllDepartments();
    }),

  // Buscar departamento por ID
  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return await db.getDepartmentById(input.id);
    }),

  // Criar novo departamento
  create: protectedProcedure
    .input(z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      responsibleUserId: z.number().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem criar departamentos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem criar departamentos");
      }
      
      const id = await db.createDepartment({
        ...input,
        name: normalizeText(input.name),
        description: input.description ? normalizeText(input.description) : undefined,
        isActive: true,
      });
      return { id };
    }),

  // Atualizar departamento
  update: protectedProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      responsibleUserId: z.number().optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem atualizar departamentos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem atualizar departamentos");
      }
      
      const { id, ...data } = input;
      const normalizedData = {
        ...data,
        ...(data.name && { name: normalizeText(data.name) }),
        ...(data.description && { description: normalizeText(data.description) }),
      };
      await db.updateDepartment(id, normalizedData);
      return { success: true };
    }),

  // Excluir departamento
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem excluir departamentos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem excluir departamentos");
      }
      
      await db.deleteDepartment(input.id);
      return { success: true };
    }),

  // Ativar/Desativar departamento
  toggleStatus: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem alterar status de departamentos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem alterar status de departamentos");
      }
      
      await db.toggleDepartmentStatus(input.id);
      return { success: true };
    }),
});

export const attendanceReasonsRouter = router({
  // Listar todos os motivos de atendimento
  list: protectedProcedure
    .query(async () => {
      return await db.getAllAttendanceReasons();
    }),

  // Buscar motivo por ID
  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return await db.getAttendanceReasonById(input.id);
    }),

  // Criar novo motivo de atendimento
  create: protectedProcedure
    .input(z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      parentId: z.number().optional(),
      slaHours: z.number().default(48),
    }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem criar motivos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem criar motivos de atendimento");
      }
      
      const id = await db.createAttendanceReason({
        ...input,
        name: normalizeText(input.name),
        description: input.description ? normalizeText(input.description) : undefined,
        isActive: true,
      });
      return { id };
    }),

  // Atualizar motivo de atendimento
  update: protectedProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      parentId: z.number().optional(),
      slaHours: z.number().optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Apenas administradores podem atualizar motivos
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem atualizar motivos de atendimento");
      }
      
      const { id, ...data } = input;
      const normalizedData = {
        ...data,
        ...(data.name && { name: normalizeText(data.name) }),
        ...(data.description && { description: normalizeText(data.description) }),
      };
      await db.updateAttendanceReason(id, normalizedData);
      return { success: true };
    }),

  // Excluir motivo de atendimento
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem excluir motivos de atendimento");
      }
      // Note: db.deleteAttendanceReason needs to be implemented or we use a generic delete
      await db.deleteAttendanceReason(input.id);
      return { success: true };
    }),

  // Alternar status do motivo
  toggleStatus: protectedProcedure
    .input(z.object({ id: z.number(), isActive: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      if ((ctx.profileRole || ctx.user.role) !== "admin") {
        throw new Error("Acesso negado: apenas administradores podem alterar status de motivos");
      }
      await db.updateAttendanceReason(input.id, { isActive: input.isActive });
      return { success: true };
    }),
});
