-- ============================================================================
-- SCRIPT DE CORREÇÃO: Adicionar role SuperAdmin ao Banco de Dados
-- ============================================================================

-- 1. Atualizar tabela users
ALTER TABLE users 
MODIFY COLUMN role ENUM('user', 'admin', 'SuperAdmin', 'gerente', 'atendente') 
NOT NULL DEFAULT 'user';

-- 2. Atualizar tabela user_profile_types
ALTER TABLE user_profile_types 
MODIFY COLUMN role ENUM('user', 'admin', 'SuperAdmin', 'gerente', 'atendente') 
NOT NULL DEFAULT 'user';

-- 3. Confirmar se o profile type SuperAdmin já pode ser inserido
SELECT 'ENUMs atualizados com sucesso. O sistema agora pode criar o perfil SuperAdmin.' AS status;
