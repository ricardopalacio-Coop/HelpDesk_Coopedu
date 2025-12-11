# 1. Usar uma imagem base do Node.js
FROM node:20-alpine AS base

# Definir diretório de trabalho
WORKDIR /app

# Dependências para Chromium (QR Code / puppeteer)
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Instalar pnpm
RUN npm install -g pnpm

# 2. Copiar arquivos de dependências E A PASTA PATCHES
# (Aqui estava o erro: precisávamos copiar a pasta patches antes de instalar)
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches

# Instalar dependências
RUN pnpm install

# 3. Copiar o resto do código fonte
COPY . .

# 4. Definir variáveis de ambiente para build
ENV NODE_ENV=production \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# 5. Construir o projeto
RUN pnpm build

# 6. Expor a porta 3000
EXPOSE 8080

# 7. Comando para iniciar
CMD ["pnpm", "start"]
