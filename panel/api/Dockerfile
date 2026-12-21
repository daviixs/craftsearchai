# Painel: API AdonisJS. Build com dependências de desenvolvimento, runtime só com as de produção.
FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json ./
RUN npm install
COPY . .
# Testes não entram na imagem: o bin/test.ts e tests/ dependem de código gerado que não existe no build.
RUN rm -rf tests bin/test.ts && node ace build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# better-sqlite3 pode compilar aqui, então este estágio também precisa das ferramentas de build.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/build ./
RUN npm install --omit=dev && mkdir -p /app/tmp
EXPOSE 3333
CMD ["node", "bin/server.js"]
