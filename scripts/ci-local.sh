#!/usr/bin/env bash
# Replica local del job `quality` de ci.yml.
# Uso: ./scripts/ci-local.sh  (desde la raiz del repo)
set -euo pipefail

echo "-- node --version -----------------------------------"
node --version

echo "-- sintaxis y estilo (check-syntax.mjs) -------------"
node scripts/check-syntax.mjs

echo "-- solo local (check-local-only.mjs) ----------------"
node scripts/check-local-only.mjs

echo "-- tests (node --test) ------------------------------"
node --test

echo "-- humo: evaluar el snapshot de demostracion --------"
node server/cli.js --check

echo "CI local: TODO VERDE"
