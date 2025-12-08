@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo  HelpDesk Coopedu - Ambiente LOCAL
echo ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale e tente de novo.
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  echo [ERRO] pnpm nao encontrado. Instale com "npm install -g pnpm".
  pause
  exit /b 1
)

if not exist ".env.local" (
  echo [ERRO] Arquivo .env.local nao encontrado nesta pasta.
  echo Crie/configure o .env.local com a DATABASE_URL do banco LOCAL.
  pause
  exit /b 1
)

if not exist ".env" (
  echo [INFO] Criando .env a partir do .env.local ^(uso LOCAL^)...
  copy /Y ".env.local" ".env" >nul
)

findstr /B /C:"DATABASE_URL=" ".env" >nul
if errorlevel 1 (
  echo [ERRO] DATABASE_URL nao encontrada no .env.
  echo Ajuste o .env.local/.env para apontar para o banco LOCAL.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] Instalando dependencias...
  pnpm install
  if errorlevel 1 goto :erro
)

set NODE_ENV=development

echo [INFO] Aplicando migrations no banco LOCAL...
pnpm db:push
if errorlevel 1 goto :erro

echo.
echo [INFO] Iniciando servidor local (http://localhost:3000)...
pnpm dev
goto :fim

:erro
echo.
echo [ERRO] Falha em algum passo. Verifique as mensagens acima.
pause
exit /b 1

:fim
echo.
echo Servidor encerrado.
pause