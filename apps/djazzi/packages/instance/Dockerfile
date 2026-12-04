# A Djazzi instance: the headless rowboat-server behind the gate
# (architecture §3.1, roadmap phase 0). Build context = repo root:
#   fly deploy --config apps/djazzi/packages/instance/fly.toml \
#     --dockerfile apps/djazzi/packages/instance/Dockerfile .
#
# Runtime env: DJAZZI_INSTANCE_TOKEN (secret), API_URL (the control plane),
# DJAZZI_SERVER_KEY (set by the control plane on the instances it creates).

# DJAZZI(15/10/2026): REA uses its own Node 24 (including the SQLite API)
# and lockfile. Djazzi's Node 22 workspace and dependency graph stay separate.
FROM node:24.22.0-bookworm-slim@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5 AS rea
WORKDIR /opt/djazzi-rea
COPY apps/djazzi/engines/rea/package.json apps/djazzi/engines/rea/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && mkdir bin && cp /usr/local/bin/node bin/node

FROM eclipse-temurin:21-jdk-jammy@sha256:e0c60c487345d1dc9d0fc7b6f0496f3cc941e5132e09296cc17a6decc71b902b AS rea-java

FROM python:3.12-slim-bookworm AS rea-providers
COPY apps/djazzi/engines/rea/providers.json /providers.json
COPY apps/djazzi/engines/rea/install-providers.py /install-providers.py
RUN python3 /install-providers.py /providers.json /opt/djazzi-analysis

# DJAZZI(30/11/2026): games (game-mcp.ts). Godot with only the export
# templates we use (web, Windows, Linux, macOS: not 1.28 GB of them), butler
# for itch.io, earshot for sound effects, and the web engines from their
# lockfile; each one pinned by version and checksum.
FROM node:22-bookworm-slim AS game
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl unzip git python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*
ARG GODOT_VERSION=4.7.2
ARG GODOT_SHA256=cadd3204e728a35d3f13adb7fd0d7902636b79f6b95c40c265eb73b6c35329e4
ARG GODOT_TEMPLATES_SHA256=f298490b8d44d934be425a5a65a51bf15f422428b229a06a6e11d9ffea248011
ARG BUTLER_VERSION=15.32.0
ARG BUTLER_SHA256=5db7b053fc9b578b86ffaf3520a12b952eb95c9225171cc5720dfbc9fe4574b3
ARG EARSHOT_COMMIT=7a7f7c5c70d4a763a1eca4b3666af7c77e313f97
WORKDIR /tmp/game
# The butler zip keeps its files under linux-amd64/ ; -j puts butler and its 7z libraries side by side.
RUN set -eu \
 && G=https://github.com/godotengine/godot/releases/download/${GODOT_VERSION}-stable \
 && curl -fsSLo godot.zip "$G/Godot_v${GODOT_VERSION}-stable_linux.x86_64.zip" \
 && echo "${GODOT_SHA256}  godot.zip" | sha256sum -c - \
 && unzip -q godot.zip && mkdir -p /opt/djazzi-game/godot \
 && mv "Godot_v${GODOT_VERSION}-stable_linux.x86_64" /opt/djazzi-game/godot/godot && rm godot.zip \
 && curl -fsSLo templates.tpz "$G/Godot_v${GODOT_VERSION}-stable_export_templates.tpz" \
 && echo "${GODOT_TEMPLATES_SHA256}  templates.tpz" | sha256sum -c - \
 && T=/opt/djazzi-game/godot-data/godot/export_templates/${GODOT_VERSION}.stable && mkdir -p "$T" \
 && unzip -q -j templates.tpz templates/version.txt templates/icudt_godot.dat templates/web_nothreads_release.zip \
      templates/linux_release.x86_64 templates/windows_release_x86_64.exe templates/windows_release_x86_64_console.exe \
      templates/macos.zip -d "$T" \
 && rm templates.tpz \
 && curl -fsSLo butler.zip "https://github.com/itchio/butler/releases/download/v${BUTLER_VERSION}/butler-linux-amd64.zip" \
 && echo "${BUTLER_SHA256}  butler.zip" | sha256sum -c - \
 && mkdir -p /opt/djazzi-game/butler && unzip -q -j butler.zip -d /opt/djazzi-game/butler && rm butler.zip \
 && chmod +x /opt/djazzi-game/butler/butler /opt/djazzi-game/godot/godot
# earshot in its own venv, on the same Debian Python as the final image.
RUN python3 -m venv /opt/djazzi-game/earshot \
 && /opt/djazzi-game/earshot/bin/pip install --no-cache-dir "earshot @ git+https://github.com/Leonxlnx/earshot@${EARSHOT_COMMIT}" \
 && /opt/djazzi-game/earshot/bin/earshot --version
COPY apps/djazzi/engines/game/ /tmp/game/engines/
RUN cd /tmp/game/engines && npm ci --ignore-scripts --no-audit --no-fund \
 && node copy-vendor.mjs node_modules /opt/djazzi-game/vendor
# The CC0 soldiers and surfaces of the 3D action template (assets.lock): each
# file checked against its sha256, then the soldier trimmed to the animations
# the template plays (make-characters.py).
RUN set -eu; cd /tmp/game/engines; A=/tmp/game/assets; \
    grep -v '^#' assets.lock | while read -r sum url dest; do \
      [ -n "$sum" ] || continue; mkdir -p "$(dirname "$A/$dest")"; \
      curl -fsSLo "$A/$dest" "$url"; echo "$sum  $A/$dest" | sha256sum -c -; \
    done; \
    cp -r "$A/textures" /opt/djazzi-game/vendor/textures; \
    printf 'Poly Haven, CC0 1.0 (domaine public) : https://polyhaven.com/license\n' > /opt/djazzi-game/vendor/textures/LICENSE.txt; \
    unzip -q -j "$A/ual.zip" '*/Godot/AnimationLibrary_Godot_Standard.glb' -d "$A"; \
    python3 -I make-characters.py "$A/AnimationLibrary_Godot_Standard.glb" /opt/djazzi-game/vendor/characters; \
    mkdir -p /opt/djazzi-game/library && cp "$A/AnimationLibrary_Godot_Standard.glb" /opt/djazzi-game/library/; \
    rm -rf "$A" /tmp/game/engines
COPY apps/djazzi/packages/instance/game-templates /opt/djazzi-game/templates
# A Godot template that does not run fails the image, not the person's first game.
RUN set -eu; for t in /opt/djazzi-game/templates/godot-*; do \
      out="$( /opt/djazzi-game/godot/godot --headless --path "$t" --import 2>&1; /opt/djazzi-game/godot/godot --headless --path "$t" --quit-after 120 2>&1 )"; \
      if echo "$out" | grep -E "SCRIPT ERROR|Parse Error|Failed to load script"; then exit 1; fi; \
      rm -rf "$t/.godot"; \
    done

FROM node:22-bookworm AS build
RUN corepack enable && corepack prepare pnpm@10.20.0 --activate \
 && apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src

# 1. Harbor's protocol and agent-runtime packages: @x/shared links both.
# DJAZZI(03/12/2026): the upstream sync of 03/12 (#227) moved the agent loop
# into @rowboat/agent-runtime (upstream #1469); without it @x/shared no longer builds.
COPY apps/harbor/package.json apps/harbor/pnpm-lock.yaml apps/harbor/pnpm-workspace.yaml apps/harbor/tsconfig.base.json apps/harbor/
COPY apps/harbor/packages/protocol apps/harbor/packages/protocol
COPY apps/harbor/packages/agent-runtime apps/harbor/packages/agent-runtime
COPY apps/harbor/packages/server/package.json apps/harbor/packages/server/
RUN cd apps/harbor && pnpm install --frozen-lockfile --filter @rowboat/spaces-protocol --filter @rowboat/agent-runtime \
 && pnpm --filter @rowboat/spaces-protocol --filter @rowboat/agent-runtime build

# 2. rowboat-server and what it needs, then its self-contained bundle. The
# agent speaks of itself as Djazzi: the brand is applied to this copy of
# core only, the repository keeps the upstream text (desktop/scripts/brand.mjs).
COPY apps/x apps/x
COPY apps/djazzi/packages/desktop/scripts/brand.mjs apps/djazzi/packages/desktop/scripts/brand.mjs
COPY apps/djazzi/packages/desktop/scripts/desktop-layout.mjs apps/djazzi/packages/desktop/scripts/desktop-layout.mjs
# DJAZZI(13/10/2026): core branding also installs the shared Work policy.
COPY apps/djazzi/packages/desktop/assets/mobile/work-access.ts apps/djazzi/packages/desktop/assets/mobile/work-access.ts
COPY apps/djazzi/packages/desktop/assets/mobile/work-policy.ts apps/djazzi/packages/desktop/assets/mobile/work-policy.ts
COPY apps/djazzi/packages/desktop/assets/work-runtime.ts apps/djazzi/packages/desktop/assets/work-runtime.ts
COPY apps/djazzi/packages/desktop/assets/rea-config.ts apps/djazzi/packages/desktop/assets/rea-config.ts
COPY apps/djazzi/packages/desktop/assets/rea-runtime.ts apps/djazzi/packages/desktop/assets/rea-runtime.ts
COPY apps/djazzi/packages/desktop/assets/rea-scope.ts apps/djazzi/packages/desktop/assets/rea-scope.ts
RUN node apps/djazzi/packages/desktop/scripts/brand.mjs --yes --only core
# DJAZZI(24/11/2026): core and the server import @x/spaces-client (Rowboat, 23/11), built after shared.
RUN cd apps/x && pnpm install --frozen-lockfile --filter "@x/server..." \
 && (cd packages/shared && npm run build) \
 && (cd packages/spaces-client && npm run build) \
 && (cd packages/core && npm run build) \
 && (cd apps/server && npm run build && node scripts/build-headless.mjs) \
 && (cd apps/server/dist-headless && npm install --omit=dev)

# 3. The Djazzi launcher and gate.
COPY apps/djazzi/package.json apps/djazzi/pnpm-lock.yaml apps/djazzi/pnpm-workspace.yaml apps/djazzi/tsconfig.base.json apps/djazzi/
COPY apps/djazzi/packages/instance apps/djazzi/packages/instance
COPY apps/djazzi/packages/control/package.json apps/djazzi/packages/control/
RUN cd apps/djazzi && pnpm install --frozen-lockfile --filter @djazzi/instance \
 && pnpm --filter @djazzi/instance build
# The skill library (library.ts): fetched at the pinned commits, only the
# folders it borrows, then the clones are dropped.
COPY apps/djazzi/scripts/skill-library.py apps/djazzi/scripts/library-sources.json apps/djazzi/scripts/
RUN python3 -I apps/djazzi/scripts/skill-library.py /tmp/library-cache apps/djazzi/packages/instance/library \
 && rm -rf /tmp/library-cache

FROM node:22-bookworm-slim
# The Chat builds projects here (03/10/2026): git and Python beside Node.
# HOME on the volume: git's identity, caches and an engine's sign-in
# survive a restart, like the work itself.
RUN apt-get update \
 && apt-get install -y --no-install-recommends git python3 python3-pip python3-venv ca-certificates procps chromium libgl1 libglu1-mesa libxrender1 libxext6 libgomp1 \
 && rm -rf /var/lib/apt/lists/*
COPY apps/djazzi/packages/instance/requirements-cad.txt /tmp/requirements-cad.txt
RUN python3 -m venv /opt/djazzi-cad \
 && /opt/djazzi-cad/bin/pip install --no-cache-dir -r /tmp/requirements-cad.txt \
 && /opt/djazzi-cad/bin/python -c "import cadquery; print(cadquery.__version__)" \
 && rm /tmp/requirements-cad.txt
ENV NODE_ENV=production \
    ROWBOAT_WORKDIR=/data \
    ROWBOAT_SERVER_ENTRY=/app/server/rowboat-server.cjs \
    HOME=/data/home \
    DJAZZI_CAD_PYTHON=/opt/djazzi-cad/bin/python \
    DJAZZI_REA_ROOT=/opt/djazzi-rea \
    DJAZZI_REA_NODE=/opt/djazzi-rea/bin/node \
    GHIDRA_INSTALL_DIR=/opt/djazzi-analysis/ghidra \
    JAVA_HOME=/opt/djazzi-java \
    REA_JADX_MCP_JAR=/opt/djazzi-analysis/jadx-headless-mcp.jar \
    REA_BROWSER_EXECUTABLE=/usr/bin/chromium \
    DJAZZI_GAME_ROOT=/opt/djazzi-game \
    PORT=8080
WORKDIR /app
COPY --from=rea /opt/djazzi-rea /opt/djazzi-rea
COPY --from=rea-java /opt/java/openjdk /opt/djazzi-java
COPY --from=rea-providers /opt/djazzi-analysis /opt/djazzi-analysis
COPY --from=game /opt/djazzi-game /opt/djazzi-game
COPY --from=build /src/apps/x/apps/server/dist-headless ./server
COPY --from=build /src/apps/djazzi/packages/instance/package.json ./instance/package.json
COPY --from=build /src/apps/djazzi/packages/instance/dist ./instance/dist
# The skill library (library.ts): copied into the workdir on boot.
COPY --from=build /src/apps/djazzi/packages/instance/library ./instance/library
EXPOSE 8080
CMD ["node", "/app/instance/dist/main.js"]
