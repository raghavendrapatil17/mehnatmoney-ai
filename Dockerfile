# One-command demo: docker compose up --build, then open http://localhost:8080 and choose "Continue to demo".
# No secret keys are needed. To use a saved diary, pass VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY as build args.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
RUN npm ci --ignore-scripts
COPY . .
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_PUBLISHABLE_KEY=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY
RUN npx vite build

FROM node:24-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
RUN npm install --no-save --no-package-lock serve@14
EXPOSE 8080
CMD ["npx", "serve", "-s", "dist", "-l", "8080"]
