@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ========================================
echo  HelpDesk Coopedu - Ambiente Local
echo ========================================
echo.

where node >nul 2>nul || (echo [ERRO] Node.js nao encontrado. Instale e tente de novo. & pause & exit /b 1)
where pnpm >nul 2>nul || (echo [ERRO] pnpm nao encontrado. Instale com "npm install -g pnpm". & pause & exit /b 1)

if not exist ".env" (
  if exist ".env.local" (
    echo [INFO] Copiando .env.local para .env...
    copy /Y ".env.local" ".env" >nul
  ) else (
    echo [ERRO] Crie/configure o arquivo .env.local antes de continuar.
    pause
    exit /b 1
  )
)

if not exist "node_modules" (
  echo [INFO] Instalando dependencias...
  pnpm install || goto :erro
)

echo [INFO] Aplicando migrations...
pnpm db:push || goto :erro

echo.
echo [INFO] Iniciando servidor (http://localhost:3000)...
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