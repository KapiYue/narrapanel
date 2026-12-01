#!/usr/bin/env python3
"""Non-production, per-panel image-call recorder for stage-0 validation.

``--sample-image`` is the only offline path and never uses the network.  Real
calls are explicit: the generic OpenAI-compatible adapter needs
``STAGE0_IMAGE_ENDPOINT`` and ``STAGE0_IMAGE_API_KEY``; the Alibaba Cloud Wan
adapter needs its documented endpoint and ``DASHSCOPE_API_KEY``; and the
Volcengine Ark adapter needs ``STAGE0_VOLC_IMAGE_ENDPOINT`` and
``VOLCENGINE_ARK_API_KEY`` (or ``ARK_API_KEY``).  Each call
creates an immutable record; retries must name the earlier call and may only
target the same panel.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import json
import mimetypes
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


def fail(message: str) -> None:
    raise ValueError(message)


class ProviderHttpError(Exception):
    """Preserves a redacted, machine-readable provider error body in evidence."""

    def __init__(self, status: int, body: str) -> None:
        self.status = status
        self.body = body
        super().__init__(f"HTTP Error {status}: {body}")


def now_utc() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"cannot read JSON {path}: {exc}")


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def redact(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: ("[REDACTED]" if re.search(r"(key|token|secret|authorization|password)", key, re.I) else redact(item)) for key, item in value.items()}
    if isinstance(value, list):
        return [redact(item) for item in value]
    if isinstance(value, str) and value.startswith(("http://", "https://")):
        # Image-result URLs are short-lived signed URLs.  Their query strings
        # must not enter the evidence bundle.
        return value.split("?", 1)[0] + "?[REDACTED]" if "?" in value else value
    return value


def classify_http_error(exc: Exception) -> str:
    if isinstance(exc, ProviderHttpError):
        if exc.status == 429:
            return "rate_limit"
        if exc.status in (401, 403):
            return "content_review"
        return "provider"
    if isinstance(exc, urllib.error.HTTPError):
        if exc.code == 429:
            return "rate_limit"
        if exc.code in (401, 403):
            return "content_review"
        return "provider"
    if isinstance(exc, TimeoutError) or isinstance(exc, urllib.error.URLError) and isinstance(exc.reason, TimeoutError):
        return "timeout"
    return "validation_tool"


def post_json(endpoint: str, api_key: str, payload: dict[str, Any], timeout_seconds: int) -> Any:
    request = urllib.request.Request(endpoint, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"), method="POST")
    request.add_header("Content-Type", "application/json")
    request.add_header("Authorization", f"Bearer {api_key}")
    try:
        with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise ProviderHttpError(exc.code, body) from exc


def post_aliyun_wan_sync(endpoint: str, api_key: str, payload: dict[str, Any], timeout_seconds: int) -> Any:
    """Call the documented Wan 2.7 synchronous multimodal endpoint."""
    return post_json(endpoint, api_key, payload, timeout_seconds)


def previous_record(run_dir: Path, call_id: str) -> dict[str, Any]:
    path = run_dir / "records" / f"{call_id}.json"
    if not path.is_file():
        fail(f"retry source record does not exist: {call_id}")
    record = read_json(path)
    if not isinstance(record, dict):
        fail(f"retry source record is invalid: {call_id}")
    return record


def copy_sample_image(source: Path, destination_dir: Path, call_id: str) -> Path:
    if not source.is_file() or source.stat().st_size == 0:
        fail(f"sample image is not readable: {source}")
    destination = destination_dir / f"{call_id}{source.suffix.lower() or '.bin'}"
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, destination)
    return destination


def local_image_data_uri(source: Path) -> str:
    if not source.is_file() or source.stat().st_size == 0:
        fail(f"reference image is not readable: {source}")
    mime_type, _ = mimetypes.guess_type(source.name)
    if mime_type not in {"image/jpeg", "image/png", "image/bmp", "image/webp"}:
        fail(f"reference image must be JPEG, PNG, BMP or WEBP: {source}")
    encoded = base64.b64encode(source.read_bytes()).decode("ascii")
    return f"data:{mime_type};base64,{encoded}"


def write_base64_image(raw_response: Any, destination_dir: Path, call_id: str) -> Path:
    try:
        image_bytes = base64.b64decode(raw_response["data"][0]["b64_json"], validate=True)
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        fail(f"response does not contain data[0].b64_json image data: {exc}")
    if not image_bytes:
        fail("response image data is empty")
    destination = destination_dir / f"{call_id}.png"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(image_bytes)
    return destination


def write_aliyun_image(raw_response: Any, destination_dir: Path, call_id: str, timeout_seconds: int) -> Path:
    """Download the one signed image URL returned by Wan's sync response."""
    try:
        image_url = raw_response["output"]["choices"][0]["message"]["content"][0]["image"]
    except (KeyError, IndexError, TypeError) as exc:
        fail(f"Wan response does not contain output.choices[0].message.content[0].image: {exc}")
    if not isinstance(image_url, str) or not image_url.startswith("https://"):
        fail("Wan image output URL is missing or invalid")
    destination = destination_dir / f"{call_id}.png"
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        with urllib.request.urlopen(image_url, timeout=timeout_seconds) as response:
            image_bytes = response.read()
    except Exception as exc:
        fail(f"cannot download Wan result image: {exc}")
    if not image_bytes:
        fail("downloaded Wan image is empty")
    destination.write_bytes(image_bytes)
    return destination


def write_url_image(raw_response: Any, destination_dir: Path, call_id: str, timeout_seconds: int) -> Path:
    """Download the one short-lived URL returned by an image-generation API."""
    try:
        image_url = raw_response["data"][0]["url"]
    except (KeyError, IndexError, TypeError) as exc:
        fail(f"response does not contain data[0].url image data: {exc}")
    if not isinstance(image_url, str) or not image_url.startswith("https://"):
        fail("image output URL is missing or invalid")
    destination = destination_dir / f"{call_id}.png"
    destination.parent.mkdir(parents=True, exist_ok=True)
    try:
        with urllib.request.urlopen(image_url, timeout=timeout_seconds) as response:
            image_bytes = response.read()
    except Exception as exc:
        fail(f"cannot download image result: {exc}")
    if not image_bytes:
        fail("downloaded image is empty")
    destination.write_bytes(image_bytes)
    return destination


def main() -> int:
    parser = argparse.ArgumentParser(description="Record one isolated stage-0 image validation call.")
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--call-id", required=True)
    parser.add_argument("--track", required=True, choices=("A", "B"))
    parser.add_argument("--provider", required=True)
    parser.add_argument("--region", required=True)
    parser.add_argument("--official-evidence-ref", required=True)
    parser.add_argument("--planned-model", required=True)
    parser.add_argument("--actual-model", required=True)
    parser.add_argument("--model-version", required=True)
    parser.add_argument("--asset-version", required=True)
    parser.add_argument("--input-file", required=True, type=Path, help="Prompt text; its hash is recorded.")
    parser.add_argument("--prompt-version", required=True)
    parser.add_argument("--panel-id", required=True)
    parser.add_argument("--pricing-evidence-ref", required=True)
    parser.add_argument("--cost-cny", type=float, help="Actual direct cost in CNY, when known after a real call.")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--retry-of-call-id", help="Required for an isolated retry; must target the same panel.")
    parser.add_argument("--sample-image", type=Path, help="Offline local image stub; makes no network request.")
    parser.add_argument("--reference-image", type=Path,
                        help="One local reference image for an adapter that supports image input; it is redacted from saved request evidence.")
    parser.add_argument("--endpoint", help="Overrides STAGE0_IMAGE_ENDPOINT for a real request.")
    parser.add_argument("--api-mode", choices=("openai_compatible", "aliyun_wan_sync", "volc_ark_images"), default="openai_compatible",
                        help="Explicit provider protocol; Alibaba Wan and Volcengine Ark use their documented image endpoints.")
    parser.add_argument("--size", default="1024x1792", help="Requested output size for the selected provider protocol.")
    parser.add_argument("--timeout-seconds", type=int, default=60)
    args = parser.parse_args()
    if not re.fullmatch(r"S0-\d{8}-[a-z0-9-]+-\d{2}", args.run_id):
        fail("run-id must match S0-YYYYMMDD-provider-01")
    if not re.fullmatch(r"CALL-\d{3}", args.call_id):
        fail("call-id must match CALL-001")
    if not args.input_file.is_file():
        fail(f"input file is not readable: {args.input_file}")
    if args.timeout_seconds <= 0:
        fail("timeout-seconds must be positive")
    if args.cost_cny is not None and args.cost_cny < 0:
        fail("cost-cny must not be negative")
    run_dir = args.output_dir / args.run_id
    record_path = run_dir / "records" / f"{args.call_id}.json"
    if record_path.exists():
        fail(f"call-id already exists and is immutable: {args.call_id}")
    retry_record = previous_record(run_dir, args.retry_of_call_id) if args.retry_of_call_id else None
    if retry_record and retry_record.get("input", {}).get("panelId") != args.panel_id:
        fail("retry panel-id must match the original call's panel-id")
    step = "single_panel_retry" if args.retry_of_call_id else "image_generation"
    request_path = run_dir / "requests" / f"{args.call_id}.json"
    response_path = run_dir / "responses" / f"{args.call_id}.json"
    prompt = args.input_file.read_text(encoding="utf-8")
    payload: dict[str, Any]
    if args.api_mode == "aliyun_wan_sync":
        content: list[dict[str, str]] = []
        if args.reference_image:
            content.append({"image": local_image_data_uri(args.reference_image)})
        content.append({"text": prompt})
        payload = {
            "model": args.actual_model,
            "input": {"messages": [{"role": "user", "content": content}]},
            "parameters": {"size": args.size, "n": 1, "watermark": False, "thinking_mode": False},
        }
    elif args.api_mode == "volc_ark_images":
        payload = {
            "model": args.actual_model,
            "prompt": prompt,
            "size": args.size,
            "response_format": "url",
            "output_format": "png",
            "watermark": False,
        }
        if args.reference_image:
            payload["image"] = [local_image_data_uri(args.reference_image)]
    else:
        payload = {"model": args.actual_model, "prompt": prompt, "size": args.size, "response_format": "b64_json"}
    redacted_payload = redact(payload)
    if args.reference_image:
        reference_marker = f"[LOCAL_IMAGE_REFERENCE sha256={sha256_file(args.reference_image)}]"
        if args.api_mode == "aliyun_wan_sync":
            redacted_payload["input"]["messages"][0]["content"][0]["image"] = reference_marker
        elif args.api_mode == "volc_ark_images":
            redacted_payload["image"] = [reference_marker]
    write_json(request_path, redacted_payload)
    result, error_class, received_at, elapsed_ms, output_path, vendor_request_id = "failed", None, None, None, None, None
    raw_response: Any = {"status": "not_submitted"}
    try:
        started = time.monotonic()
        if args.sample_image:
            output_path = copy_sample_image(args.sample_image, run_dir / "outputs", args.call_id)
            raw_response = {"status": "offline_sample", "source": "[LOCAL_SAMPLE_IMAGE]"}
        else:
            endpoint = args.endpoint or os.environ.get("STAGE0_IMAGE_ENDPOINT")
            api_key = os.environ.get("STAGE0_IMAGE_API_KEY")
            if args.api_mode == "aliyun_wan_sync":
                endpoint = args.endpoint or os.environ.get("STAGE0_ALIYUN_IMAGE_ENDPOINT")
                api_key = os.environ.get("DASHSCOPE_API_KEY")
            elif args.api_mode == "volc_ark_images":
                endpoint = args.endpoint or os.environ.get("STAGE0_VOLC_IMAGE_ENDPOINT")
                api_key = os.environ.get("VOLCENGINE_ARK_API_KEY") or os.environ.get("ARK_API_KEY")
            if not endpoint or not api_key:
                if args.api_mode == "aliyun_wan_sync":
                    fail("Wan request requires STAGE0_ALIYUN_IMAGE_ENDPOINT and DASHSCOPE_API_KEY; no request was sent")
                if args.api_mode == "volc_ark_images":
                    fail("Ark image request requires STAGE0_VOLC_IMAGE_ENDPOINT and VOLCENGINE_ARK_API_KEY (or ARK_API_KEY); no request was sent")
                fail("real request requires STAGE0_IMAGE_ENDPOINT and STAGE0_IMAGE_API_KEY; no request was sent")
            raw_response = post_aliyun_wan_sync(endpoint, api_key, payload, args.timeout_seconds) if args.api_mode == "aliyun_wan_sync" else post_json(endpoint, api_key, payload, args.timeout_seconds)
            vendor_request_id = (raw_response.get("request_id") or raw_response.get("id")) if isinstance(raw_response, dict) else None
            if args.api_mode == "aliyun_wan_sync":
                output_path = write_aliyun_image(raw_response, run_dir / "outputs", args.call_id, args.timeout_seconds)
            elif args.api_mode == "volc_ark_images":
                output_path = write_url_image(raw_response, run_dir / "outputs", args.call_id, args.timeout_seconds)
            else:
                output_path = write_base64_image(raw_response, run_dir / "outputs", args.call_id)
        elapsed_ms = round((time.monotonic() - started) * 1000)
        received_at = now_utc()
        result = "success"
    except Exception as exc:
        error_class = classify_http_error(exc)
        if isinstance(exc, ProviderHttpError):
            try:
                provider_body: Any = json.loads(exc.body)
            except json.JSONDecodeError:
                provider_body = exc.body
            raw_response = {"httpStatus": exc.status, "providerBody": provider_body, "errorClass": error_class}
        else:
            raw_response = {"error": str(exc), "errorClass": error_class}
        received_at = now_utc()
    write_json(response_path, redact(raw_response))
    artifact_id = f"ART-{args.call_id[5:]}" if output_path else f"ART-{args.call_id[5:]}-NONE"
    record = {"runId": args.run_id, "callId": args.call_id, "step": step,
        "evidenceEligibility": "not_eligible" if args.sample_image else "eligible",
        "provider": {"track": args.track, "name": args.provider, "region": args.region, "officialEvidenceRef": args.official_evidence_ref},
        "model": {"plannedId": args.planned_model, "actualId": args.actual_model, "version": args.model_version, "substitution": {"used": args.planned_model != args.actual_model, "reason": "explicit CLI model differs from plan" if args.planned_model != args.actual_model else None}},
        "input": {"assetVersion": args.asset_version, "sha256": sha256_file(args.input_file), "promptVersion": args.prompt_version, "panelId": args.panel_id},
        "request": {"submittedAt": now_utc(), "redactedRequestRef": str(request_path), "vendorRequestId": vendor_request_id},
        "response": {"receivedAt": received_at, "redactedResponseRef": str(response_path), "errorClass": error_class},
        "retryOfCallId": args.retry_of_call_id, "outputArtifactIds": [artifact_id],
        "output": {"artifactId": artifact_id, "fileRef": str(output_path) if output_path else None, "sha256": sha256_file(output_path) if output_path else None, "version": (int(retry_record.get("output", {}).get("version", 1)) + 1) if retry_record else 1},
        "timing": {"elapsedMs": elapsed_ms},
        "cost": {"currency": "CNY", "amount": args.cost_cny, "cnyAmount": args.cost_cny, "pricingEvidenceRef": args.pricing_evidence_ref},
        "result": result,
        "humanReview": {"reviewer": "pending", "conclusion": "pending", "notes": "Offline/sample result is not real-model evidence." if args.sample_image else "Pending human review."}}
    write_json(record_path, record)
    print(json.dumps({"record": str(record_path), "result": result, "errorClass": error_class}, ensure_ascii=False))
    return 0 if result == "success" else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ValueError as exc:
        print(f"stage-0 image validator: {exc}", file=sys.stderr)
        raise SystemExit(2)
