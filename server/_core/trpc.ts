import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

// ============================================================================
// HELPERS DE PERMISSÃO - Usar profileRole do tipo de perfil
// ============================================================================

/** Verifica se o usuário tem um dos roles especificados */
export function hasRole(ctx: TrpcContext, roles: string[]): boolean {
  const effectiveRole = ctx.profileRole || ctx.user?.role;
  return effectiveRole ? roles.includes(effectiveRole) : false;
}

/** Verifica se é admin */
export function isAdmin(ctx: TrpcContext): boolean {
  return hasRole(ctx, ['admin']);
}

/** Verifica se é admin ou gerente */
export function isAdminOrManager(ctx: TrpcContext): boolean {
  return hasRole(ctx, ['admin', 'gerente']);
}

/** Lança erro se não for admin */
export function requireAdmin(ctx: TrpcContext): void {
  if (!isAdmin(ctx)) {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
}

/** Lança erro se não for admin ou gerente */
export function requireAdminOrManager(ctx: TrpcContext): void {
  if (!isAdminOrManager(ctx)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito a administradores e gerentes" });
  }
}

// ============================================================================
// MIDDLEWARES
// ============================================================================

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    // Usar profileRole para verificação de permissão
    const effectiveRole = ctx.profileRole || ctx.user?.role;
    if (!ctx.user || effectiveRole !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
