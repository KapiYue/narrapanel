#!/usr/bin/env python3
"""Stdlib-only offline verification for tools/stage0_text_validator.py."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from stage0_text_validator import assemble_sse_response
from stage0_text_validator import unwrap_structured_response

streamed = assemble_sse_response([
    b'data: {"choices":[{"delta":{"content":"{\\\"scenes\\\":[]"}}]}\n',
    b'data: {"choices":[{"delta":{"content":",\\\"beats\\\":[],\\\"characters\\\":[],\\\"storyboard\\\":[]}"}}]}\n',
    b'data: [DONE]\n',
])
assert json.loads(streamed["choices"][0]["message"]["content"])["scenes"] == []
assert __import__("stage0_text_validator").redact({"usage": {"total_tokens": 42}, "api_key": "secret"}) == {
    "usage": {"total_tokens": 42}, "api_key": "[REDACTED]"
}
responses_payload = {
    "output": [{"content": [{"type": "output_text", "text": json.dumps({
        "scenes": [], "beats": [], "characters": [], "storyboard": [{}, {}, {}, {}]
    })}]}]
}
assert len(unwrap_structured_response(responses_payload)["storyboard"]) == 4

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    source = root / "input.txt"
    source.write_text("脱敏测试输入", encoding="utf-8")
    command = ["python3", str(ROOT / "tools/stage0_text_validator.py"),
        "--run-id", "S0-20261121-sample-01", "--call-id", "CALL-001", "--track", "A",
        "--provider", "offline-sample", "--region", "local", "--official-evidence-ref", "SUP-LOCAL",
        "--planned-model", "sample-v1", "--actual-model", "sample-v1", "--model-version", "fixture",
        "--asset-version", "ASSET-TEST", "--input-file", str(source), "--prompt-version", "PROMPT-TEST",
        "--pricing-evidence-ref", "PRICE-LOCAL", "--input-cny-per-million", "0.8",
        "--output-cny-per-million", "4.8", "--output-dir", str(root / "runs"),
        "--sample-response", str(ROOT / "tools/fixtures/stage0-text-structured-sample.json")]
    completed = subprocess.run(command, check=True, capture_output=True, text=True)
    ledger_path = Path(json.loads(completed.stdout)["ledger"])
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    assert ledger["result"] == "success"
    assert ledger["input"]["sha256"]
    assert ledger["response"]["errorClass"] is None
    assert ledger["usage"] is None
    assert ledger["cost"]["cnyAmount"] is None
    request = json.loads((ledger_path.parent / "requests" / "CALL-001.json").read_text(encoding="utf-8"))
    assert request["enable_thinking"] is False
    assert (ledger_path.parent / "outputs" / "CALL-001.structured.json").is_file()
    charged_response = json.loads((ROOT / "tools/fixtures/stage0-text-structured-sample.json").read_text(encoding="utf-8"))
    charged_response["usage"] = {"prompt_tokens": 1000, "completion_tokens": 500, "total_tokens": 1500}
    charged_path = root / "charged-response.json"
    charged_path.write_text(json.dumps(charged_response), encoding="utf-8")
    charged = command.copy()
    charged[charged.index("CALL-001")] = "CALL-003"
    charged[charged.index("S0-20261121-sample-01")] = "S0-20261121-sample-03"
    charged[charged.index(str(ROOT / "tools/fixtures/stage0-text-structured-sample.json"))] = str(charged_path)
    charged_ledger = Path(json.loads(subprocess.run(charged, check=True, capture_output=True, text=True).stdout)["ledger"])
    charged_record = json.loads(charged_ledger.read_text(encoding="utf-8"))
    assert charged_record["usage"]["total_tokens"] == 1500
    assert charged_record["cost"]["cnyAmount"] == 0.0032
    failed = command.copy()
    failed[failed.index("CALL-001")] = "CALL-002"
    failed[failed.index("S0-20261121-sample-01")] = "S0-20261121-sample-02"
    failed.remove("--sample-response")
    failed.remove(str(ROOT / "tools/fixtures/stage0-text-structured-sample.json"))
    no_credentials_env = os.environ.copy()
    no_credentials_env.pop("STAGE0_TEXT_ENDPOINT", None)
    no_credentials_env.pop("STAGE0_TEXT_API_KEY", None)
    no_credentials_env.pop("DASHSCOPE_API_KEY", None)
    failed_run = subprocess.run(failed, capture_output=True, text=True, env=no_credentials_env)
    assert failed_run.returncode == 2
    failed_ledger = json.loads((root / "runs" / "S0-20261121-sample-02" / "call-ledger.json").read_text(encoding="utf-8"))
    assert failed_ledger["result"] == "failed"
    assert failed_ledger["response"]["errorClass"] == "validation_tool"
print("stage0 text validator offline verification: PASS")
