-- ============================================================================
-- SCRIPT DE MIGRAÇÃO: Adicionar role SuperAdmin ao Sistema
-- Ambiente: Zeabur (Produção)
-- Data: 2025-12-19
-- ============================================================================

-- IMPORTANTE: Este script modifica enums em MySQL, o que pode exigir
-- recriação de colunas. Execute em horário de baixo tráfego se possível.

-- ============================================================================
-- PASSO 1: Adicionar SuperAdmin ao enum da tabela users
-- ============================================================================

ALTER TABLE users 
MODIFY COLUMN role ENUM('user', 'admin', 'SuperAdmin', 'gerente', 'atendente') 
NOT NULL DEFAULT 'user';

-- ============================================================================
-- PASSO 2: Adicionar SuperAdmin ao enum da tabela user_profile_types
-- ============================================================================

ALTER TABLE user_profile_types 
MODIFY COLUMN role ENUM('user', 'admin', 'SuperAdmin', 'gerente', 'atendente') 
NOT NULL DEFAULT 'user';

-- ============================================================================
-- PASSO 3: Criar User Profile Type "SuperAdmin" se não existir
-- ============================================================================

INSERT INTO user_profile_types (name, description, role, createdAt, updatedAt)
SELECT 'Super Administrador', 
       'Perfil com acesso total e irrestrito ao sistema', 
       'SuperAdmin',
       NOW(),
       NOW()
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1 FROM user_profile_types WHERE role = 'SuperAdmin' LIMIT 1
);

-- ============================================================================
-- PASSO 4: Promover usuário ricardo.palacio@coopedu.com.br para SuperAdmin
-- ============================================================================

-- 4.1: Obter ID do profile type SuperAdmin
SET @superAdminProfileTypeId = (
    SELECT id FROM user_profile_types WHERE role = 'SuperAdmin' LIMIT 1
);

-- 4.2: Atualizar role do usuário na tabela users
UPDATE users
SET role = 'SuperAdmin',
    updatedAt = NOW()
WHERE email = 'ricardo.palacio@coopedu.com.br';

-- 4.3: Atualizar profile do usuário
UPDATE profiles
SET profileTypeId = @superAdminProfileTypeId,
    updatedAt = NOW()
WHERE userId = (SELECT id FROM users WHERE email = 'ricardo.palacio@coopedu.com.br' LIMIT 1);

-- ============================================================================
-- PASSO 5: Verificar resultado
-- ============================================================================

SELECT 
    u.id,
    u.email,
    u.name,
    u.role AS user_role,
    p.fullName,
    pt.name AS profile_type_name,
    pt.role AS profile_role
FROM users u
LEFT JOIN profiles p ON p.userId = u.id
LEFT JOIN user_profile_types pt ON pt.id = p.profileTypeId
WHERE u.email = 'ricardo.palacio@coopedu.com.br';

-- ============================================================================
-- RESULTADO ESPERADO:
-- ============================================================================
-- email                          | user_role  | profile_role | profile_type_name
-- -------------------------------|------------|--------------|-------------------
-- ricardo.palacio@coopedu.com.br | SuperAdmin | SuperAdmin   | Super Administrador
-- ============================================================================
