#!/usr/bin/env python3
"""Stdlib-only offline isolation verification for stage0_image_validator.py."""
import json
import os
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(command):
    completed = subprocess.run(command, check=True, capture_output=True, text=True)
    return Path(json.loads(completed.stdout)["record"])


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    prompt = root / "panel-prompt.txt"
    prompt.write_text("脱敏的九斤老太与七斤场景，无文字，9:16。", encoding="utf-8")
    image = root / "stub.svg"
    image.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600"><rect width="900" height="1600" fill="#f4d3a2"/></svg>', encoding="utf-8")
    base = ["python3", str(ROOT / "tools/stage0_image_validator.py"), "--run-id", "S0-20261121-sample-01", "--track", "A", "--provider", "offline-sample", "--region", "local", "--official-evidence-ref", "SUP-LOCAL", "--planned-model", "sample-v1", "--actual-model", "sample-v1", "--model-version", "fixture", "--asset-version", "ASSET-TEST", "--input-file", str(prompt), "--prompt-version", "PROMPT-TEST", "--pricing-evidence-ref", "PRICE-LOCAL", "--output-dir", str(root / "runs"), "--sample-image", str(image)]
    first = json.loads(run(base + ["--call-id", "CALL-001", "--panel-id", "PANEL-01"]).read_text(encoding="utf-8"))
    second = json.loads(run(base + ["--call-id", "CALL-002", "--panel-id", "PANEL-02"]).read_text(encoding="utf-8"))
    before = {"one": (first["output"]["version"], first["output"]["sha256"], first["cost"]), "two": (second["output"]["version"], second["output"]["sha256"], second["cost"])}
    retry = json.loads(run(base + ["--call-id", "CALL-003", "--panel-id", "PANEL-01", "--retry-of-call-id", "CALL-001"]).read_text(encoding="utf-8"))
    records = root / "runs" / "S0-20261121-sample-01" / "records"
    after_one = json.loads((records / "CALL-001.json").read_text(encoding="utf-8"))
    after_two = json.loads((records / "CALL-002.json").read_text(encoding="utf-8"))
    assert retry["step"] == "single_panel_retry" and retry["retryOfCallId"] == "CALL-001"
    assert retry["input"]["panelId"] == "PANEL-01" and retry["output"]["version"] == 2
    assert before["one"] == (after_one["output"]["version"], after_one["output"]["sha256"], after_one["cost"])
    assert before["two"] == (after_two["output"]["version"], after_two["output"]["sha256"], after_two["cost"])
    assert retry["evidenceEligibility"] == "not_eligible" and retry["cost"]["cnyAmount"] is None
    mismatch = subprocess.run(base + ["--call-id", "CALL-004", "--panel-id", "PANEL-02", "--retry-of-call-id", "CALL-001"], capture_output=True, text=True)
    assert mismatch.returncode == 2 and "must match" in mismatch.stderr
    no_credentials = base.copy()
    no_credentials.remove("--sample-image")
    no_credentials.remove(str(image))
    failed = subprocess.run(no_credentials + ["--call-id", "CALL-005", "--panel-id", "PANEL-03"], capture_output=True, text=True, env={key: value for key, value in os.environ.items() if key not in {"STAGE0_IMAGE_ENDPOINT", "STAGE0_IMAGE_API_KEY"}})
    assert failed.returncode == 2
    failed_record = json.loads((records / "CALL-005.json").read_text(encoding="utf-8"))
    assert failed_record["result"] == "failed" and failed_record["response"]["errorClass"] == "validation_tool"
print("stage0 image validator offline isolation verification: PASS")
