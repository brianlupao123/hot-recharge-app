FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG EXPO_PUBLIC_API_URL=https://hot-recharge-v3-gateway.onrender.com
ARG EXPO_PUBLIC_WS_URL=wss://hot-recharge-v3-gateway.onrender.com
ARG EXPO_PUBLIC_APP_ENV=production
ENV EXPO_NO_DOTENV=1
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL}
ENV EXPO_PUBLIC_WS_URL=${EXPO_PUBLIC_WS_URL}
ENV EXPO_PUBLIC_APP_ENV=${EXPO_PUBLIC_APP_ENV}
COPY . .
RUN npm run build:web

FROM nginx:alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1
