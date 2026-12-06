#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RPC_URL="http://127.0.0.1:8545"
NODE_PID=""
WEB_PID=""

cleanup() {
  set +e

  if [[ -n "$WEB_PID" ]] && kill -0 "$WEB_PID" 2>/dev/null; then
    if command -v pkill >/dev/null 2>&1; then
      pkill -TERM -P "$WEB_PID" 2>/dev/null || true
    fi
    kill "$WEB_PID" 2>/dev/null || true
    wait "$WEB_PID" 2>/dev/null || true
  fi

  if [[ -n "$NODE_PID" ]] && kill -0 "$NODE_PID" 2>/dev/null; then
    if command -v pkill >/dev/null 2>&1; then
      pkill -TERM -P "$NODE_PID" 2>/dev/null || true
    fi
    kill "$NODE_PID" 2>/dev/null || true
    wait "$NODE_PID" 2>/dev/null || true
  fi
}

trap cleanup EXIT INT TERM

echo "[dev] Starting Hardhat node on $RPC_URL"
(
  cd "$ROOT_DIR/contracts"
  npm run node
) &
NODE_PID=$!

echo "[dev] Waiting for RPC eth_chainId (timeout: 60s)"
RPC_READY=0
LAST_RESPONSE=""

for ((i=1; i<=60; i++)); do
  LAST_RESPONSE="$(curl -sS -H 'Content-Type: application/json' --data '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' "$RPC_URL" 2>/dev/null || true)"

  if [[ "$LAST_RESPONSE" == *'"result":"0x7a69"'* ]]; then
    RPC_READY=1
    break
  fi

  sleep 1
done

if [[ "$RPC_READY" -ne 1 ]]; then
  echo "[dev] ERROR: Hardhat RPC did not answer eth_chainId=0x7a69 within 60 seconds."
  if [[ -n "$LAST_RESPONSE" ]]; then
    echo "[dev] Last RPC response: $LAST_RESPONSE"
  else
    echo "[dev] Last RPC response: <empty>"
  fi
  exit 1
fi

echo "[dev] RPC is ready"

echo "[dev] Deploying contracts"
(
  cd "$ROOT_DIR/contracts"
  npm run deploy:local
)

echo "[dev] Seeding demo elections"
(
  cd "$ROOT_DIR/contracts"
  npm run seed:local
)

echo "[dev] Starting frontend at http://localhost:3000"
(
  cd "$ROOT_DIR/frontend"
  npm run dev
) &
WEB_PID=$!

wait "$WEB_PID"
