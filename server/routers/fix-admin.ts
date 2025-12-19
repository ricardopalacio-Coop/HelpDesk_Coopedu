/**
 * Rota temporária para corrigir role de admin
 * DELETAR APÓS USO POR SEGURANÇA
 */
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { eq } from "drizzle-orm";
import { getDb, getUserByEmail, getSystemUserById, listUserProfileTypes } from "../db";
import { users, profiles, userProfileTypes } from "../../drizzle/schema";

export const fixAdminRouter = router({
  /**
   * Verificar status atual do usuário
   */
  checkUser: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const user = await getUserByEmail(input.email);
      if (!user) {
        return { error: "Usuário não encontrado" };
      }

      const systemUser = await getSystemUserById(user.id);
      
      return {
        success: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          userRole: user.role,
          profileRole: systemUser?.profileRole,
          profileTypeName: systemUser?.profileName,
          profileTypeId: systemUser?.profileTypeId,
        },
      };
    }),

  /**
   * Corrigir role do usuário para admin
   */
  fixToAdmin: publicProcedure
    .input(z.object({ 
      email: z.string().email(),
      // Senha de segurança temporária - trocar antes de fazer deploy
      securityKey: z.string() 
    }))
    .mutation(async ({ input }) => {
      // Validar senha de segurança
      const TEMP_SECURITY_KEY = process.env.FIX_ADMIN_SECURITY_KEY || "change-me-123";
      if (input.securityKey !== TEMP_SECURITY_KEY) {
        throw new Error("Chave de segurança inválida");
      }

      const db = await getDb();
      if (!db) throw new Error("Database not available");

      const user = await getUserByEmail(input.email);
      if (!user) {
        throw new Error("Usuário não encontrado");
      }

      // 1. Atualizar role na tabela users
      await db.update(users)
        .set({ role: "admin" })
        .where(eq(users.id, user.id));

      // 2. Verificar se existe profile_type admin
      const profileTypes = await listUserProfileTypes();
      let adminProfileType = profileTypes.find(pt => pt.role === "admin");

      // 3. Se não existir, criar
      if (!adminProfileType) {
        const [result] = await db.insert(userProfileTypes).values({
          name: "Administrador",
          description: "Perfil com acesso total ao sistema",
          role: "admin",
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        adminProfileType = { id: Number(result.insertId), role: "admin" } as any;
      }

      // 4. Atualizar profile do usuário
      await db.update(profiles)
        .set({ profileTypeId: adminProfileType!.id })
        .where(eq(profiles.userId, user.id));

      // 5. Verificar resultado
      const updatedUser = await getSystemUserById(user.id);

      return {
        success: true,
        message: "Usuário atualizado para admin com sucesso!",
        user: {
          id: user.id,
          email: user.email,
          userRole: "admin",
          profileRole: updatedUser?.profileRole,
          profileTypeName: updatedUser?.profileName,
        },
      };
    }),

  /**
   * Listar todos os profile types disponíveis
   */
  listProfileTypes: publicProcedure.query(async () => {
    const profileTypes = await listUserProfileTypes();
    return { profileTypes };
  }),
});

