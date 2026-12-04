# syntax=docker/dockerfile:1
# =========================================================================
# 3facil SaaS - Dockerfile para Produção (Multi-Stage Node.js)
# =========================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# 1. Copia manifests e instala dependências com cache BuildKit e npm ci determinístico
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# 2. Copia código fonte e compila frontend (Vite) + backend (esbuild bundle)
COPY . .
RUN npm run build

# =========================================================================
# Imagem Final de Execução (Node.js Leve e Otimizado)
# =========================================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Identificação da versão/commit publicado (recebido no momento do build)
ARG GIT_COMMIT=unknown
ARG GIT_REPO=site3facil-a11y/3facil1
ARG BUILD_DATE=unknown

# Variáveis de ambiente padrão para produção
ENV NODE_ENV=production
ENV PORT=3000

# 1. Copia manifests e instala apenas dependências de runtime com npm ci --omit=dev
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# 2. Copia os arquivos compilados e estrutura de persistência
COPY --from=builder /app/dist ./dist

# Cria diretórios de armazenamento e uploads seguros com permissões corretas
RUN mkdir -p /app/database_storage /app/uploads_imoveis /app/uploads && chmod -R 755 /app/database_storage /app/uploads_imoveis /app/uploads

# Grava a versão publicada (commit + repositório) para o painel "Status do Sistema" exibir de forma honesta
RUN printf '{"commit":"%s","repo":"%s","buildDate":"%s"}' "$GIT_COMMIT" "$GIT_REPO" "$BUILD_DATE" > /app/version.json

# Porta padrão de escuta
EXPOSE 3000

# Execução do servidor compilado CommonJS
CMD ["node", "dist/server.cjs"]
