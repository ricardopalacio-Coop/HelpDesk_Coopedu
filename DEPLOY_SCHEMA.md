# Como Aplicar Schema em Produção (Zeabur)

## Método 1: Script Automatizado (Recomendado)

### Passo 1: Configurar Connection String

Obtenha a connection string do MySQL no Dashboard do Zeabur:

**Formato:**

```
mysql://USERNAME:PASSWORD@HOST:PORT/DATABASE
```

**Exemplo:**

```
mysql://root:abc123xyz@mysql-service.zeabur.app:3306/helpdesk_db
```

### Passo 2: Configurar Variável de Ambiente

**Windows (PowerShell):**

```powershell
$env:PRODUCTION_DATABASE_URL = "mysql://user:password@host:port/database"
```

**Windows (CMD):**

```cmd
set PRODUCTION_DATABASE_URL=mysql://user:password@host:port/database
```

**Linux/Mac:**

```bash
export PRODUCTION_DATABASE_URL="mysql://user:password@host:port/database"
```

### Passo 3: Executar Script

**Opção A - Script .bat (Windows):**

```cmd
scripts\apply-schema-production.bat
```

**Opção B - Node.js direto:**

```bash
node scripts/apply-schema-production.mjs
```

### Passo 4: Validar

O script mostrará:

- ✅ Conexão estabelecida
- ⚙️ Comandos SQL executados
- 📋 Resultado da verificação
- 🎉 Sucesso!

---

## Método 2: Drizzle Kit (Alternativa)

Você também pode usar o Drizzle Kit apontando para produção:

### Passo 1: Criar arquivo de config temporário

```typescript
// drizzle.config.prod.ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./drizzle/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.PRODUCTION_DATABASE_URL!,
  },
});
```

### Passo 2: Executar push

```bash
PRODUCTION_DATABASE_URL="mysql://..." npx drizzle-kit push --config=drizzle.config.prod.ts
```

⚠️ **ATENÇÃO:** Sempre faça backup antes de aplicar em produção!

---

## Método 3: Manual (Via Dashboard)

Se preferir fazer manualmente:

1. Acesse Dashboard Zeabur → MySQL → Console
2. Copie conteúdo de `scripts/apply-superadmin-zeabur.sql`
3. Cole no console SQL
4. Execute

---

## Troubleshooting

### Erro: "Cannot find module 'mysql2'"

**Solução:**

```bash
npm install mysql2
```

### Erro: "Connection refused"

**Causas possíveis:**

- Host ou porta incorretos
- Firewall bloqueando conexão
- IP não está na whitelist do Zeabur

**Solução:**
Verifique no Dashboard do Zeabur se há restrições de IP.

### Erro: "Access denied"

**Causa:** Usuário/senha incorretos

**Solução:**
Copie novamente a connection string do Zeabur.

---

## Verificação Pós-Deploy

Após aplicar o schema, verifique:

```sql
-- Conecte no banco de produção e execute:
SELECT u.email, u.role, pt.name as profile_type, pt.role as profile_role
FROM users u
LEFT JOIN profiles p ON p.userId = u.id
LEFT JOIN user_profile_types pt ON pt.id = p.profileTypeId
WHERE u.email = 'ricardo.palacio@coopedu.com.br';
```

**Resultado esperado:**

```
email                          | role       | profile_type        | profile_role
-------------------------------|------------|---------------------|-------------
ricardo.palacio@coopedu.com.br | SuperAdmin | Super Administrador | SuperAdmin
```

✅ Se aparecer isso, está funcionando!
