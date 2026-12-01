#!/usr/bin/env python3
"""Non-production text-call recorder for Narrapanel stage-0 validation.

It deliberately has no provider defaults and never reads a key from a file.
Use ``--sample-response`` for offline validation. A real request needs
STAGE0_TEXT_ENDPOINT and an API key explicitly supplied by the calling
environment. For Alibaba Cloud Bailian, the official ``DASHSCOPE_API_KEY``
is preferred; ``STAGE0_TEXT_API_KEY`` remains a backward-compatible alias.
This script only supports an OpenAI-compatible JSON endpoint so
provider-specific adapters remain an explicit later decision.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


ERROR_CLASSES = {
    "provider", "rate_limit", "timeout", "validation_tool",
    "manual_retry_marker", "content_review", "other",
}
REQUIRED_TOP_LEVEL = {"scenes", "beats", "characters", "storyboard"}


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def now_utc() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def fail(message: str) -> None:
    raise ValueError(message)


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"cannot read JSON {path}: {exc}")


def redact(value: Any) -> Any:
    """Remove common credential fields recursively before evidence is written."""
    if isinstance(value, dict):
        return {
            key: (
                "[REDACTED]"
                if re.search(r"(api[_-]?key|secret|authorization|password|access[_-]?token|refresh[_-]?token)", key, re.I)
                else redact(item)
            )
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [redact(item) for item in value]
    return value


def unwrap_structured_response(response: Any) -> dict[str, Any]:
    """Accept direct JSON, chat-completions, or Responses API output."""
    if isinstance(response, dict) and REQUIRED_TOP_LEVEL <= response.keys():
        result = response
    else:
        try:
            if "choices" in response:
                content = response["choices"][0]["message"]["content"]
            else:
                content = next(
                    part["text"]
                    for output in response["output"]
                    for part in output.get("content", [])
                    if part.get("type") in {"output_text", "text"} and isinstance(part.get("text"), str)
                )
            result = json.loads(content) if isinstance(content, str) else content
        except (KeyError, IndexError, StopIteration, TypeError, json.JSONDecodeError) as exc:
            fail(f"response does not contain structured JSON output: {exc}")
    if not isinstance(result, dict) or not REQUIRED_TOP_LEVEL <= result.keys():
        fail("structured output must contain scenes, beats, characters and storyboard")
    if not all(isinstance(result[name], list) for name in REQUIRED_TOP_LEVEL):
        fail("scenes, beats, characters and storyboard must each be arrays")
    if not 4 <= len(result["storyboard"]) <= 8:
        fail("storyboard must contain 4–8 panels")
    return result


def classify_http_error(exc: Exception) -> str:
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
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(endpoint, data=body, method="POST")
    request.add_header("Content-Type", "application/json")
    request.add_header("Authorization", f"Bearer {api_key}")
    with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
        return json.loads(response.read().decode("utf-8"))


def assemble_sse_response(lines: Any) -> Any:
    """Combine OpenAI-compatible SSE chunks into a normal choices payload.

    We retain only final assistant content and usage because the validation
    evidence requires the structured result, not a verbatim event stream.
    """
    content_parts: list[str] = []
    usage: Any = None
    for raw_line in lines:
        line = raw_line.decode("utf-8").strip() if isinstance(raw_line, bytes) else raw_line.strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            break
        try:
            event = json.loads(data)
        except json.JSONDecodeError as exc:
            fail(f"stream event is not JSON: {exc}")
        if isinstance(event.get("usage"), dict):
            usage = event["usage"]
        for choice in event.get("choices", []):
            delta = choice.get("delta", {})
            piece = delta.get("content")
            if isinstance(piece, str):
                content_parts.append(piece)
    content = "".join(content_parts)
    if not content:
        fail("stream did not contain assistant content")
    result: dict[str, Any] = {"choices": [{"message": {"content": content}}]}
    if usage is not None:
        result["usage"] = usage
    return result


def post_streaming_json(endpoint: str, api_key: str, payload: dict[str, Any], timeout_seconds: int) -> Any:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(endpoint, data=body, method="POST")
    request.add_header("Content-Type", "application/json")
    request.add_header("Authorization", f"Bearer {api_key}")
    request.add_header("Accept", "text/event-stream")
    with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
        return assemble_sse_response(response)


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Record one isolated stage-0 text validation call.")
    parser.add_argument("--run-id", required=True, help="e.g. S0-20261121-aliyun-01")
    parser.add_argument("--call-id", required=True, help="e.g. CALL-001")
    parser.add_argument("--track", required=True, choices=("A", "B"))
    parser.add_argument("--provider", required=True)
    parser.add_argument("--region", required=True)
    parser.add_argument("--official-evidence-ref", required=True)
    parser.add_argument("--planned-model", required=True)
    parser.add_argument("--actual-model", required=True)
    parser.add_argument("--model-version", required=True)
    parser.add_argument("--asset-version", required=True)
    parser.add_argument("--input-file", required=True, type=Path)
    parser.add_argument("--prompt-version", required=True)
    parser.add_argument("--pricing-evidence-ref", required=True)
    parser.add_argument("--input-cny-per-million", type=float,
                        help="Published direct price for one million input tokens; used only when usage is returned.")
    parser.add_argument("--output-cny-per-million", type=float,
                        help="Published direct price for one million output tokens; used only when usage is returned.")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--sample-response", type=Path, help="Offline JSON response fixture; makes no network request.")
    parser.add_argument("--endpoint", help="Overrides STAGE0_TEXT_ENDPOINT for a real request.")
    parser.add_argument("--api-mode", choices=("chat_completions", "responses"), default="chat_completions",
                        help="Request protocol. Responses mode is used for Volcengine Ark's /responses API.")
    parser.add_argument("--stream", action="store_true", help="Receive OpenAI-compatible SSE and combine its final content.")
    parser.add_argument("--timeout-seconds", type=int, default=60)
    args = parser.parse_args()

    if not re.fullmatch(r"S0-\d{8}-[a-z0-9-]+-\d{2}", args.run_id):
        fail("run-id must match S0-YYYYMMDD-provider-01")
    if not re.fullmatch(r"CALL-\d{3}", args.call_id):
        fail("call-id must match CALL-001")
    if not args.input_file.is_file():
        fail(f"input file is not readable: {args.input_file}")
    if (args.input_cny_per_million is None) != (args.output_cny_per_million is None):
        fail("input and output token prices must be supplied together")

    run_dir = args.output_dir / args.run_id
    request_path = run_dir / "requests" / f"{args.call_id}.json"
    response_path = run_dir / "responses" / f"{args.call_id}.json"
    output_path = run_dir / "outputs" / f"{args.call_id}.structured.json"
    ledger_path = run_dir / "call-ledger.json"
    if any(path.exists() for path in (request_path, response_path, output_path, ledger_path)):
        fail(f"run/call record already exists: {run_dir}; use a new run-id and call-id")
    submitted_at = now_utc()
    prompt = args.input_file.read_text(encoding="utf-8")
    if args.api_mode == "responses":
        payload = {
            "model": args.actual_model,
            "input": [{"role": "user", "content": [{"type": "input_text", "text": prompt}]}],
            "thinking": {"type": "disabled"},
        }
    else:
        payload = {
            "model": args.actual_model,
            "messages": [{"role": "user", "content": prompt}],
            "enable_thinking": False,
            "response_format": {"type": "json_object"},
        }
    if args.stream:
        payload["stream"] = True
    write_json(request_path, redact(payload))

    result, error_class, received_at, elapsed_ms = "failed", None, None, None
    output_ids: list[str] = []
    usage: dict[str, Any] | None = None
    calculated_cost: float | None = None
    raw_response: Any = {"status": "not_submitted"}
    try:
        started = time.monotonic()
        if args.sample_response:
            raw_response = read_json(args.sample_response)
        else:
            endpoint = args.endpoint or os.environ.get("STAGE0_TEXT_ENDPOINT")
            api_key = os.environ.get("DASHSCOPE_API_KEY") or os.environ.get("STAGE0_TEXT_API_KEY")
            if not endpoint or not api_key:
                fail(
                    "real request requires STAGE0_TEXT_ENDPOINT and DASHSCOPE_API_KEY "
                    "(or legacy STAGE0_TEXT_API_KEY); no request was sent"
                )
            raw_response = (
                post_streaming_json(endpoint, api_key, payload, args.timeout_seconds)
                if args.stream else post_json(endpoint, api_key, payload, args.timeout_seconds)
            )
        elapsed_ms = round((time.monotonic() - started) * 1000)
        received_at = now_utc()
        candidate_usage = raw_response.get("usage") if isinstance(raw_response, dict) else None
        if isinstance(candidate_usage, dict):
            usage = candidate_usage
            prompt_tokens = candidate_usage.get("prompt_tokens", candidate_usage.get("input_tokens"))
            completion_tokens = candidate_usage.get("completion_tokens", candidate_usage.get("output_tokens"))
            if (args.input_cny_per_million is not None and isinstance(prompt_tokens, int)
                    and isinstance(completion_tokens, int)):
                calculated_cost = round(
                    prompt_tokens * args.input_cny_per_million / 1_000_000
                    + completion_tokens * args.output_cny_per_million / 1_000_000,
                    8,
                )
        structured = unwrap_structured_response(raw_response)
        write_json(output_path, structured)
        output_ids = [f"ART-{args.call_id[5:]}"]
        result = "success"
    except Exception as exc:  # The ledger must preserve a safe failure record.
        error_class = classify_http_error(exc)
        raw_response = {"error": str(exc), "errorClass": error_class}
        received_at = now_utc()
    write_json(response_path, redact(raw_response))

    ledger = {
        "runId": args.run_id, "callId": args.call_id, "step": "text_analysis",
        "evidenceEligibility": "eligible",
        "provider": {"track": args.track, "name": args.provider, "region": args.region,
                     "officialEvidenceRef": args.official_evidence_ref},
        "model": {"plannedId": args.planned_model, "actualId": args.actual_model,
                  "version": args.model_version, "substitution": {"used": args.planned_model != args.actual_model,
                  "reason": "explicit CLI model differs from plan" if args.planned_model != args.actual_model else None}},
        "input": {"assetVersion": args.asset_version, "sha256": sha256_file(args.input_file),
                  "promptVersion": args.prompt_version, "panelId": None},
        "request": {"submittedAt": submitted_at, "redactedRequestRef": str(request_path), "vendorRequestId": None},
        "response": {"receivedAt": received_at, "redactedResponseRef": str(response_path), "errorClass": error_class},
        "retryOfCallId": None, "outputArtifactIds": output_ids or [f"ART-{args.call_id[5:]}-NONE"],
        "timing": {"elapsedMs": elapsed_ms},
        "usage": usage,
        "cost": {"currency": "CNY", "amount": calculated_cost, "cnyAmount": calculated_cost,
                 "pricingEvidenceRef": args.pricing_evidence_ref,
                 "calculation": "published per-million token rates × provider-returned usage; excludes account discounts, free quota and tax"},
        "result": result,
        "humanReview": {"reviewer": "pending", "conclusion": "pending", "notes": "Offline/sample result is not real-model evidence."},
    }
    write_json(ledger_path, ledger)
    print(json.dumps({"ledger": str(ledger_path), "result": result, "errorClass": error_class,
                      "usage": usage, "calculatedDirectCostCny": calculated_cost}, ensure_ascii=False))
    return 0 if result == "success" else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ValueError as exc:
        print(f"stage-0 text validator: {exc}", file=sys.stderr)
        raise SystemExit(2)
