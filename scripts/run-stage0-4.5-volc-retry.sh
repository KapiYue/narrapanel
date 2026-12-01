#!/usr/bin/env bash
set -euo pipefail

# Task 4.5: retry only P05, which was marked for correction because its scene
# drifted from the specified dusk dinner-table storyboard.  CALL-057 remains
# immutable; CALL-059 is its version-2 successor.  No supplier error is being
# manufactured or claimed.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_file="docs/validation/stage-0-real-models/input/image-prompts-v1/panel-p05.txt"
output_dir="docs/validation/stage-0-real-models/runs"
run_id="S0-20261123-volc-image-05"
anchor="$output_dir/$run_id/outputs/CALL-052.png"

[[ -r "$env_file" ]] || { echo "Missing $env_file; create it from .env.example and set VOLCENGINE_ARK_API_KEY (or ARK_API_KEY)." >&2; exit 2; }
[[ -r "$input_file" ]] || { echo "Missing fixed P05 prompt: $input_file" >&2; exit 2; }
[[ -r "$anchor" ]] || { echo "Missing user-confirmed anchor CALL-052." >&2; exit 2; }
[[ -r "$output_dir/$run_id/records/CALL-057.json" ]] || { echo "Missing immutable retry source CALL-057." >&2; exit 2; }
[[ -r "$output_dir/$run_id/outputs/CALL-057.png" ]] || { echo "Missing immutable retry-source output CALL-057.png." >&2; exit 2; }
[[ ! -e "$output_dir/$run_id/records/CALL-059.json" ]] || { echo "CALL-059 already exists; it is immutable and must not be rerun." >&2; exit 2; }

set -a
source "$env_file"
set +a

: "${VOLCENGINE_ARK_API_KEY:=${ARK_API_KEY:-}}"
: "${VOLCENGINE_ARK_API_KEY:?VOLCENGINE_ARK_API_KEY (or ARK_API_KEY) is required}"
: "${STAGE0_VOLC_IMAGE_ENDPOINT:=https://ark.cn-beijing.volces.com/api/v3/images/generations}"
: "${STAGE0_VOLC_IMAGE_MODEL:=doubao-seedream-5-0-pro-260628}"

python3 tools/stage0_image_validator.py \
  --run-id "$run_id" \
  --call-id CALL-059 \
  --retry-of-call-id CALL-057 \
  --panel-id P05 \
  --track B \
  --provider volcengine-ark \
  --region cn-beijing \
  --official-evidence-ref VOL-01,VOL-02,VOL-03,VOL-04 \
  --planned-model doubao-seedream-5-0-pro-260628 \
  --actual-model "$STAGE0_VOLC_IMAGE_MODEL" \
  --model-version "$STAGE0_VOLC_IMAGE_MODEL" \
  --asset-version TXT-FB-01/SEG-FB-01/ANCHOR-F01:CALL-052 \
  --input-file "$input_file" \
  --prompt-version PROMPT-TEMPLATE-V1 \
  --pricing-evidence-ref VOL-02 \
  --cost-cny 0.32 \
  --output-dir "$output_dir" \
  --api-mode volc_ark_images \
  --endpoint "$STAGE0_VOLC_IMAGE_ENDPOINT" \
  --size 1K \
  --reference-image "$anchor" \
  --timeout-seconds 180
