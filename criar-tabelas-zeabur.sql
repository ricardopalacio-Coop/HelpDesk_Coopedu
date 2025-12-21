-- ============================================================================
-- SCRIPT PARA CRIAR TABELAS ESSENCIAIS NO ZEABUR
-- Execute este SQL direto no Console MySQL do Zeabur
-- ============================================================================

-- 1. CRIAR TABELA: user_profile_types (PRIMEIRO - sem dependências)
CREATE TABLE IF NOT EXISTS user_profile_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  role ENUM('user','admin','SuperAdmin','gerente','atendente') NOT NULL DEFAULT 'user',
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. SEED: Profile Types Padrão
INSERT INTO user_profile_types (name, description, role) VALUES
  ('Administrador', 'Acesso total ao sistema', 'admin'),
  ('Gerente', 'Gerencia departamentos e equipes', 'gerente'),
  ('Atendente', 'Atende tickets e cooperados', 'atendente'),
  ('Usuário', 'Acesso básico', 'user');

-- 3. VERIFICAR: Profile types criados
SELECT * FROM user_profile_types;

-- 4. ATUALIZAR SEU USUÁRIO: Role na tabela users
UPDATE users 
SET role = 'admin' 
WHERE email = 'ricardo.palacio@coopedu.com.br';

-- 5. ATUALIZAR SEU PERFIL: Profile type = Administrador (ID 1)
UPDATE profiles p
INNER JOIN users u ON u.id = p.user_id
SET p.profile_type_id = 1
WHERE u.email = 'ricardo.palacio@coopedu.com.br';

-- 6. VERIFICAR RESULTADO FINAL
SELECT 
  u.id,
  u.email,
  u.role as user_role,
  p.profile_type_id,
  pt.name as profile_type_name,
  pt.role as profile_role
FROM users u
LEFT JOIN profiles p ON p.user_id = u.id
LEFT JOIN user_profile_types pt ON pt.id = p.profile_type_id
WHERE u.email = 'ricardo.palacio@coopedu.com.br';

-- ============================================================================
-- RESULTADO ESPERADO:
-- user_role: admin
-- profile_type_name: Administrador
-- profile_role: admin
-- ============================================================================

