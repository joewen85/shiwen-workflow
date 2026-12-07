FROM workflow-platform:rollback-pre-product-development-20261127
WORKDIR /app
COPY . /app/
RUN pnpm next build \
    && pnpm tsup src/server.ts --format cjs --platform node --target node20 --outDir dist --no-splitting --no-minify
