#!/usr/bin/env bash
set -euo pipefail

# Run task 4.1 only from an environment that permits outbound access to
# Alibaba Cloud Bailian. This script never echoes credential values.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_file="docs/validation/stage-0-real-models/input/fengbo-seg-fb-01-prompt-v1.txt"

if [[ ! -r "$env_file" ]]; then
  echo "Missing $env_file; create it from .env.example and set DASHSCOPE_API_KEY." >&2
  exit 2
fi
if [[ ! -r "$input_file" ]]; then
  echo "Missing fixed stage-0 input: $input_file" >&2
  exit 2
fi

set -a
source "$env_file"
set +a

if [[ -z "${STAGE0_TEXT_ENDPOINT:-}" || -z "${DASHSCOPE_API_KEY:-${STAGE0_TEXT_API_KEY:-}}" ]]; then
  echo "STAGE0_TEXT_ENDPOINT and DASHSCOPE_API_KEY (or STAGE0_TEXT_API_KEY) are required." >&2
  exit 2
fi

python3 tools/stage0_text_validator.py \
  --run-id S0-20261121-aliyun-07 \
  --call-id CALL-007 \
  --track A \
  --provider aliyun-bailian \
  --region cn-beijing \
  --official-evidence-ref ALI-01,ALI-02,ALI-04 \
  --planned-model qwen3.5-plus \
  --actual-model qwen3.5-plus \
  --model-version qwen3.5-plus \
  --asset-version TXT-FB-01/SEG-FB-01 \
  --input-file "$input_file" \
  --prompt-version PROMPT-TEMPLATE-V1 \
  --pricing-evidence-ref ALI-01 \
  --input-cny-per-million 0.8 \
  --output-cny-per-million 4.8 \
  --output-dir docs/validation/stage-0-real-models/runs \
  --timeout-seconds 180 \
  --stream
