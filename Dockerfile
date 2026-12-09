# Etapa 1: compila los archivos estáticos con Node
FROM node:24-alpine AS builder
WORKDIR /app

# Primero solo las dependencias: si no cambian, Docker reusa esta capa y no repite npm ci
COPY package*.json ./
RUN npm ci

# Después el código y la versión (cambia en cada commit, por eso va al final)
COPY . .
ARG VITE_APP_VERSION=local-dev
ENV VITE_APP_VERSION=$VITE_APP_VERSION
RUN npm run build

# Etapa 2: nginx sin privilegios, solo con los archivos compilados (variante slim: solo nginx, más liviana)
FROM nginxinc/nginx-unprivileged:1.30-alpine-slim AS runtime
# Parches de seguridad de Alpine: necesita root solo para esto, abajo vuelve a USER 101
USER root
RUN apk upgrade --no-cache
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 8080
USER 101
CMD ["nginx", "-g", "daemon off;"]
