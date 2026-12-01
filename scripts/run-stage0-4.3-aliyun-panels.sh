#!/usr/bin/env bash
set -euo pipefail

# Task 4.3, step 2: six 9:16 no-text panels from the accepted Qijin anchor.
# The selected anchor is passed only to the three panels that contain Qijin.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_root="docs/validation/stage-0-real-models/input/image-prompts-v1"
output_dir="docs/validation/stage-0-real-models/runs"
run_id="S0-20261122-aliyun-image-01"
anchor="$output_dir/$run_id/outputs/CALL-012.png"

if [[ ! -r "$env_file" ]]; then
  echo "Missing $env_file; create it from .env.example and set DASHSCOPE_API_KEY." >&2
  exit 2
fi
for prompt in "$input_root"/panel-p0{1,2,3,4,5,6}.txt; do
  [[ -r "$prompt" ]] || { echo "Missing fixed image prompt: $prompt" >&2; exit 2; }
done
[[ -r "$anchor" ]] || { echo "Missing user-confirmed ANCHOR-F01: $anchor" >&2; exit 2; }

set -a
source "$env_file"
set +a

: "${DASHSCOPE_API_KEY:?DASHSCOPE_API_KEY is required}"
: "${STAGE0_ALIYUN_IMAGE_ENDPOINT:=https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation}"
: "${STAGE0_ALIYUN_IMAGE_MODEL:=wan2.7-image-pro}"

base=(
  python3 tools/stage0_image_validator.py
  --run-id "$run_id"
  --track A
  --provider aliyun-bailian
  --region cn-beijing
  --official-evidence-ref ALI-01,ALI-03,ALI-04,ALI-05
  --planned-model wan2.7-image-pro
  --actual-model "$STAGE0_ALIYUN_IMAGE_MODEL"
  --model-version "$STAGE0_ALIYUN_IMAGE_MODEL"
  --asset-version TXT-FB-01/SEG-FB-01/ANCHOR-F01:CALL-012
  --prompt-version PROMPT-TEMPLATE-V1
  --pricing-evidence-ref ALI-01
  --cost-cny 0.5
  --output-dir "$output_dir"
  --api-mode aliyun_wan_sync
  --endpoint "$STAGE0_ALIYUN_IMAGE_ENDPOINT"
  --size 1080*1920
  --timeout-seconds 180
)

"${base[@]}" --call-id CALL-013 --panel-id P01 --input-file "$input_root/panel-p01.txt"
"${base[@]}" --call-id CALL-014 --panel-id P02 --input-file "$input_root/panel-p02.txt"
"${base[@]}" --call-id CALL-015 --panel-id P03 --input-file "$input_root/panel-p03.txt"
"${base[@]}" --call-id CALL-016 --panel-id P04 --input-file "$input_root/panel-p04.txt" --reference-image "$anchor"
"${base[@]}" --call-id CALL-017 --panel-id P05 --input-file "$input_root/panel-p05.txt" --reference-image "$anchor"
"${base[@]}" --call-id CALL-018 --panel-id P06 --input-file "$input_root/panel-p06.txt" --reference-image "$anchor"
