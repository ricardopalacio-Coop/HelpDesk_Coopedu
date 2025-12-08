import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { TRPCError } from "@trpc/server";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import type { User } from "../../drizzle/schema";
import {
  upsertUser,
  getUserByOpenId,
  getUserByEmail,
  createProfile,
  getProfileByUserId,
  getSystemUserById,
} from "../db";
import { getSupabaseAdminClient } from "./supabaseAdmin";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  /** Role do perfil do usuário (admin, gerente, atendente) - usar para verificações de permissão */
  profileRole: string | null;
  /** Dados completos do usuário incluindo perfil */
  backendUser: Awaited<ReturnType<typeof getSystemUserById>> | null;
};

// Extrair token do Supabase dos cookies
function getSupabaseTokenFromCookies(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  
  // O Supabase armazena o token em cookies com prefixo sb-
  const cookies = cookieHeader.split(';').map(c => c.trim());
  for (const cookie of cookies) {
    // Procurar pelo cookie de access token do Supabase
    if (cookie.startsWith('sb-') && cookie.includes('-auth-token')) {
      const match = cookie.match(/sb-[^=]+-auth-token=([^;]+)/);
      if (match) {
        try {
          // O valor é um JSON codificado em base64
          const decoded = JSON.parse(decodeURIComponent(match[1]));
          return decoded?.access_token || decoded?.[0]?.access_token || null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  const supabase = getSupabaseAdminClient();

  // Tentar obter token do header Authorization ou dos cookies (sem logar valores sensíveis)
  const authHeader = opts.req.headers.authorization;
  let token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    const cookieHeader = opts.req.headers.cookie;
    token = getSupabaseTokenFromCookies(cookieHeader);
  }

  // Se não houver Supabase configurado ou token ausente, não criar bypass; apenas retornar contexto anônimo.
  if (!supabase || !token) {
    return {
      req: opts.req,
      res: opts.res,
      user: null,
      profileRole: null,
      backendUser: null,
    };
  }

  try {
    const {
      data: { user: supabaseUser },
      error,
    } = await supabase.auth.getUser(token);

    if (!supabaseUser || error) {
      return {
        req: opts.req,
        res: opts.res,
        user: null,
        profileRole: null,
        backendUser: null,
      };
    }

    const email = supabaseUser.email;
    const supabaseId = supabaseUser.id;

    // Buscar usuário no banco local por email ou openId; se não existir, criar registro básico
    let localUser = email ? await getUserByEmail(email) : null;
    if (!localUser) {
      localUser = await getUserByOpenId(supabaseId);
    }

    if (!localUser) {
      await upsertUser({
        openId: supabaseId,
        name: supabaseUser.user_metadata?.name || email?.split("@")[0] || "Usuário",
        email: email || null,
        loginMethod: "supabase",
        role: "user",
      });
      localUser = await getUserByOpenId(supabaseId);

      if (localUser) {
        const existingProfile = await getProfileByUserId(localUser.id);
        if (!existingProfile) {
          await createProfile({
            userId: localUser.id,
            fullName: supabaseUser.user_metadata?.name || email?.split("@")[0] || "Usuário",
            nickname: null,
            profileTypeId: null,
            departmentId: null,
            isActive: true,
            isOnLeave: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
    }

    if (!localUser) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
    }

    await upsertUser({
      openId: localUser.openId,
      lastSignedIn: new Date(),
    });

    const backendUser = await getSystemUserById(localUser.id);

    return {
      req: opts.req,
      res: opts.res,
      user: localUser,
      profileRole: backendUser?.profileRole || null,
      backendUser,
    };
  } catch (error) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG, cause: error });
  }
}
