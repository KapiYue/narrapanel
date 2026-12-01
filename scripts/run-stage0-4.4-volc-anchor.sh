#!/usr/bin/env bash
set -euo pipefail

# Task 4.4, step 1 only: produce two real Ark Seedream Qijin anchor candidates.
# It never creates panel images; panels require the user's explicit anchor choice.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_root="docs/validation/stage-0-real-models/input/image-prompts-v1"
output_dir="docs/validation/stage-0-real-models/runs"

[[ -r "$env_file" ]] || { echo "Missing $env_file; create it from .env.example and set VOLCENGINE_ARK_API_KEY (or ARK_API_KEY)." >&2; exit 2; }
set -a
source "$env_file"
set +a

: "${VOLCENGINE_ARK_API_KEY:=${ARK_API_KEY:-}}"
: "${VOLCENGINE_ARK_API_KEY:?VOLCENGINE_ARK_API_KEY (or ARK_API_KEY) is required}"
: "${STAGE0_VOLC_IMAGE_ENDPOINT:=https://ark.cn-beijing.volces.com/api/v3/images/generations}"
: "${STAGE0_VOLC_IMAGE_MODEL:=doubao-seedream-5-0-pro-260628}"

for prompt in "$input_root"/anchor-candidate-{01,02}.txt; do
  [[ -r "$prompt" ]] || { echo "Missing fixed image prompt: $prompt" >&2; exit 2; }
done

base=(
  python3 tools/stage0_image_validator.py
  --run-id S0-20261123-volc-image-05
  --track B
  --provider volcengine-ark
  --region cn-beijing
  --official-evidence-ref VOL-01,VOL-02,VOL-03,VOL-04
  --planned-model doubao-seedream-5-0-pro-260628
  --actual-model "$STAGE0_VOLC_IMAGE_MODEL"
  --model-version "$STAGE0_VOLC_IMAGE_MODEL"
  --asset-version TXT-FB-01/SEG-FB-01/CHAR-FB-01
  --prompt-version PROMPT-TEMPLATE-V1
  --pricing-evidence-ref VOL-02
  --cost-cny 0.32
  --output-dir "$output_dir"
  --api-mode volc_ark_images
  --endpoint "$STAGE0_VOLC_IMAGE_ENDPOINT"
  --size 1K
  --timeout-seconds 180
)

"${base[@]}" --call-id CALL-051 --panel-id ANCHOR-F01-CANDIDATE-01 --input-file "$input_root/anchor-candidate-01.txt"
"${base[@]}" --call-id CALL-052 --panel-id ANCHOR-F01-CANDIDATE-02 --input-file "$input_root/anchor-candidate-02.txt"
