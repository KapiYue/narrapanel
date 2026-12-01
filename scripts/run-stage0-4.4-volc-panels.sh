#!/usr/bin/env bash
set -euo pipefail

# Task 4.4, step 2: six 9:16 no-text Seedream panels using the user-confirmed
# anchor. Set STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID to CALL-051 or CALL-052 after
# selection; the default intentionally refuses to guess.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_root="docs/validation/stage-0-real-models/input/image-prompts-v1"
output_dir="docs/validation/stage-0-real-models/runs"
run_id="S0-20261123-volc-image-05"

[[ -r "$env_file" ]] || { echo "Missing $env_file; create it from .env.example and set VOLCENGINE_ARK_API_KEY (or ARK_API_KEY)." >&2; exit 2; }
set -a
source "$env_file"
set +a

: "${VOLCENGINE_ARK_API_KEY:=${ARK_API_KEY:-}}"
: "${VOLCENGINE_ARK_API_KEY:?VOLCENGINE_ARK_API_KEY (or ARK_API_KEY) is required}"
: "${STAGE0_VOLC_IMAGE_ENDPOINT:=https://ark.cn-beijing.volces.com/api/v3/images/generations}"
: "${STAGE0_VOLC_IMAGE_MODEL:=doubao-seedream-5-0-pro-260628}"
: "${STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID:?Set STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID to the user-confirmed CALL-051 or CALL-052 before generating panels}"

case "$STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID" in CALL-051|CALL-052) ;; *) echo "Anchor must be CALL-051 or CALL-052." >&2; exit 2 ;; esac
anchor="$output_dir/$run_id/outputs/$STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID.png"
[[ -r "$anchor" ]] || { echo "Missing user-confirmed anchor: $anchor" >&2; exit 2; }
for prompt in "$input_root"/panel-p0{1,2,3,4,5,6}.txt; do
  [[ -r "$prompt" ]] || { echo "Missing fixed image prompt: $prompt" >&2; exit 2; }
done

base=(
  python3 tools/stage0_image_validator.py
  --run-id "$run_id"
  --track B
  --provider volcengine-ark
  --region cn-beijing
  --official-evidence-ref VOL-01,VOL-02,VOL-03,VOL-04
  --planned-model doubao-seedream-5-0-pro-260628
  --actual-model "$STAGE0_VOLC_IMAGE_MODEL"
  --model-version "$STAGE0_VOLC_IMAGE_MODEL"
  --asset-version "TXT-FB-01/SEG-FB-01/ANCHOR-F01:$STAGE0_VOLC_IMAGE_ANCHOR_CALL_ID"
  --prompt-version PROMPT-TEMPLATE-V1
  --pricing-evidence-ref VOL-02
  --cost-cny 0.32
  --output-dir "$output_dir"
  --api-mode volc_ark_images
  --endpoint "$STAGE0_VOLC_IMAGE_ENDPOINT"
  --size 1K
  --timeout-seconds 180
)

"${base[@]}" --call-id CALL-053 --panel-id P01 --input-file "$input_root/panel-p01.txt"
"${base[@]}" --call-id CALL-054 --panel-id P02 --input-file "$input_root/panel-p02.txt"
"${base[@]}" --call-id CALL-055 --panel-id P03 --input-file "$input_root/panel-p03.txt"
"${base[@]}" --call-id CALL-056 --panel-id P04 --input-file "$input_root/panel-p04.txt" --reference-image "$anchor"
"${base[@]}" --call-id CALL-057 --panel-id P05 --input-file "$input_root/panel-p05.txt" --reference-image "$anchor"
"${base[@]}" --call-id CALL-058 --panel-id P06 --input-file "$input_root/panel-p06.txt" --reference-image "$anchor"
