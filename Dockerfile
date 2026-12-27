# The website with what the laser files need: Python and Inkscape. Railway finds this file by itself.
FROM node:24-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates inkscape python3 python3-numpy python3-opencv python3-contourpy python3-fonttools python3-pil \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
# Stops the build if a tool is missing or makes a wrong file
RUN python3 -B python/test_jobs.py
CMD ["npm", "start"]
