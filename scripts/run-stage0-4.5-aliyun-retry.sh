#!/usr/bin/env bash
set -euo pipefail

# Task 4.5: retry only the failed P01 image.  CALL-013 remains immutable;
# CALL-019 is its version-2 successor.  This intentionally reuses the fixed
# prompt so the test proves single-panel isolation rather than prompt tuning.
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root"

env_file=".env.stage0.local"
input_file="docs/validation/stage-0-real-models/input/image-prompts-v1/panel-p01.txt"
output_dir="docs/validation/stage-0-real-models/runs"
run_id="S0-20261122-aliyun-image-01"

[[ -r "$env_file" ]] || { echo "Missing $env_file; create it from .env.example and set DASHSCOPE_API_KEY." >&2; exit 2; }
[[ -r "$input_file" ]] || { echo "Missing fixed P01 prompt: $input_file" >&2; exit 2; }
[[ -r "$output_dir/$run_id/records/CALL-013.json" ]] || { echo "Missing immutable retry source CALL-013." >&2; exit 2; }
[[ -r "$output_dir/$run_id/outputs/CALL-013.png" ]] || { echo "Missing immutable retry-source output CALL-013.png." >&2; exit 2; }
[[ ! -e "$output_dir/$run_id/records/CALL-019.json" ]] || { echo "CALL-019 already exists; it is immutable and must not be rerun." >&2; exit 2; }

set -a
source "$env_file"
set +a

: "${DASHSCOPE_API_KEY:?DASHSCOPE_API_KEY is required}"
: "${STAGE0_ALIYUN_IMAGE_ENDPOINT:=https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation}"
: "${STAGE0_ALIYUN_IMAGE_MODEL:=wan2.7-image-pro}"

python3 tools/stage0_image_validator.py \
  --run-id "$run_id" \
  --call-id CALL-019 \
  --retry-of-call-id CALL-013 \
  --panel-id P01 \
  --track A \
  --provider aliyun-bailian \
  --region cn-beijing \
  --official-evidence-ref ALI-01,ALI-03,ALI-04,ALI-05 \
  --planned-model wan2.7-image-pro \
  --actual-model "$STAGE0_ALIYUN_IMAGE_MODEL" \
  --model-version "$STAGE0_ALIYUN_IMAGE_MODEL" \
  --asset-version TXT-FB-01/SEG-FB-01/ANCHOR-F01:CALL-012 \
  --input-file "$input_file" \
  --prompt-version PROMPT-TEMPLATE-V1 \
  --pricing-evidence-ref ALI-01 \
  --cost-cny 0.5 \
  --output-dir "$output_dir" \
  --api-mode aliyun_wan_sync \
  --endpoint "$STAGE0_ALIYUN_IMAGE_ENDPOINT" \
  --size '1080*1920' \
  --timeout-seconds 180
