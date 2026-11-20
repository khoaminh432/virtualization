FROM node:20-bookworm-slim AS build

WORKDIR /app

COPY my-app/package*.json ./
RUN npm ci --include=dev --no-audit --no-fund

COPY my-app/ ./

ARG REACT_APP_API_URL=/api
ENV REACT_APP_API_URL=$REACT_APP_API_URL
RUN npm run build

FROM node:20-bookworm-slim AS development

WORKDIR /app

COPY my-app/package*.json ./
RUN npm ci --include=dev --no-audit --no-fund

ENV CHOKIDAR_USEPOLLING=true
ENV WATCHPACK_POLLING=true
ENV CI=false

EXPOSE 3000

CMD ["npm", "start"]

FROM nginx:1.27-alpine

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
COPY deploy/docker-entrypoint.sh /docker-entrypoint.sh

RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
