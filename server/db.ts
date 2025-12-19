import { eq, and, like, desc, sql, or, ne, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import path from "path";
import { 
  InsertUser, users, profiles, departments, cooperados, cooperadoPhones, 
  cooperadoBankData, contracts, attendanceReasons, tickets, ticketMessages,
  ticketHistory, ticketTimeTracking, csatSurveys, whatsappSessions as whatsappSessionsTable,
  quickMessages, userProfileTypes, cooperativas, ticketStatuses, ticketServiceTypes, ticketTypes, ticketCriticities,
  cooperativaBusinessHours, cooperativaHolidays, emailAccounts, emailCredentials, emailTestLogs, emailEvents, emailAttachments,
  type InsertProfile, type InsertDepartment, type InsertCooperado,
  type InsertCooperadoPhone, type InsertCooperadoBankData, type InsertContract,
  type InsertAttendanceReason, type InsertTicket, type InsertTicketMessage,
  type InsertTicketHistory, type InsertTicketTimeTracking, type InsertCsatSurvey,
  type InsertWhatsappSession, type InsertQuickMessage, type UserProfileType,
  type InsertCooperativa, type InsertTicketStatus, type InsertTicketServiceType, type InsertTicketType, type InsertTicketCriticity,
  type InsertEmailAccount, type InsertEmailCredential, type InsertEmailTestLog, type InsertEmailEvent, type InsertEmailAttachment,
  type EmailAccount, type EmailCredential
} from "../drizzle/schema";

export { whatsappSessionsTable as whatsappSessions };
import { ENV } from './_core/env';
import { normalizeText } from '../shared/textUtils';
import { randomUUID } from "crypto";
import { storagePut } from "./storage";
import { uploadAvatarToSupabase } from "./_core/supabaseStorage";
import { disableSupabaseAdmin } from "./_core/supabaseAdmin";
import { getSupabaseAdminClient } from "./_core/supabaseAdmin";
import { logger } from "./_core/logger";

let _db: ReturnType<typeof drizzle> | null = null;
type DatabaseInstance = NonNullable<Awaited<ReturnType<typeof getDb>>>;
let migrationsApplied = false;
let supabaseSyncApplied = false;

// Tipos inferidos direto das tabelas (não existem exports dedicados no schema)
type InsertCooperativaBusinessHour = typeof cooperativaBusinessHours.$inferInsert;
type InsertCooperativaHoliday = typeof cooperativaHolidays.$inferInsert;

const DEFAULT_COUNTRY_CODE =
  (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE ?? "55").replace(/\D/g, "") || "55";

async function ensureMigrations(connectionString: string) {
  if (migrationsApplied) return;

  // Evita executar migrations automaticamente em produção,
  // a menos que seja explicitamente habilitado.
  if (
    ENV.isProduction &&
    process.env.RUN_MIGRATIONS_ON_START !== "true"
  ) {
    logger.info(
      "[Database] Skipping migrations in production (set RUN_MIGRATIONS_ON_START=true to enable)."
    );
    migrationsApplied = true;
    return;
  }

  // --- ALTERAÇÃO AQUI: Migrações automáticas desativadas para uso com drizzle-kit push ---
  /*
  try {
    const connection = await mysql.createConnection(connectionString);
    const migratorDb = drizzle(connection);
    await migrate(migratorDb, {
      migrationsFolder: path.resolve(process.cwd(), "drizzle"),
    });
    await connection.end();
    migrationsApplied = true;
    logger.info("[Database] Migrations executed successfully");
  } catch (error) {
    logger.error("[Database] Failed to run migrations", { error: (error as Error)?.message });
  }
  */
  
  // Apenas marcamos como true para não travar a lógica
  migrationsApplied = true; 
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      await ensureMigrations(process.env.DATABASE_URL);
      _db = drizzle(process.env.DATABASE_URL);
      await syncSupabaseUsersToDatabase();
      await ensureTicketStatusesSeeded();
      await ensureSuperAdminProfileType();
      await promoteSuperAdminUser();
    } catch (error) {
      logger.warn("[Database] Failed to connect", { error: (error as Error)?.message });
      _db = null;
    }
  }
  return _db;
}

// ============================================================================
// USUÁRIOS E AUTENTICAÇÃO
// ============================================================================

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    logger.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ? normalizeText(value) : null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    logger.error("[Database] Failed to upsert user", { error: (error as Error)?.message });
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    logger.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) {
    logger.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============================================================================
// PERFIS
// ============================================================================

export async function createProfile(profile: InsertProfile) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const normalizedProfile = {
    ...profile,
    fullName: normalizeText(profile.fullName),
  };
  
  const result = await db.insert(profiles).values(normalizedProfile);
  return result[0].insertId;
}

export async function getProfileByUserId(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function updateProfile(id: number, data: Partial<InsertProfile>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const normalizedData = {
    ...data,
    ...(data.fullName && { fullName: normalizeText(data.fullName) }),
  };
  
  await db.update(profiles).set(normalizedData).where(eq(profiles.id, id));
}

async function ensureProfileRecord(
  userId: number,
  data: {
    fullName: string;
    nickname?: string | null;
    phone?: string | null;
    avatarUrl?: string | null;
    departmentId?: number | null;
    profileTypeId?: number | null;
  }
) {
  const db = await getDb();
  if (!db) return;

  const existing = await getProfileByUserId(userId);
  const nickname = resolveNickname(data.fullName, data.nickname ?? undefined);

  const payload = {
    fullName: normalizeText(data.fullName),
    nickname: nickname ? normalizeText(nickname) : null,
    phone: data.phone ?? null,
    avatarUrl: data.avatarUrl ?? null,
    departmentId: data.departmentId ?? null,
    profileTypeId: data.profileTypeId ?? existing?.profileTypeId ?? null,
  };

  if (!existing) {
    await db.insert(profiles).values({
      userId,
      ...payload,
      isActive: true,
      isOnLeave: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  } else {
    await db.update(profiles).set({
      ...payload,
      updatedAt: new Date(),
    }).where(eq(profiles.id, existing.id));
  }
}

async function syncSupabaseUsersToDatabase() {
  if (supabaseSyncApplied) return;

  const supabase = getSupabaseAdminClient();
  if (!supabase) return;

  const db = await getDb();
  if (!db) return;

  try {
    // Carrega FKs válidas uma vez (evita estourar FK se o banco ainda não está seedado
    // ou se o Supabase tiver IDs que não existem localmente).
    const coerceMetaId = (value: unknown): number | null => {
      if (value === null || value === undefined) return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };

    const departmentRows = await db.select({ id: departments.id }).from(departments);
    const validDepartmentIds = new Set<number>(departmentRows.map((r) => r.id));
    const profileTypeRows = await db.select({ id: userProfileTypes.id }).from(userProfileTypes);
    const validProfileTypeIds = new Set<number>(profileTypeRows.map((r) => r.id));

    const warnedMissingDepartmentIds = new Set<number>();
    const warnedMissingProfileTypeIds = new Set<number>();

    const perPage = 100;
    let page = 1;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { data, error } = await supabase.auth.admin.listUsers({
        perPage,
        page,
      });

      if (error) {
        console.error("[Users Sync] Failed to list Supabase users:", error);
        break;
      }

      const usersFromSupabase = data?.users ?? [];

      for (const supabaseUser of usersFromSupabase) {
        if (!supabaseUser.email) continue;

        await upsertUser({
          openId: supabaseUser.id,
          name: supabaseUser.user_metadata?.fullName ?? supabaseUser.email,
          email: supabaseUser.email,
          role: coerceRole(
            (supabaseUser.app_metadata?.role as string | undefined) ??
              (supabaseUser.user_metadata?.role as string | undefined)
          ),
          lastSignedIn: supabaseUser.last_sign_in_at
            ? new Date(supabaseUser.last_sign_in_at)
            : new Date(),
        });

        const dbUser = await getUserByOpenId(supabaseUser.id);
        if (!dbUser) continue;

        const rawDepartmentId = coerceMetaId(supabaseUser.user_metadata?.departmentId);
        const rawProfileTypeId = coerceMetaId(supabaseUser.user_metadata?.profileTypeId);

        const departmentId =
          rawDepartmentId && validDepartmentIds.has(rawDepartmentId)
            ? rawDepartmentId
            : null;
        const profileTypeId =
          rawProfileTypeId && validProfileTypeIds.has(rawProfileTypeId)
            ? rawProfileTypeId
            : null;

        if (rawDepartmentId && !validDepartmentIds.has(rawDepartmentId) && !warnedMissingDepartmentIds.has(rawDepartmentId)) {
          warnedMissingDepartmentIds.add(rawDepartmentId);
          logger.warn("[Users Sync] departmentId do Supabase não existe em departments (ignorando FK)", {
            userOpenId: supabaseUser.id,
            departmentId: rawDepartmentId,
          });
        }

        if (rawProfileTypeId && !validProfileTypeIds.has(rawProfileTypeId) && !warnedMissingProfileTypeIds.has(rawProfileTypeId)) {
          warnedMissingProfileTypeIds.add(rawProfileTypeId);
          logger.warn("[Users Sync] profileTypeId do Supabase não existe em user_profile_types (ignorando FK)", {
            userOpenId: supabaseUser.id,
            profileTypeId: rawProfileTypeId,
          });
        }

        await ensureProfileRecord(dbUser.id, {
          fullName:
            supabaseUser.user_metadata?.fullName ??
            supabaseUser.email ??
            "Usuário",
          nickname: supabaseUser.user_metadata?.nickname,
          phone: supabaseUser.user_metadata?.phone,
          avatarUrl: supabaseUser.user_metadata?.avatarUrl,
          departmentId,
          profileTypeId,
        });
      }

      if (usersFromSupabase.length < perPage) {
        break;
      }
      page += 1;
    }
  } catch (error: any) {
    if (error?.status === 401) {
      console.warn(
        "[Users Sync] Não foi possível acessar o Supabase Admin. Verifique se a Service Role Key foi configurada."
      );
      disableSupabaseAdmin("Credenciais inválidas para Supabase Admin API.");
    } else {
      console.error("[Users Sync] Unexpected error:", error);
    }
  } finally {
    supabaseSyncApplied = true;
  }
}

// ============================================================================
// GESTÃO DE USUÁRIOS INTERNOS
// ============================================================================

type UserFilters = {
  page: number;
  pageSize: number;
  search?: string;
  email?: string;
  departmentId?: number;
  profileTypeId?: number;
};

type UserInput = {
  fullName: string;
  nickname?: string | null;
  email: string;
  phone?: string | null;
  departmentId?: number | null;
  profileTypeId: number;
  avatar?: string | null;
};

const DEFAULT_PAGE_SIZE = 10;
const ALLOWED_ROLES: InsertUser["role"][] = ["admin", "SuperAdmin", "gerente", "atendente", "user"];
const DEFAULT_LIST_PAGE_SIZE = 50;
const MAX_LIST_PAGE_SIZE = 200;
const IMPORT_FAILURE_THRESHOLD = 0.05; // 5% de falhas aborta e faz rollback
const TICKET_PROTOCOL_MAX_RETRIES = 5;

const resolveNickname = (fullName: string, nickname?: string | null) => {
  if (nickname && nickname.trim().length > 0) {
    return nickname.trim();
  }
  const first = fullName.trim().split(/\s+/)[0];
  return first || fullName;
};

const coerceRole = (role?: string | null): InsertUser["role"] => {
  if (role && ALLOWED_ROLES.includes(role as InsertUser["role"])) {
    return role as InsertUser["role"];
  }
  return "user";
};

function hasSupabaseAdmin(): boolean {
  const client = getSupabaseAdminClient();
  return Boolean(client && ENV.supabaseUrl && ENV.supabaseServiceKey);
}

function buildUserConditions(filters: Partial<UserFilters>) {
  const clauses = [];

  if (filters.search) {
    const term = `%${filters.search.trim()}%`;
    clauses.push(
      or(
        like(users.name, term),
        like(profiles.fullName, term),
        like(users.email, term)
      )
    );
  }

  if (filters.email) {
    clauses.push(like(users.email, `%${filters.email.trim()}%`));
  }

  if (filters.departmentId) {
    clauses.push(eq(profiles.departmentId, filters.departmentId));
  }

  if (filters.profileTypeId) {
    clauses.push(eq(profiles.profileTypeId, filters.profileTypeId));
  }

  return clauses.length ? and(...clauses) : undefined;
}

function normalizePhoneNumber(phone?: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  const normalized = digits.startsWith("55") ? digits.slice(2) : digits;
  return `+55${normalized}`;
}

async function maybeUploadAvatar(avatar?: string | null) {
  if (!avatar) return null;
  if (avatar.startsWith("http")) return avatar;
  const base64Match = avatar.match(/^data:(.+);base64,(.+)$/);
  if (!base64Match) {
    return avatar;
  }
  const [, mime, data] = base64Match;

  // Prioriza Supabase Storage
  const supabaseUrl = await uploadAvatarToSupabase(data, mime);
  if (supabaseUrl) {
    return supabaseUrl;
  }

  // Fallback para o antigo storage proxy, se estiver disponível
  if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
    console.warn("[Users] Nenhum storage configurado. Avatar será ignorado.");
    return null;
  }

  try {
    const buffer = Buffer.from(data, "base64");
    const extension = mime.split("/")[1] ?? "png";
    const key = `avatars/${randomUUID()}.${extension}`;
    const { url } = await storagePut(key, buffer, mime);
    return url;
  } catch (error) {
    console.warn("[Users] Falha ao enviar avatar ao storage proxy. Ignorando imagem.", error);
    return null;
  }
}

function mapUserRow(row: any) {
  if (!row) return null;
  return {
    id: row.id,
    openId: row.openId,
    fullName: row.fullName,
    nickname: row.nickname ?? row.name,
    email: row.email,
    phone: row.phone,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    profileTypeId: row.profileTypeId,
    profileName: row.profileName,
    profileRole: row.profileRole,
    avatarUrl: row.avatarUrl,
    isEmailVerified: row.isEmailVerified ?? false,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function fetchProfileType(db: DatabaseInstance, profileTypeId: number) {
  const result = await db
    .select()
    .from(userProfileTypes)
    .where(eq(userProfileTypes.id, profileTypeId))
    .limit(1);
  return result[0];
}

export async function listUserProfileTypes() {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(userProfileTypes).orderBy(userProfileTypes.name);
}

export async function listSystemUsers(filters: Partial<UserFilters>) {
  const db = await getDb();
  if (!db) {
    return { items: [], total: 0 };
  }

  const page = Math.max(filters.page ?? 1, 1);
  const pageSize = Math.min(filters.pageSize ?? DEFAULT_PAGE_SIZE, 100);
  const where = buildUserConditions(filters);

  const baseQueryBuilder = db
    .select({
      id: users.id,
      openId: users.openId,
      fullName: profiles.fullName,
      nickname: profiles.nickname,
      name: users.name,
      email: users.email,
      phone: profiles.phone,
      departmentId: profiles.departmentId,
      departmentName: departments.name,
      profileTypeId: profiles.profileTypeId,
      profileName: userProfileTypes.name,
      profileRole: userProfileTypes.role,
      avatarUrl: profiles.avatarUrl,
      isEmailVerified: users.isEmailVerified,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .leftJoin(departments, eq(profiles.departmentId, departments.id))
    .leftJoin(userProfileTypes, eq(profiles.profileTypeId, userProfileTypes.id));

  const totalQueryBuilder = db
    .select({ value: sql<number>`count(*)` })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id));

  const paginatedQuery = (where ? baseQueryBuilder.where(where) : baseQueryBuilder)
    .orderBy(desc(users.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const totalQuery = where ? totalQueryBuilder.where(where) : totalQueryBuilder;

  const [items, totalResult] = await Promise.all([paginatedQuery, totalQuery]);
  const total = totalResult[0]?.value ?? 0;
  const mappedItems = items
    .map(mapUserRow)
    .filter((item): item is NonNullable<ReturnType<typeof mapUserRow>> => Boolean(item));

  return {
    items: mappedItems,
    total,
    page,
    pageSize,
  };
}

export async function getSystemUserById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select({
      id: users.id,
      openId: users.openId,
      fullName: profiles.fullName,
      nickname: profiles.nickname,
      name: users.name,
      email: users.email,
      phone: profiles.phone,
      departmentId: profiles.departmentId,
      departmentName: departments.name,
      profileTypeId: profiles.profileTypeId,
      profileName: userProfileTypes.name,
      profileRole: userProfileTypes.role,
      avatarUrl: profiles.avatarUrl,
      isEmailVerified: users.isEmailVerified,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .leftJoin(departments, eq(profiles.departmentId, departments.id))
    .leftJoin(userProfileTypes, eq(profiles.profileTypeId, userProfileTypes.id))
    .where(eq(users.id, id))
    .limit(1);

  return mapUserRow(result[0]);
}

export async function createSystemUser(input: UserInput) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length) {
    throw new Error("EMAIL_IN_USE");
  }

  const profileType = await fetchProfileType(db, input.profileTypeId);
  if (!profileType) {
    throw new Error("PROFILE_TYPE_NOT_FOUND");
  }

  const now = new Date();
  const normalizedPhone = normalizePhoneNumber(input.phone);
  const avatarUrl = await maybeUploadAvatar(input.avatar);
  const nickname = resolveNickname(input.fullName, input.nickname);
  const redirectBase = ENV.appBaseUrl?.replace(/\/$/, "") || "http://localhost:3001";
  const redirectTo = `${redirectBase}/validar-acesso?name=${encodeURIComponent(
    input.fullName
  )}&profile=${encodeURIComponent(profileType.name)}`;

  let supabaseUserId: string | null = null;
  const hasSupabase = hasSupabaseAdmin();

  if (hasSupabase) {
    const supabase = getSupabaseAdminClient();
    try {
      const { data, error } = await supabase!.auth.admin.inviteUserByEmail(
        normalizedEmail,
        {
          data: {
            fullName: input.fullName,
            nickname,
            phone: normalizedPhone ?? null,
            departmentId: input.departmentId ?? null,
            profileTypeId: input.profileTypeId,
            profileName: profileType.name,
            avatarUrl,
          },
          redirectTo,
        }
      );



      if (error) {
        if (error.message?.includes("already registered")) {
          throw new Error("EMAIL_IN_USE");
        }
        throw error;
      }

      supabaseUserId = data?.user?.id ?? null;
      if (!supabaseUserId) {
        throw new Error("SUPABASE_USER_NOT_CREATED");
      }
    } catch (error) {
      if (error instanceof Error && error.message === "EMAIL_IN_USE") {
        throw error;
      }
      console.warn("[Users] Failed to create Supabase user, falling back to local user:", error);
    }
  } else {
    console.warn("[Users] Supabase admin credentials missing, creating local user only.");
  }

  if (!supabaseUserId) {
    supabaseUserId = `local-${randomUUID()}`;
  }

  let insertId: number | null = null;
  try {
    const [{ insertId: newId }] = await db.insert(users).values({
      openId: supabaseUserId,
      name: normalizeText(nickname),
      email: normalizedEmail,
      role: profileType.role as InsertUser["role"],
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now,
    });

    insertId = Number(newId);

    await db.insert(profiles).values({
      userId: insertId,
      fullName: normalizeText(input.fullName),
      nickname: normalizeText(nickname),
      phone: normalizedPhone,
      departmentId: input.departmentId ?? null,
      avatarUrl,
      profileTypeId: input.profileTypeId,
      isActive: true,
      isOnLeave: false,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (hasSupabase && supabaseUserId && !supabaseUserId.startsWith("local-")) {
      const supabase = getSupabaseAdminClient();
      await supabase!.auth.admin.deleteUser(supabaseUserId).catch(() => null);
    }
    throw error;
  }

  return await getSystemUserById(insertId!);
}

export async function updateSystemUser(id: number, input: UserInput) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const current = await getSystemUserById(id);
  if (!current) {
    throw new Error("USER_NOT_FOUND");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  if (normalizedEmail !== (current.email ?? "")) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, normalizedEmail), sql`${users.id} <> ${id}`))
      .limit(1);
    if (existing.length) {
      throw new Error("EMAIL_IN_USE");
    }
  }

  const profileType = await fetchProfileType(db, input.profileTypeId);
  if (!profileType) {
    throw new Error("PROFILE_TYPE_NOT_FOUND");
  }

  const avatarUrl = input.avatar === undefined
    ? current.avatarUrl
    : await maybeUploadAvatar(input.avatar);
  const nickname = resolveNickname(input.fullName, input.nickname);
  const normalizedPhone = normalizePhoneNumber(input.phone);

  if (hasSupabaseAdmin() && current.openId && !current.openId.startsWith("local-")) {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase!.auth.admin.updateUserById(current.openId, {
      email: normalizedEmail,
      phone: normalizedPhone ?? undefined,
      user_metadata: {
        fullName: input.fullName,
        nickname,
        phone: normalizedPhone ?? null,
        departmentId: input.departmentId ?? null,
        profileTypeId: input.profileTypeId,
        avatarUrl,
      },
    });
    if (error) {
      if ((error as any)?.status === 401) {
        disableSupabaseAdmin("Credenciais inválidas ao atualizar usuário no Supabase.");
        console.warn(
          "[Users] Supabase rejeitou a credencial ao atualizar o usuário. Alterações foram aplicadas somente no banco local."
        );
      } else {
        console.error("[Users] Failed to update Supabase user:", error);
        throw new Error("SUPABASE_SYNC_FAILED");
      }
    }
  }

  await db.update(users).set({
    name: normalizeText(nickname),
    email: normalizedEmail,
    role: profileType.role as InsertUser["role"],
    updatedAt: new Date(),
  }).where(eq(users.id, id));

  await db.update(profiles).set({
    fullName: normalizeText(input.fullName),
    nickname: normalizeText(nickname),
    phone: normalizedPhone,
    departmentId: input.departmentId ?? null,
    avatarUrl,
    profileTypeId: input.profileTypeId,
    updatedAt: new Date(),
  }).where(eq(profiles.userId, id));

  return await getSystemUserById(id);
}

export async function deleteSystemUser(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const target = await getSystemUserById(id);

  await db.delete(users).where(eq(users.id, id));

  if (hasSupabaseAdmin() && target?.openId && !target.openId.startsWith("local-")) {
    const supabase = getSupabaseAdminClient();
    await supabase!.auth.admin.deleteUser(target.openId).catch((err: any) => {
      if (err?.status === 401) {
        disableSupabaseAdmin("Credenciais inválidas ao remover usuário do Supabase.");
      } else {
        console.warn("[Users] Falha ao remover usuário no Supabase:", err);
      }
    });
  }
}

export async function markEmailVerified(userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(users)
    .set({ isEmailVerified: true, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

// ============================================================================
// DEPARTAMENTOS
// ============================================================================

export async function getAllDepartments() {
  const db = await getDb();
  if (!db) return [];
  
  return await db
    .select({
      id: departments.id,
      name: departments.name,
      description: departments.description,
      responsibleUserId: departments.responsibleUserId,
      responsibleUserName: users.name,
      isActive: departments.isActive,
      createdAt: departments.createdAt,
    })
    .from(departments)
    .leftJoin(users, eq(departments.responsibleUserId, users.id))
    .orderBy(departments.name);
}

export async function getDepartmentById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createDepartment(department: InsertDepartment) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(departments).values(department);
  return result[0].insertId;
}

export async function updateDepartment(id: number, data: Partial<InsertDepartment>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(departments).set(data).where(eq(departments.id, id));
}

export async function deleteDepartment(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.delete(departments).where(eq(departments.id, id));
}

export async function toggleDepartmentStatus(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const department = await getDepartmentById(id);
  if (!department) throw new Error("Department not found");
  
  await db
    .update(departments)
    .set({ isActive: !department.isActive })
    .where(eq(departments.id, id));
}

// ============================================================================
// COOPERATIVA
// ============================================================================

function asNull(value: string | null | undefined) {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function digitsOrTrim(value: string | null | undefined) {
  const v = asNull(value);
  if (!v) return null;
  const digits = v.replace(/\D+/g, "");
  return digits.length > 0 ? digits : v;
}

function normalizeCooperativa(input: Partial<InsertCooperativa>): Partial<InsertCooperativa> {
  const normalizedCnpj = input.cnpj === undefined ? undefined : (digitsOrTrim(input.cnpj) ?? undefined);
  return {
    ...input,
    ...(input.name && { name: normalizeText(input.name) }),
    ...(input.cnpj !== undefined && { cnpj: normalizedCnpj }),
    ...(input.email !== undefined && { email: asNull(input.email)?.toLowerCase() ?? null }),
    ...(input.phone !== undefined && { phone: digitsOrTrim(input.phone) }),
    ...(input.whatsapp !== undefined && { whatsapp: digitsOrTrim(input.whatsapp) }),
    ...(input.street !== undefined && { street: asNull(input.street) }),
    ...(input.addressNumber !== undefined && { addressNumber: asNull(input.addressNumber) }),
    ...(input.neighborhood !== undefined && { neighborhood: asNull(input.neighborhood) }),
    ...(input.complement !== undefined && { complement: asNull(input.complement) }),
    ...(input.city !== undefined && { city: asNull(input.city) }),
    ...(input.state !== undefined && { state: asNull(input.state) }),
    ...(input.zipCode !== undefined && { zipCode: digitsOrTrim(input.zipCode) }),
    ...(input.logoUrl !== undefined && { logoUrl: asNull(input.logoUrl) }),
  };
}

export async function listCooperativas() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(cooperativas).orderBy(desc(cooperativas.createdAt));
}

export async function getCooperativaByCnpj(cnpj: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(cooperativas)
    .where(eq(cooperativas.cnpj, digitsOrTrim(cnpj) ?? cnpj))
    .limit(1);
  return rows[0] ?? null;
}

export async function getCooperativaById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(cooperativas).where(eq(cooperativas.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function createCooperativa(data: InsertCooperativa) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const normalized = normalizeCooperativa(data) as InsertCooperativa;
  if (!normalized.cnpj) {
    throw new Error("CNPJ é obrigatório");
  }
  const result = await db
    .insert(cooperativas)
    .values(normalized)
    .onDuplicateKeyUpdate({ set: { ...normalized, updatedAt: new Date() } });

  // Quando há upsert, lastInsertId pode ser 0; recuperar por CNPJ
  const insertedId = result[0]?.insertId;
  if (insertedId && insertedId > 0) return insertedId;
  const existing = await getCooperativaByCnpj(normalized.cnpj ?? data.cnpj);
  return existing?.id ?? null;
}

export async function updateCooperativa(id: number, data: Partial<InsertCooperativa>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const normalized = normalizeCooperativa(data);
  await db
    .update(cooperativas)
    .set({ ...normalized, updatedAt: new Date() })
    .where(eq(cooperativas.id, id));
}

export async function deleteCooperativa(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(cooperativas).where(eq(cooperativas.id, id));
}

export async function getCooperativaStats() {
  const db = await getDb();
  if (!db) {
    return {
      totals: { cooperados: 0, cooperadosAtivos: 0, contratos: 0 },
      contracts: [] as Array<{ contractId: number; name: string; totalCooperados: number; totalAtivos: number }>,
    };
  }

  const [totalCooperadosRow] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(cooperados);

  const [totalAtivosRow] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(cooperados)
    .where(eq(cooperados.status, "ativo"));

  const [totalContractsRow] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(contracts);

  const contractRows = await db
    .select({
      contractId: contracts.id,
      name: contracts.name,
      totalCooperados: sql<number>`COUNT(${cooperados.id})`,
      totalAtivos: sql<number>`SUM(CASE WHEN ${cooperados.status} = 'ativo' THEN 1 ELSE 0 END)`,
    })
    .from(contracts)
    .leftJoin(cooperados, eq(contracts.id, cooperados.contractId))
    .groupBy(contracts.id)
    .orderBy(contracts.name);

  return {
    totals: {
      cooperados: Number(totalCooperadosRow?.total ?? 0),
      cooperadosAtivos: Number(totalAtivosRow?.total ?? 0),
      contracts: Number(totalContractsRow?.total ?? 0),
    },
    contracts: contractRows.map((row) => ({
      contractId: row.contractId,
      name: row.name,
      totalCooperados: Number(row.totalCooperados ?? 0),
      totalAtivos: Number(row.totalAtivos ?? 0),
    })),
  };
}

async function getDefaultCooperativaId(dbClient: DatabaseInstance) {
  const row = await dbClient
    .select({ id: cooperativas.id })
    .from(cooperativas)
    .orderBy(cooperativas.id)
    .limit(1);
  return row[0]?.id ?? null;
}

// ============================================================================
// COOPERATIVA - HORÁRIO DE FUNCIONAMENTO
// ============================================================================

const DEFAULT_HOURS: Array<Omit<InsertCooperativaBusinessHour, "cooperativaId">> = [
  { weekday: 0, openTime: "09:00", closeTime: "13:00", isClosed: true },
  { weekday: 1, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 2, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 3, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 4, openTime: "08:00", closeTime: "18:00", isClosed: false },
  { weekday: 5, openTime: "08:00", closeTime: "17:00", isClosed: false },
  { weekday: 6, openTime: "09:00", closeTime: "13:00", isClosed: true },
];

async function ensureBusinessHours(cooperativaId: number, dbClient: DatabaseInstance) {
  const existing = await dbClient
    .select()
    .from(cooperativaBusinessHours)
    .where(eq(cooperativaBusinessHours.cooperativaId, cooperativaId));
  if (existing.length >= 7) return;

  const values = DEFAULT_HOURS.map((h) => ({
    ...h,
    cooperativaId,
  }));

  await dbClient.insert(cooperativaBusinessHours).values(values).onDuplicateKeyUpdate({
    set: {
      openTime: sql`VALUES(openTime)`,
      closeTime: sql`VALUES(closeTime)`,
      isClosed: sql`VALUES(isClosed)`,
      updatedAt: new Date(),
    },
  });
}

export async function listBusinessHours(cooperativaId?: number) {
  const db = await getDb();
  if (!db) return [];
  const coopId = cooperativaId ?? (await getDefaultCooperativaId(db));
  if (!coopId) return [];
  await ensureBusinessHours(coopId, db);
  return await db
    .select()
    .from(cooperativaBusinessHours)
    .where(eq(cooperativaBusinessHours.cooperativaId, coopId))
    .orderBy(cooperativaBusinessHours.weekday);
}

export async function saveBusinessHours(cooperativaId: number, items: Array<InsertCooperativaBusinessHour>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async (tx) => {
    for (const item of items) {
      await tx
        .insert(cooperativaBusinessHours)
        .values({
          cooperativaId,
          weekday: item.weekday,
          openTime: item.openTime ?? null,
          closeTime: item.closeTime ?? null,
          isClosed: item.isClosed ?? false,
        })
        .onDuplicateKeyUpdate({
          set: {
            openTime: item.openTime ?? null,
            closeTime: item.closeTime ?? null,
            isClosed: item.isClosed ?? false,
            updatedAt: new Date(),
          },
        });
    }
  });
}

// ============================================================================
// COOPERATIVA - FERIADOS
// ============================================================================

function computeEaster(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysUTC(date: Date, days: number) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function formatDateUTC(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseISODateUTC(iso: string) {
  const [y, m, d] = iso.split("-").map((n) => Number(n));
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

function generateNationalHolidays(year: number) {
  const easter = computeEaster(year);
  const fixed = (iso: string) => ({ key: iso, date: parseISODateUTC(iso) });
  const movable = (d: Date) => ({ key: formatDateUTC(d), date: d });

  return [
    { name: "Confraternização Universal", ...fixed(`${year}-01-01`) },
    { name: "Carnaval", ...movable(addDaysUTC(easter, -47)) },
    { name: "Sexta-feira Santa", ...movable(addDaysUTC(easter, -2)) },
    { name: "Tiradentes", ...fixed(`${year}-04-21`) },
    { name: "Dia do Trabalho", ...fixed(`${year}-05-01`) },
    { name: "Corpus Christi", ...movable(addDaysUTC(easter, 60)) },
    { name: "Independência do Brasil", ...fixed(`${year}-09-07`) },
    { name: "Nossa Senhora Aparecida", ...fixed(`${year}-10-12`) },
    { name: "Finados", ...fixed(`${year}-11-02`) },
    { name: "Proclamação da República", ...fixed(`${year}-11-15`) },
    { name: "Natal", ...fixed(`${year}-12-25`) },
  ];
}

async function ensureNationalHolidays(cooperativaId: number, year: number, dbClient: DatabaseInstance) {
  const existing = await dbClient
    .select()
    .from(cooperativaHolidays)
    .where(eq(cooperativaHolidays.cooperativaId, cooperativaId));

  const existingDates = new Set(
    existing.map((h: any) => formatDateUTC(h.date instanceof Date ? h.date : new Date(h.date)))
  );

  const toInsert = generateNationalHolidays(year).filter(
    (h) => !existingDates.has(h.key)
  );

  if (toInsert.length === 0) return;

  await dbClient.insert(cooperativaHolidays).values(
    toInsert.map((h) => ({
      cooperativaId,
      date: h.date,
      name: h.name,
      isNational: true,
      isRecurring: true,
    }))
  );
}

export async function listCooperativaHolidays(cooperativaId?: number, year?: number) {
  const db = await getDb();
  if (!db) return [];
  const coopId = cooperativaId ?? (await getDefaultCooperativaId(db));
  if (!coopId) return [];
  const targetYear = year ?? new Date().getUTCFullYear();
  await ensureNationalHolidays(coopId, targetYear, db);
  return await db
    .select()
    .from(cooperativaHolidays)
    .where(eq(cooperativaHolidays.cooperativaId, coopId))
    .orderBy(cooperativaHolidays.date);
}

export async function createCooperativaHoliday(data: InsertCooperativaHoliday) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(cooperativaHolidays).values(data);
  return result[0].insertId;
}

export async function updateCooperativaHoliday(id: number, data: Partial<InsertCooperativaHoliday>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(cooperativaHolidays).set({ ...data, updatedAt: new Date() }).where(eq(cooperativaHolidays.id, id));
}

export async function deleteCooperativaHoliday(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(cooperativaHolidays).where(eq(cooperativaHolidays.id, id));
}

// ============================================================================
// SETUP TICKETS
// ============================================================================

const COLOR_PALETTE = ["#0ea5e9", "#2563eb", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#f97316", "#d946ef", "#475569"];

async function pickColor<TTable extends { color: any }>(
  db: Awaited<ReturnType<typeof getDb>>,
  table: { color: any },
  fallback?: string
) {
  if (!db) return fallback ?? "#2563eb";
  const rows = await db.select({ color: (table as any).color }).from(table as any);
  const used = new Set((rows || []).map((r: any) => (r.color ?? "").toLowerCase()).filter(Boolean));
  const available = COLOR_PALETTE.find((c) => !used.has(c.toLowerCase()));
  if (available) return available;
  // Se todas usadas, gera aleatória (ainda dentro da paleta)
  return COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
}

export async function listTicketStatuses() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(ticketStatuses).orderBy(ticketStatuses.name);
}

export async function createTicketStatus(data: InsertTicketStatus) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(ticketStatuses).values(data);
  return result[0].insertId;
}

export async function updateTicketStatus(id: number, data: Partial<InsertTicketStatus>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(ticketStatuses).set({ ...data, updatedAt: new Date() }).where(eq(ticketStatuses.id, id));
}

export async function deleteTicketStatus(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(ticketStatuses).where(eq(ticketStatuses.id, id));
}

export async function listTicketServiceTypes() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(ticketServiceTypes).orderBy(ticketServiceTypes.name);
}

export async function createTicketServiceType(data: InsertTicketServiceType) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const color = data.color && data.color.trim().length > 0 ? data.color : await pickColor(db, ticketServiceTypes);
  const payload = { ...data, color };
  const result = await db.insert(ticketServiceTypes).values(payload);
  return result[0].insertId;
}

export async function updateTicketServiceType(id: number, data: Partial<InsertTicketServiceType>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(ticketServiceTypes).set({ ...data, updatedAt: new Date() }).where(eq(ticketServiceTypes.id, id));
}

export async function deleteTicketServiceType(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(ticketServiceTypes).where(eq(ticketServiceTypes.id, id));
}

export async function listTicketTypes() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(ticketTypes).orderBy(ticketTypes.name);
}

export async function createTicketType(data: InsertTicketType) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const color = data.color && data.color.trim().length > 0 ? data.color : await pickColor(db, ticketTypes);
  const isDefault = !!data.isDefault;
  const [result] = await db.insert(ticketTypes).values({ ...data, color, isDefault }).onDuplicateKeyUpdate({ set: { ...data, color, isDefault } });
  const insertedId = result.insertId;
  if (isDefault && insertedId) {
    await db.update(ticketTypes).set({ isDefault: false }).where(ne(ticketTypes.id, insertedId));
    await db.update(ticketTypes).set({ isDefault: true }).where(eq(ticketTypes.id, insertedId));
  }
  return insertedId;
}

export async function updateTicketType(id: number, data: Partial<InsertTicketType>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const color = data.color && data.color.trim().length > 0 ? data.color : undefined;
  const isDefault = data.isDefault;
  await db.update(ticketTypes).set({ ...data, ...(color ? { color } : {}), updatedAt: new Date() }).where(eq(ticketTypes.id, id));
  if (isDefault) {
    await db.update(ticketTypes).set({ isDefault: false }).where(ne(ticketTypes.id, id));
    await db.update(ticketTypes).set({ isDefault: true }).where(eq(ticketTypes.id, id));
  }
}

export async function deleteTicketType(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(ticketTypes).where(eq(ticketTypes.id, id));
}

export async function listTicketCriticities() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(ticketCriticities).orderBy(ticketCriticities.name);
}

export async function createTicketCriticity(data: InsertTicketCriticity) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const color = data.color && data.color.trim().length > 0 ? data.color : await pickColor(db, ticketCriticities);
  const isDefault = !!data.isDefault;
  const [result] = await db.insert(ticketCriticities).values({ ...data, color, isDefault }).onDuplicateKeyUpdate({ set: { ...data, color, isDefault } });
  const insertedId = result.insertId;
  if (isDefault && insertedId) {
    await db.update(ticketCriticities).set({ isDefault: false }).where(ne(ticketCriticities.id, insertedId));
    await db.update(ticketCriticities).set({ isDefault: true }).where(eq(ticketCriticities.id, insertedId));
  }
  return insertedId;
}

export async function updateTicketCriticity(id: number, data: Partial<InsertTicketCriticity>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const color = data.color && data.color.trim().length > 0 ? data.color : undefined;
  const isDefault = data.isDefault;
  await db.update(ticketCriticities).set({ ...data, ...(color ? { color } : {}), updatedAt: new Date() }).where(eq(ticketCriticities.id, id));
  if (isDefault) {
    await db.update(ticketCriticities).set({ isDefault: false }).where(ne(ticketCriticities.id, id));
    await db.update(ticketCriticities).set({ isDefault: true }).where(eq(ticketCriticities.id, id));
  }
}

export async function deleteTicketCriticity(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(ticketCriticities).where(eq(ticketCriticities.id, id));
}

// ============================================================================
// COOPERADOS
// ============================================================================

export async function getAllCooperados(filters?: {
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  
  const page = Math.max(filters?.page ?? 1, 1);
  const pageSize = Math.min(Math.max(filters?.pageSize ?? DEFAULT_LIST_PAGE_SIZE, 1), MAX_LIST_PAGE_SIZE);

  let query = db.select().from(cooperados);
  
  const conditions = [];
  if (filters?.status) {
    conditions.push(eq(cooperados.status, filters.status as any));
  }
  if (filters?.search) {
    conditions.push(
      sql`(${cooperados.name} LIKE ${`%${filters.search}%`} OR ${cooperados.document} LIKE ${`%${filters.search}%`})`
    );
  }
  
  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as any;
  }
  
  return await query
    .orderBy(desc(cooperados.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

export async function getCooperadoById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(cooperados).where(eq(cooperados.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getCooperadoByPhone(phone: string) {
  const db = await getDb();
  if (!db) return undefined;

  const digits = phone.replace(/\D/g, "");
  const variants = new Set<string>();
  if (digits) variants.add(digits);
  // sem DDI
  if (DEFAULT_COUNTRY_CODE && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    variants.add(digits.slice(DEFAULT_COUNTRY_CODE.length));
  }
  // últimos 11 dígitos (ex: DDD + número)
  if (digits.length > 11) {
    variants.add(digits.slice(-11));
  }

  // Regra Brasil: se vier sem o '9' depois do DDD, gerar variante com o 9.
  // Ex.: 55 85 96297500 -> gerar 55 85 9 6297500
  // Mantemos o original para match direto (não forçar troca).
  const addNineAfterDdd = (full: string, hasDdi: boolean) => {
    const ddi = hasDdi ? DEFAULT_COUNTRY_CODE : "";
    const body = hasDdi ? full.slice(DEFAULT_COUNTRY_CODE.length) : full;
    if (body.length === 10) {
      const ddd = body.slice(0, 2);
      const rest = body.slice(2);
      variants.add(`${ddi}${ddd}9${rest}`);
    }
  };
  if (DEFAULT_COUNTRY_CODE && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    addNineAfterDdd(digits, true);
  } else {
    addNineAfterDdd(digits, false);
  }

  const variantList = Array.from(variants);
  if (variantList.length === 0) return undefined;

  // Compara por número normalizado no banco (remove +, -, espaço, parênteses).
  const phoneNormalizedExpr = sql`REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${cooperadoPhones.phone}, '+', ''), '-', ''), ' ', ''), '(', ''), ')', '')`;
  const coopWhatsExpr = sql`REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${cooperados.whatsappNumber}, '+', ''), '-', ''), ' ', ''), '(', ''), ')', '')`;
  const variantConditionsPhones =
    variantList.length === 1
      ? [sql`${phoneNormalizedExpr} = ${variantList[0]}`]
      : variantList.map((v) => sql`${phoneNormalizedExpr} = ${v}`);
  const variantConditionsCoop =
    variantList.length === 1
      ? [sql`${coopWhatsExpr} = ${variantList[0]}`]
      : variantList.map((v) => sql`${coopWhatsExpr} = ${v}`);

  const result = await db
    .select({ cooperado: cooperados })
    .from(cooperadoPhones)
    .innerJoin(cooperados, eq(cooperadoPhones.cooperadoId, cooperados.id))
    .where(
      and(
        variantConditionsPhones.length === 1 ? variantConditionsPhones[0] : or(...variantConditionsPhones),
        or(eq(cooperadoPhones.isActive, true), isNull(cooperadoPhones.isActive))
      )
    )
    .limit(1);

  if (result.length > 0) return result[0].cooperado;

  // Fallback: procurar direto no whatsappNumber do cooperado (sem depender de cooperado_phones)
  const resultCoop = await db
    .select()
    .from(cooperados)
    .where(variantConditionsCoop.length === 1 ? variantConditionsCoop[0] : or(...variantConditionsCoop))
    .limit(1);

  return resultCoop.length > 0 ? resultCoop[0] : undefined;
}

export async function findOpenTicketByPhone(phone: string) {
  const db = await getDb();
  if (!db) return null;

  const digits = phone.replace(/\D/g, "");
  const variants = new Set<string>();
  if (digits) variants.add(digits);
  if (DEFAULT_COUNTRY_CODE && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    variants.add(digits.slice(DEFAULT_COUNTRY_CODE.length));
  }
  if (digits.length > 11) {
    variants.add(digits.slice(-11));
  }
  // variante com 9 após DDD
  const addNineAfterDdd = (full: string, hasDdi: boolean) => {
    const ddi = hasDdi ? DEFAULT_COUNTRY_CODE : "";
    const body = hasDdi ? full.slice(DEFAULT_COUNTRY_CODE.length) : full;
    if (body.length === 10) {
      const ddd = body.slice(0, 2);
      const rest = body.slice(2);
      variants.add(`${ddi}${ddd}9${rest}`);
    }
  };
  if (DEFAULT_COUNTRY_CODE && digits.startsWith(DEFAULT_COUNTRY_CODE)) {
    addNineAfterDdd(digits, true);
  } else {
    addNineAfterDdd(digits, false);
  }

  const variantList = Array.from(variants);
  if (variantList.length === 0) return null;

  const phoneNormalizedExpr = sql`REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${cooperadoPhones.phone}, '+', ''), '-', ''), ' ', ''), '(', ''), ')', '')`;
  const variantConditions =
    variantList.length === 1
      ? [sql`${phoneNormalizedExpr} = ${variantList[0]}`]
      : variantList.map((v) => sql`${phoneNormalizedExpr} = ${v}`);

  const statusOpen = [
    "aberto",
    "em_andamento",
    "aguardando_cooperado",
    "aguardando_departamento",
    "resolvido",
  ] as const;
  const descriptionMatches = variantList.map(
    (v) =>
      or(
        like(tickets.description, `%tel:${v}%`),
        like(tickets.description, `%wa_id:${v}%`),
        like(tickets.description, `%display:${v}%`)
      )
  );

  const res = await db
    .select({ ticket: tickets })
    .from(tickets)
    .leftJoin(
      cooperadoPhones,
      and(
        eq(cooperadoPhones.cooperadoId, tickets.cooperadoId),
        or(eq(cooperadoPhones.isActive, true), isNull(cooperadoPhones.isActive))
      )
    )
    .where(
      and(
        inArray(tickets.status, statusOpen),
        or(
          variantConditions.length === 1 ? variantConditions[0] : or(...variantConditions),
          descriptionMatches.length === 1 ? descriptionMatches[0] : or(...descriptionMatches)
        )
      )
    )
    .orderBy(desc(tickets.updatedAt))
    .limit(1);

  return res.length > 0 ? res[0].ticket : null;
}

export async function createCooperado(cooperado: InsertCooperado) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(cooperados).values(cooperado);
  return result[0].insertId;
}

export async function updateCooperado(id: number, data: Partial<InsertCooperado>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(cooperados).set(data).where(eq(cooperados.id, id));
}

export async function deleteCooperado(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.delete(cooperados).where(eq(cooperados.id, id));
}

// ============================================================================
// TELEFONES DE COOPERADOS
// ============================================================================

export async function getCooperadoPhones(cooperadoId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(cooperadoPhones)
    .where(eq(cooperadoPhones.cooperadoId, cooperadoId))
    .orderBy(desc(cooperadoPhones.createdAt));
}

export async function addCooperadoPhone(phone: InsertCooperadoPhone) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(cooperadoPhones).values(phone);
  return result[0].insertId;
}

export async function updateCooperadoPhone(id: number, data: Partial<InsertCooperadoPhone>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(cooperadoPhones).set(data).where(eq(cooperadoPhones.id, id));
}

// ============================================================================
// DADOS BANCÁRIOS
// ============================================================================

export async function getCooperadoBankData(cooperadoId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(cooperadoBankData)
    .where(eq(cooperadoBankData.cooperadoId, cooperadoId))
    .limit(1);
  
  return result.length > 0 ? result[0] : undefined;
}

export async function upsertCooperadoBankData(data: InsertCooperadoBankData) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const existing = await getCooperadoBankData(data.cooperadoId);
  
  if (existing) {
    await db.update(cooperadoBankData).set(data).where(eq(cooperadoBankData.id, existing.id));
    return existing.id;
  } else {
    const result = await db.insert(cooperadoBankData).values(data);
    return result[0].insertId;
  }
}

// ============================================================================
// CONTRATOS
// ============================================================================

export async function getAllContracts(filters?: {
  status?: string;
  cooperadoId?: number;
  page?: number;
  pageSize?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  
  const page = Math.max(filters?.page ?? 1, 1);
  const pageSize = Math.min(Math.max(filters?.pageSize ?? DEFAULT_LIST_PAGE_SIZE, 1), MAX_LIST_PAGE_SIZE);

  let query = db
    .select({
      ...contracts,
      coordinatorName: cooperados.name,
    })
    .from(contracts)
    .leftJoin(cooperados, eq(contracts.coordinatorCooperadoId, cooperados.id));
  
  const conditions = [];
  if (filters?.status) {
    conditions.push(eq(contracts.status, filters.status as any));
  }
  if (filters?.cooperadoId) {
    conditions.push(eq(contracts.cooperadoId, filters.cooperadoId));
  }
  
  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as any;
  }
  
  return await query
    .orderBy(desc(contracts.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

export async function getContractById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db
    .select({
      ...contracts,
      coordinatorName: cooperados.name,
    })
    .from(contracts)
    .leftJoin(cooperados, eq(contracts.coordinatorCooperadoId, cooperados.id))
    .where(eq(contracts.id, id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getSpecialContract() {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db
    .select({
      ...contracts,
      coordinatorName: cooperados.name,
    })
    .from(contracts)
    .leftJoin(cooperados, eq(contracts.coordinatorCooperadoId, cooperados.id))
    .where(eq(contracts.isSpecial, true))
    .limit(1);
  
  return result.length > 0 ? result[0] : undefined;
}

export async function createContract(contract: InsertContract) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  // Importar funções de geração de ID
  const { generateContractId, extractSequentialFromContractId } = await import('../shared/ufCodes');
  
  // Buscar o último contrato da mesma UF para gerar o próximo sequencial
  const existingContractsFromState = await db.select()
    .from(contracts)
    .where(eq(contracts.state, contract.state))
    .orderBy(desc(contracts.id));
  
  let nextSequential = 1;
  if (existingContractsFromState.length > 0) {
    try {
      const lastSequential = extractSequentialFromContractId(existingContractsFromState[0].id);
      nextSequential = lastSequential + 1;
    } catch {
      // Se não conseguir extrair, começa do 1
      nextSequential = 1;
    }
  }
  
  // Gerar ID personalizado e verificar se já existe (loop até encontrar ID disponível)
  let customId: number;
  let attempts = 0;
  const maxAttempts = 999; // Máximo de contratos por UF
  
  while (attempts < maxAttempts) {
    customId = generateContractId(contract.state, nextSequential);
    
    // Verificar se o ID já existe
    const existing = await db.select()
      .from(contracts)
      .where(eq(contracts.id, customId))
      .limit(1);
    
    if (existing.length === 0) {
      // ID disponível, pode inserir
      break;
    }
    
    // ID já existe, incrementar e tentar novamente
    nextSequential++;
    attempts++;
  }
  
  if (attempts >= maxAttempts) {
    throw new Error(`Não foi possível gerar um ID único para o estado ${contract.state}. Limite de contratos atingido.`);
  }
  
  // Inserir com ID personalizado
  await db.insert(contracts).values({
    ...contract,
    id: customId!,
  });
  
  return customId!;
}

export async function updateContract(id: number, data: Partial<InsertContract>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(contracts).set(data).where(eq(contracts.id, id));
}

export async function deleteContract(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  // Verificar se é contrato especial
  const contract = await db.select().from(contracts).where(eq(contracts.id, id)).limit(1);
  if (contract.length > 0 && contract[0].isSpecial) {
    throw new Error("Não é possível excluir contrato especial");
  }
  
  await db.delete(contracts).where(eq(contracts.id, id));
}

// ============================================================================
// MOTIVOS DE ATENDIMENTO
// ============================================================================

function generateAcronym(name?: string | null) {
  if (!name) return null;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    const word = parts[0];
    return word.slice(0, 4).toUpperCase();
  }
  const initials = parts.map((p) => p[0]?.toUpperCase()).join("");
  return initials.slice(0, 6);
}

export async function getAllAttendanceReasons() {
  const db = await getDb();
  if (!db) return [];
  
  const rows = await db
    .select({
      reason: attendanceReasons,
      slaMinutes: attendanceReasons.slaHours,
      departmentName: departments.name,
    })
    .from(attendanceReasons)
    .leftJoin(departments, eq(departments.id, attendanceReasons.departmentId))
    .orderBy(attendanceReasons.name);

  return rows.map((r) => ({
    ...r.reason,
    slaMinutes: r.slaMinutes,
    departmentName: r.departmentName,
  }));
}

export async function getAttendanceReasonById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db
    .select({
      reason: attendanceReasons,
      slaMinutes: attendanceReasons.slaHours,
      departmentName: departments.name,
    })
    .from(attendanceReasons)
    .leftJoin(departments, eq(departments.id, attendanceReasons.departmentId))
    .where(eq(attendanceReasons.id, id))
    .limit(1);

  const row = result[0];
  if (!row) return undefined;
  return {
    ...row.reason,
    slaMinutes: row.slaMinutes,
    departmentName: row.departmentName,
  };
}

export async function createAttendanceReason(reason: InsertAttendanceReason) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const color =
    reason.color && reason.color.trim().length > 0
      ? reason.color
      : await pickColor(db, attendanceReasons, "#2563eb");

  const acronym = reason.acronym && reason.acronym.trim().length > 0
    ? reason.acronym.trim().toUpperCase()
    : generateAcronym(reason.name);

  const payload: InsertAttendanceReason = {
    ...reason,
    acronym,
    color,
    // slaHours armazena minutos (por compatibilidade). Se vier slaHours, usar; senão slaMinutes? handled na camada de rota.
  };
  
  const result = await db.insert(attendanceReasons).values(payload);
  return result[0].insertId;
}

export async function updateAttendanceReason(id: number, data: Partial<InsertAttendanceReason>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await getAttendanceReasonById(id);
  if (!existing) throw new Error("Motivo não encontrado");

  const color =
    data.color === undefined
      ? existing.color
      : data.color && data.color.trim().length > 0
        ? data.color
        : await pickColor(db, attendanceReasons, "#2563eb");

  const acronym =
    data.acronym === undefined
      ? existing.acronym
      : data.acronym && data.acronym.trim().length > 0
        ? data.acronym.trim().toUpperCase()
        : generateAcronym(data.name ?? existing.name);

  const payload: Partial<InsertAttendanceReason> = {
    ...data,
    acronym,
    color,
  };
  
  await db.update(attendanceReasons).set(payload).where(eq(attendanceReasons.id, id));
}

export async function deleteAttendanceReason(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(attendanceReasons).set({ isActive: false }).where(eq(attendanceReasons.id, id));
}

// ============================================================================
// TICKETS
// ============================================================================

export async function getAllTickets(filters?: {
  status?: string;
  departmentId?: number;
  assignedTo?: number;
  cooperadoId?: number;
  page?: number;
  pageSize?: number;
  onlyOpen?: boolean;
}) {
  const db = await getDb();
  if (!db) return [];
  
  const page = Math.max(filters?.page ?? 1, 1);
  const pageSize = Math.min(Math.max(filters?.pageSize ?? DEFAULT_LIST_PAGE_SIZE, 1), MAX_LIST_PAGE_SIZE);

  let query = db
    .select({
      ticket: tickets,
      cooperadoName: cooperados.name,
      cooperadoWhatsApp: cooperados.whatsappNumber,
      cooperadoPhonePreferred: sql<string | null>`COALESCE(${cooperadoPhones.phone}, ${cooperados.whatsappNumber})`,
      contractName: contracts.name,
    })
    .from(tickets)
    .leftJoin(contracts, eq(contracts.id, tickets.contractId))
    .leftJoin(cooperados, eq(cooperados.id, tickets.cooperadoId))
    .leftJoin(
      cooperadoPhones,
      and(
        eq(cooperadoPhones.cooperadoId, tickets.cooperadoId),
        eq(cooperadoPhones.isActive, true)
      )
    );
  
  const conditions = [];
  if (filters?.status) {
    conditions.push(eq(tickets.status, filters.status as any));
  }
  if (filters?.onlyOpen) {
    const openStatuses = [
      "aberto",
      "em_andamento",
      "aguardando_cooperado",
      "aguardando_departamento",
      "resolvido",
    ] as const;
    conditions.push(inArray(tickets.status, openStatuses));
  }
  if (filters?.departmentId) {
    conditions.push(eq(tickets.currentDepartmentId, filters.departmentId));
  }
  if (filters?.assignedTo) {
    conditions.push(eq(tickets.assignedTo, filters.assignedTo));
  }
  if (filters?.cooperadoId) {
    conditions.push(eq(tickets.cooperadoId, filters.cooperadoId));
  }
  
  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as any;
  }
  
  const rows = await query
    .orderBy(desc(tickets.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return rows.map((r: any) => ({
    ...r.ticket,
    cooperadoName: r.cooperadoName,
    cooperadoWhatsApp: r.cooperadoWhatsApp,
    cooperadoPhonePreferred: r.cooperadoPhonePreferred,
    contractName: r.contractName,
  }));
}

export async function getTicketById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getTicketByProtocol(protocol: string) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(tickets).where(eq(tickets.protocol, protocol)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createTicket(ticket: InsertTicket) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const now = new Date();

  // Calcular SLA deadline se reasonId fornecido
  let slaDeadline = null;
  if (ticket.reasonId) {
    const reason = await getAttendanceReasonById(ticket.reasonId);
    if (reason) {
      slaDeadline = new Date(now.getTime() + reason.slaHours * 60 * 60 * 1000);
    }
  }

  // Tentar gerar protocolo único com algumas tentativas para evitar colisão
  let lastError: unknown = null;
  for (let attempt = 0; attempt < TICKET_PROTOCOL_MAX_RETRIES; attempt++) {
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
    const protocol = `${dateStr}-${randomSuffix}`;

    try {
      const result = await db.insert(tickets).values({
        ...ticket,
        protocol,
        slaDeadline,
        lastInteractionAt: now,
        openedAt: now,
      });
      return { id: result[0].insertId, protocol };
    } catch (error: any) {
      lastError = error;
      // Se for colisão de unique, tentar novamente; caso contrário, lançar
      const isDuplicate =
        typeof error?.message === "string" &&
        (error.message.includes("Duplicate") || error.message.includes("unique"));
      if (!isDuplicate || attempt === TICKET_PROTOCOL_MAX_RETRIES - 1) {
        throw error;
      }
    }
  }

  throw lastError ?? new Error("Falha ao gerar protocolo de ticket");
}

export async function updateTicket(id: number, data: Partial<InsertTicket>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(tickets).set(data).where(eq(tickets.id, id));
}

export async function updateTicketInteraction(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(tickets).set({ lastInteractionAt: new Date() }).where(eq(tickets.id, id));
}

// ============================================================================
// MENSAGENS DE TICKETS
// ============================================================================

export async function getTicketMessages(ticketId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(ticketMessages)
    .where(eq(ticketMessages.ticketId, ticketId))
    .orderBy(ticketMessages.createdAt)
    .limit(MAX_LIST_PAGE_SIZE);
}

export async function createTicketMessage(message: InsertTicketMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(ticketMessages).values(message);
  
  // Atualizar lastInteractionAt do ticket se mensagem for do cooperado
  if (message.senderType === 'cooperado') {
    await updateTicketInteraction(message.ticketId);
  }
  
  return result[0].insertId;
}

// ============================================================================
// HISTÓRICO DE TICKETS
// ============================================================================

export async function getTicketHistory(ticketId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(ticketHistory)
    .where(eq(ticketHistory.ticketId, ticketId))
    .orderBy(desc(ticketHistory.createdAt));
}

export async function createTicketHistory(history: InsertTicketHistory) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(ticketHistory).values(history);
  return result[0].insertId;
}

// ============================================================================
// CONTROLE DE TEMPO
// ============================================================================

export async function getTicketTimeTracking(ticketId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(ticketTimeTracking)
    .where(eq(ticketTimeTracking.ticketId, ticketId))
    .orderBy(ticketTimeTracking.startedAt);
}

export async function startTimeTracking(tracking: InsertTicketTimeTracking) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(ticketTimeTracking).values({
    ...tracking,
    startedAt: new Date(),
    totalSeconds: 0,
  });
  
  return result[0].insertId;
}

export async function pauseTimeTracking(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const tracking = await db.select().from(ticketTimeTracking)
    .where(eq(ticketTimeTracking.id, id))
    .limit(1);
  
  if (tracking.length === 0) return;
  
  const record = tracking[0];
  const now = new Date();
  const elapsed = Math.floor((now.getTime() - new Date(record.startedAt).getTime()) / 1000);
  
  await db.update(ticketTimeTracking).set({
    pausedAt: now,
    totalSeconds: record.totalSeconds + elapsed,
  }).where(eq(ticketTimeTracking.id, id));
}

export async function resumeTimeTracking(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(ticketTimeTracking).set({
    resumedAt: new Date(),
    pausedAt: null,
  }).where(eq(ticketTimeTracking.id, id));
}

export async function finishTimeTracking(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const tracking = await db.select().from(ticketTimeTracking)
    .where(eq(ticketTimeTracking.id, id))
    .limit(1);
  
  if (tracking.length === 0) return;
  
  const record = tracking[0];
  const now = new Date();
  const startTime = record.resumedAt || record.startedAt;
  const elapsed = Math.floor((now.getTime() - new Date(startTime).getTime()) / 1000);
  
  await db.update(ticketTimeTracking).set({
    finishedAt: now,
    totalSeconds: record.totalSeconds + elapsed,
  }).where(eq(ticketTimeTracking.id, id));
}


// ==================== IMPORTAÇÃO EM MASSA ====================

/**
 * Importar cooperados em massa
 */
export async function bulkImportCooperados(
  data: Array<{
    registrationNumber: string;
    name: string;
    document: string;
    email?: string;
    phone?: string;
    birthDate?: Date;
    admissionDate?: Date;
    position?: string;
    status: "ativo" | "inativo" | "sem_producao";
    contractId?: number;
  }>
) {
  const dbClient = await getDb();
  if (!dbClient) throw new Error("Database not available");

  const results = {
    success: 0,
    errors: [] as Array<{ row: number; error: string; data: any }>,
    aborted: false,
    message: "",
  };

  await dbClient.transaction(async tx => {
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (!row) continue;

      try {
        // Validar campos obrigatórios
        if (!row.registrationNumber || !row.name || !row.document) {
          results.errors.push({
            row: i + 1,
            error: "Campos obrigatórios faltando (matrícula, nome ou documento)",
            data: row,
          });
          continue;
        }

        // Deduplicar por matrícula ou documento
        const duplicate = await tx
          .select({ id: cooperados.id })
          .from(cooperados)
          .where(
            or(
              eq(cooperados.registrationNumber, Number(row.registrationNumber)),
              eq(cooperados.document, row.document)
            )
          )
          .limit(1);

        if (duplicate.length > 0) {
          results.errors.push({
            row: i + 1,
            error: "Registro duplicado (matrícula ou documento já existente)",
            data: row,
          });
          continue;
        }

        const [result] = await tx.insert(cooperados).values({
          registrationNumber: row.registrationNumber,
          name: row.name,
          document: row.document,
          email: row.email || null,
          birthDate: row.birthDate || null,
          admissionDate: row.admissionDate || null,
          position: row.position || null,
          status: row.status || "ativo",
          contractId: row.contractId || null,
        });

        // Se tem telefone, inserir também
        if (row.phone && result?.insertId) {
          const cooperadoId = Number(result.insertId);
          await tx.insert(cooperadoPhones).values({
            cooperadoId,
            phone: row.phone,
            phoneType: "principal",
            isActive: true,
          });
        }

        results.success++;
      } catch (error: any) {
        results.errors.push({
          row: i + 1,
          error: error?.message || "Erro desconhecido",
          data: row,
        });
      }

      // Abort threshold: rollback se mais de 5% falharem
      const failureRate = results.errors.length / (i + 1);
      if (failureRate > IMPORT_FAILURE_THRESHOLD) {
        results.aborted = true;
        results.message =
          "Importação abortada: mais de 5% das linhas falharam. Nenhum registro foi persistido.";
        throw new Error("IMPORT_ABORTED_THRESHOLD");
      }
    }
  }).catch(err => {
    if (err?.message !== "IMPORT_ABORTED_THRESHOLD") {
      results.aborted = true;
      results.message =
        "Importação abortada por erro inesperado. Nenhum registro foi persistido.";
    }
  });

  return results;
}

/**
 * Importar contratos em massa
 */
export async function bulkImportContracts(
  data: Array<{
    name: string;
    status: "ativo" | "inativo";
    validityDate?: Date;
  }>
) {
  const dbClient = await getDb();
  if (!dbClient) throw new Error("Database not available");

  const results = {
    success: 0,
    errors: [] as Array<{ row: number; error: string; data: any }>,
    aborted: false,
    message: "",
  };

  await dbClient.transaction(async tx => {
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (!row) continue;

      try {
        if (!row.name) {
          results.errors.push({
            row: i + 1,
            error: "Nome do contrato é obrigatório",
            data: row,
          });
          continue;
        }

        await tx.insert(contracts).values({
          name: row.name,
          status: row.status || "ativo",
          validityDate: row.validityDate || null,
          isSpecial: false,
        });

        results.success++;
      } catch (error: any) {
        results.errors.push({
          row: i + 1,
          error: error?.message || "Erro desconhecido",
          data: row,
        });
      }

      const failureRate = results.errors.length / (i + 1);
      if (failureRate > IMPORT_FAILURE_THRESHOLD) {
        results.aborted = true;
        results.message =
          "Importação abortada: mais de 5% das linhas falharam. Nenhum registro foi persistido.";
        throw new Error("IMPORT_ABORTED_THRESHOLD");
      }
    }
  }).catch(err => {
    if (err?.message !== "IMPORT_ABORTED_THRESHOLD") {
      results.aborted = true;
      results.message =
        "Importação abortada por erro inesperado. Nenhum registro foi persistido.";
    }
  });

  return results;
}

// ============================================================================
// EMAIL SETUP
// ============================================================================

const DEFAULT_EMAIL_TEST_LOG_LIMIT = 20;

export async function listEmailAccounts() {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(emailAccounts)
    .orderBy(desc(emailAccounts.isDefault), desc(emailAccounts.updatedAt));
}

export async function getEmailAccountById(id: number): Promise<EmailAccount | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(emailAccounts).where(eq(emailAccounts.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

async function clearDefaultEmailAccounts(db: DatabaseInstance, exceptId?: number) {
  const query = db.update(emailAccounts).set({ isDefault: false });
  if (exceptId) {
    await query.where(ne(emailAccounts.id, exceptId));
  } else {
    await query;
  }
}

export async function createEmailAccount(data: InsertEmailAccount) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertEmailAccount = {
    ...data,
    name: normalizeText(data.name),
    email: normalizeText(data.email),
    fromAddress: data.fromAddress ? normalizeText(data.fromAddress) : data.email,
    replyTo: data.replyTo ? normalizeText(data.replyTo) : null,
    signature: data.signature ?? null,
    status: data.status ?? "inactive",
    isDefault: data.isDefault ?? false,
    defaultContractId: data.defaultContractId ?? null,
  };

  const [result] = await db.insert(emailAccounts).values(payload);
  const id = Number(result.insertId);

  if (payload.isDefault) {
    await clearDefaultEmailAccounts(db, id);
    await db.update(emailAccounts).set({ isDefault: true }).where(eq(emailAccounts.id, id));
  }

  return id;
}

export async function updateEmailAccount(id: number, data: Partial<InsertEmailAccount>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const normalized: Partial<InsertEmailAccount> = {
    ...data,
    ...(data.name && { name: normalizeText(data.name) }),
    ...(data.email && { email: normalizeText(data.email) }),
    ...(data.fromAddress && { fromAddress: normalizeText(data.fromAddress) }),
    ...(data.replyTo !== undefined && {
      replyTo: data.replyTo ? normalizeText(data.replyTo) : null,
    }),
    ...(data.defaultContractId !== undefined && { defaultContractId: data.defaultContractId ?? null }),
  };

  await db.update(emailAccounts).set(normalized).where(eq(emailAccounts.id, id));

  if (data.isDefault) {
    await clearDefaultEmailAccounts(db, id);
    await db.update(emailAccounts).set({ isDefault: true }).where(eq(emailAccounts.id, id));
  }
}

export async function setDefaultEmailAccount(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await clearDefaultEmailAccounts(db, id);
  await db.update(emailAccounts).set({ isDefault: true }).where(eq(emailAccounts.id, id));
}

export async function upsertEmailCredential(data: InsertEmailCredential) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await db
    .select()
    .from(emailCredentials)
    .where(and(eq(emailCredentials.accountId, data.accountId), eq(emailCredentials.protocol, data.protocol)))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(emailCredentials)
      .set({
        host: data.host,
        port: data.port,
        secure: data.secure,
        authType: data.authType,
        username: data.username,
        passwordEncrypted: data.passwordEncrypted ?? null,
        oauthRefreshTokenEncrypted: data.oauthRefreshTokenEncrypted ?? null,
        oauthAccessTokenEncrypted: data.oauthAccessTokenEncrypted ?? null,
        lastValidatedAt: data.lastValidatedAt ?? null,
        updatedAt: new Date(),
      })
      .where(eq(emailCredentials.id, existing[0].id));
    return existing[0].id;
  }

  const [result] = await db.insert(emailCredentials).values(data);
  return Number(result.insertId);
}

export async function addEmailTestLog(data: InsertEmailTestLog) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const [result] = await db.insert(emailTestLogs).values({
    ...data,
    message: data.message ?? null,
    details: data.details ?? null,
  });
  return Number(result.insertId);
}

export async function getRecentEmailTestLogs(accountId: number, limit = DEFAULT_EMAIL_TEST_LOG_LIMIT) {
  const db = await getDb();
  if (!db) return [];

  const safeLimit = Math.max(1, Math.min(limit, 100));
  return await db
    .select()
    .from(emailTestLogs)
    .where(eq(emailTestLogs.accountId, accountId))
    .orderBy(desc(emailTestLogs.createdAt))
    .limit(safeLimit);
}

export async function recordEmailEvent(data: InsertEmailEvent) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const [result] = await db.insert(emailEvents).values(data);
  return Number(result.insertId);
}

export async function addEmailAttachment(data: InsertEmailAttachment) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const [result] = await db.insert(emailAttachments).values(data);
  return Number(result.insertId);
}

export async function getEmailCredential(accountId: number, protocol: "smtp" | "imap" | "pop3"): Promise<EmailCredential | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(emailCredentials)
    .where(and(eq(emailCredentials.accountId, accountId), eq(emailCredentials.protocol, protocol)))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function markEmailCredentialValidated(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(emailCredentials).set({ lastValidatedAt: new Date() }).where(eq(emailCredentials.id, id));
}

export async function updateEmailAccountStatus(id: number, status: "inactive" | "testing" | "active" | "error") {
  const db = await getDb();
  if (!db) return;
  await db.update(emailAccounts).set({ status, updatedAt: new Date() }).where(eq(emailAccounts.id, id));
}

export async function getDefaultEmailAccount(): Promise<EmailAccount | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(emailAccounts)
    .where(eq(emailAccounts.isDefault, true))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getEmailEventByMessageId(messageId: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(emailEvents)
    .where(eq(emailEvents.messageId, messageId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function setEmailEventTicket(eventId: number, ticketId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(emailEvents)
    .set({ ticketId, status: "received" as any, updatedAt: new Date() } as any)
    .where(eq(emailEvents.id, eventId));
}

// Nota: Importação de usuários não é suportada via CSV
// Os usuários são criados automaticamente no primeiro login via Manus OAuth
// Apenas cooperados e contratos podem ser importados em massa

// ==================== Quick Messages ====================

export async function getQuickMessages() {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(quickMessages).where(eq(quickMessages.active, true));
}

export async function createQuickMessage(data: InsertQuickMessage) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(quickMessages).values(data);
}

export async function updateQuickMessage(id: number, data: Partial<InsertQuickMessage>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(quickMessages).set(data).where(eq(quickMessages.id, id));
}

export async function deleteQuickMessage(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.delete(quickMessages).where(eq(quickMessages.id, id));
}

export async function deleteTicket(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(tickets).where(eq(tickets.id, id));
}

// ==================== SEEDING AUTOMÁTICO ====================

const INITIAL_STATUSES = [
  { name: "aberto", slaMinutes: 120, color: "#ef4444" }, // Vermelho
  { name: "em_andamento", slaMinutes: 240, color: "#3b82f6" }, // Azul
  { name: "aguardando_cooperado", slaMinutes: 1440, color: "#f97316" }, // Laranja
  { name: "aguardando_departamento", slaMinutes: 1440, color: "#8b5cf6" }, // Roxo
  { name: "resolvido", slaMinutes: 0, color: "#22c55e" }, // Verde
  { name: "fechado", slaMinutes: 0, color: "#64748b" }, // Cinza
  { name: "fechado_sem_interacao", slaMinutes: 0, color: "#94a3b8" } // Cinza claro
];

export async function ensureTicketStatusesSeeded() {
  const db = await getDb();
  if (!db) return;

  try {
    const count = await db.select({ count: sql<number>`count(*)` }).from(ticketStatuses);
    if (count[0].count === 0) {
      logger.info("[Database] Seeding initial ticket statuses...");
      for (const status of INITIAL_STATUSES) {
        await db.insert(ticketStatuses).values({
          ...status,
          isActive: true
        });
      }
      logger.info("[Database] Ticket statuses seeded successfully.");
    }
  } catch (error) {
    logger.error("[Database] Failed to seed ticket statuses", { error });
  }
}

/**
 * Garante que o profile type SuperAdmin existe
 */
async function ensureSuperAdminProfileType(): Promise<void> {
  const db = await getDb();
  if (!db) return;

  try {
    const existing = await db
      .select()
      .from(userProfileTypes)
      .where(eq(userProfileTypes.role, "SuperAdmin"))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(userProfileTypes).values({
        name: "Super Administrador",
        description: "Perfil com acesso total e irrestrito ao sistema",
        role: "SuperAdmin",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      logger.info("✅ Profile type SuperAdmin criado com sucesso");
    }
  } catch (error) {
    logger.warn("⚠️ Erro ao criar profile type SuperAdmin:", error);
  }
}

/**
 * Promove usuário para SuperAdmin automaticamente
 */
async function promoteSuperAdminUser(): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const SUPERADMIN_EMAIL = "ricardo.palacio@coopedu.com.br";

  try {
    // 1. Buscar usuário
    const user = await getUserByEmail(SUPERADMIN_EMAIL);
    if (!user) {
      logger.warn(`⚠️ Usuário ${SUPERADMIN_EMAIL} não encontrado para promoção`);
      return;
    }

    // 2. Buscar profile type SuperAdmin
    const [superAdminProfileType] = await db
      .select()
      .from(userProfileTypes)
      .where(eq(userProfileTypes.role, "SuperAdmin"))
      .limit(1);

    if (!superAdminProfileType) {
      logger.warn("⚠️ Profile type SuperAdmin não encontrado");
      return;
    }

    // 3. Atualizar role do usuário
    await db
      .update(users)
      .set({ role: "SuperAdmin", updatedAt: new Date() })
      .where(eq(users.id, user.id));

    // 4. Atualizar profile do usuário
    await db
      .update(profiles)
      .set({ 
        profileTypeId: superAdminProfileType.id,
        updatedAt: new Date() 
      })
      .where(eq(profiles.userId, user.id));

    logger.info(`✅ Usuário ${SUPERADMIN_EMAIL} promovido para SuperAdmin com sucesso`);
  } catch (error) {
    logger.warn(`⚠️ Erro ao promover usuário para SuperAdmin:`, error);
  }
}
