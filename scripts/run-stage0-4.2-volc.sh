#!/usr/bin/env bash
set -euo pipefail

# Run task 4.2 only from an environment permitted to reach Volcengine Ark.
# This script uses only the Volcengine-specific variables below and never
# echoes credentials. It intentionally does not fall back to Alibaba values.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_file="docs/validation/stage-0-real-models/input/fengbo-seg-fb-01-prompt-v1.txt"

if [[ ! -r "$env_file" ]]; then
  echo "Missing $env_file; create it from .env.example and set Volcengine values." >&2
  exit 2
fi
if [[ ! -r "$input_file" ]]; then
  echo "Missing fixed stage-0 input: $input_file" >&2
  exit 2
fi

set -a
source "$env_file"
set +a

volc_endpoint="${STAGE0_VOLC_TEXT_ENDPOINT:-${ARK_URL:-}}"
volc_api_key="${VOLCENGINE_ARK_API_KEY:-${ARK_API_KEY:-}}"

if [[ -z "$volc_endpoint" || -z "$volc_api_key" ]]; then
  echo "Set STAGE0_VOLC_TEXT_ENDPOINT and VOLCENGINE_ARK_API_KEY, or ARK_URL and ARK_API_KEY." >&2
  exit 2
fi

# The official SDK examples give the data-plane base URL. The shared recorder
# needs the complete OpenAI-compatible chat-completions endpoint.
if [[ "$volc_endpoint" == */api/v3 ]]; then
  volc_endpoint="${volc_endpoint}/responses"
fi

# The shared recorder reads neutral variables. They are scoped to this one
# child process, so an Alibaba key in the local environment can never be used.
STAGE0_TEXT_ENDPOINT="$volc_endpoint" \
STAGE0_TEXT_API_KEY="$volc_api_key" \
DASHSCOPE_API_KEY='' \
python3 tools/stage0_text_validator.py \
  --run-id S0-20261121-volc-03 \
  --call-id CALL-010 \
  --track B \
  --provider volcengine-ark \
  --region cn-beijing \
  --official-evidence-ref VOL-01,VOL-02,VOL-03,VOL-04 \
  --planned-model doubao-seed-2-1-pro-260915 \
  --actual-model doubao-seed-2-1-pro-260915 \
  --model-version doubao-seed-2-1-pro-260915 \
  --asset-version TXT-FB-01/SEG-FB-01 \
  --input-file "$input_file" \
  --prompt-version PROMPT-TEMPLATE-V1 \
  --pricing-evidence-ref VOL-02 \
  --input-cny-per-million 6 \
  --output-cny-per-million 30 \
  --output-dir docs/validation/stage-0-real-models/runs \
  --timeout-seconds 180 \
  --api-mode responses
