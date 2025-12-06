# 🏠 Plano de Implementação Local - HelpDesk Coopedu

> **Seu Projeto:** Já em produção no Zeabur (deploy automático da branch main)
> **Objetivo:** Rodar localmente para testar antes de subir para produção

---

## 📊 Situação Atual

| Item | Status | Detalhes |
|------|--------|----------|
| Produção (Zeabur) | ✅ Funcionando | Deploy automático da branch main |
| MySQL Produção | ✅ Configurado | No Zeabur |
| Supabase | ✅ Configurado | Autenticação funcionando |
| Arquivo .env | ✅ Existe | Credenciais configuradas |
| MySQL Local | ✅ Instalado | Senha root funcional |
| node_modules | ❌ Não instalado | Precisa rodar `pnpm install` |

---

## 🎯 O QUE FAZER PARA RODAR LOCAL

### Passo 1: Criar Banco de Dados Local ⬜

Você precisa criar um banco MySQL **local** para não usar o de produção.

```bash
# Conectar ao MySQL local
mysql -u root -p
```

```sql
-- Criar banco local para desenvolvimento
CREATE DATABASE helpdesk_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Verificar
SHOW DATABASES;
EXIT;
```

---

### Passo 2: Configurar .env para Local ⬜

Seu `.env` atual aponta para o banco de **produção**. Para rodar local, você tem 2 opções:

#### Opção A: Criar arquivo `.env.local` (RECOMENDADO)
Crie um arquivo `.env.local` que sobrescreve apenas o banco:

```env
# .env.local - Sobrescreve apenas para desenvolvimento local
DATABASE_URL="mysql://root:SUA_SENHA_ROOT@localhost:3306/helpdesk_local"
NODE_ENV=development
```

#### Opção B: Editar temporariamente o `.env`
Altere a linha `DATABASE_URL` no `.env` existente:

```env
# ANTES (produção):
DATABASE_URL="mysql://user:senha@servidor-zeabur:3306/helpdesk_coopedu"

# DEPOIS (local):
DATABASE_URL="mysql://root:SUA_SENHA_ROOT@localhost:3306/helpdesk_local"
```

> ⚠️ **CUIDADO:** Se usar Opção B, não faça commit! O Zeabur usa variáveis de ambiente próprias, mas é mais seguro usar `.env.local`

---

### Passo 3: Instalar Dependências ⬜

```bash
pnpm install
```

---

### Passo 4: Criar Tabelas no Banco Local ⬜

```bash
pnpm db:push
```

Isso cria todas as tabelas no seu banco `helpdesk_local`.

---

### Passo 5: Iniciar o Servidor ⬜

```bash
pnpm dev
```

Ou use o script:
```cmd
INICIAR.bat
```

---

### Passo 6: Acessar ⬜

```
http://localhost:3000
```

---

## ✅ Checklist Rápido

```
⬜ 1. mysql -u root -p → CREATE DATABASE helpdesk_local;
⬜ 2. Criar .env.local com DATABASE_URL local
⬜ 3. pnpm install
⬜ 4. pnpm db:push
⬜ 5. pnpm dev
⬜ 6. Abrir http://localhost:3000
```

---

## 🔄 Fluxo de Trabalho

```
┌─────────────────────────────────────────────────────────────┐
│                  SEU FLUXO DE TRABALHO                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   LOCALHOST                        PRODUÇÃO (Zeabur)        │
│   ─────────                        ──────────────────       │
│                                                             │
│   1. Fazer alterações              4. Push para main        │
│         ↓                                 ↓                 │
│   2. Testar local                  5. Zeabur faz deploy     │
│         ↓                                 ↓                 │
│   3. Commit quando OK              6. Produção atualizada   │
│                                                             │
│   Banco: helpdesk_local            Banco: MySQL Zeabur      │
│   Porta: 3000                      URL: seu-app.zeabur.app  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 🐛 Problemas Comuns

### MySQL não conecta
```
Error: connect ECONNREFUSED 127.0.0.1:3306
```
**Verificar se MySQL está rodando:**
```cmd
net start MySQL80
```

### Erro de autenticação MySQL
```
Access denied for user 'root'@'localhost'
```
**Verificar senha no .env.local**

### Supabase não configurado
```
❌ ERRO CRÍTICO: Credenciais do Supabase não encontradas!
```
**Seu .env já tem as credenciais, só verificar se estão corretas**

---

## 📝 Notas Importantes

1. **Seu .env atual funciona para Supabase** - não precisa mudar nada
2. **Só precisa mudar o DATABASE_URL** para apontar para o banco local
3. **O Zeabur usa variáveis próprias** - não é afetado pelo seu .env local
4. **Dados são separados** - banco local ≠ banco produção

---

## 🚀 Comandos do Projeto

| Comando | O que faz |
|---------|-----------|
| `pnpm install` | Instala dependências |
| `pnpm dev` | Inicia servidor local |
| `pnpm db:push` | Cria/atualiza tabelas no banco |
| `pnpm build` | Gera versão de produção |
| `pnpm check` | Verifica erros TypeScript |

---

**Quer que eu execute os passos agora?**
