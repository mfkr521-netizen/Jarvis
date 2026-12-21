"""Render Blueprint stays aligned with settings the server consumes."""

import shlex
from pathlib import Path

import yaml

from openjarvis.cli.serve import serve

RENDER_BLUEPRINT = Path(__file__).resolve().parents[2] / "render.yaml"
RENDER_DOC = Path(__file__).resolve().parents[2] / "docs/deployment/render.md"


def _service() -> dict:
    blueprint = yaml.safe_load(RENDER_BLUEPRINT.read_text(encoding="utf-8"))
    assert set(blueprint) == {"services"}
    assert len(blueprint["services"]) == 1
    return blueprint["services"][0]


def _env_vars(service: dict) -> dict[str, dict]:
    return {item["key"]: item for item in service["envVars"]}


def test_render_selects_cloud_engine_through_the_serve_cli() -> None:
    service = _service()
    args = shlex.split(service["startCommand"])
    assert args == [
        ".venv/bin/jarvis",
        "serve",
        "--host",
        "0.0.0.0",
        "--port",
        "10000",
        "--engine",
        "cloud",
        "--model",
        "gemini-3.5-flash-lite",
    ]
    parsed = serve.make_context("serve", args[2:])
    assert parsed.params["host"] == "0.0.0.0"
    assert parsed.params["port"] == 10000
    assert parsed.params["engine_key"] == "cloud"
    assert parsed.params["model_name"] == "gemini-3.5-flash-lite"
    assert "OPENJARVIS_ENGINE" not in _env_vars(service)
    assert _env_vars(service)["PORT"] == {"key": "PORT", "value": "10000"}
    assert service["buildCommand"] == "bash deploy/render/build.sh"


def test_render_does_not_advertise_an_unconsumed_cors_variable() -> None:
    assert "OPENJARVIS_CORS_ORIGINS" not in _env_vars(_service())


def test_render_public_bind_generates_an_api_key() -> None:
    env = _env_vars(_service())

    assert env["OPENJARVIS_API_KEY"] == {
        "key": "OPENJARVIS_API_KEY",
        "generateValue": True,
    }


def test_render_contract_requires_one_supported_cloud_provider() -> None:
    service = _service()
    env = _env_vars(service)

    assert service["runtime"] == "python"
    assert (RENDER_BLUEPRINT.parents[0] / ".python-version").read_text(
        encoding="utf-8"
    ).strip() == "3.12.16"
    assert service["healthCheckPath"] == "/health"
    assert env["GEMINI_API_KEY"] == {"key": "GEMINI_API_KEY", "sync": False}
    assert env["JARVIS_MULTIUSER_ENABLED"] == {
        "key": "JARVIS_MULTIUSER_ENABLED",
        "value": "true",
    }
    assert env["GOOGLE_CLIENT_ID"] == {"key": "GOOGLE_CLIENT_ID", "sync": False}
    assert env["GOOGLE_CLIENT_SECRET"] == {
        "key": "GOOGLE_CLIENT_SECRET",
        "sync": False,
    }
    assert env["GOOGLE_REDIRECT_URI"] == {
        "key": "GOOGLE_REDIRECT_URI",
        "sync": False,
    }
    # Every sync:false entry is operator-supplied during Blueprint setup.
    assert [
        item["key"] for item in service["envVars"] if item.get("sync") is False
    ] == [
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "GOOGLE_REDIRECT_URI",
        "GEMINI_API_KEY",
    ]


def test_render_free_tier_ephemeral_storage_is_explicitly_documented() -> None:
    service = _service()
    env = _env_vars(service)
    docs = RENDER_DOC.read_text(encoding="utf-8").lower()

    assert service["plan"] == "free"
    assert "disk" not in service
    assert env["OPENJARVIS_HOME"]["value"] == "/opt/render/.openjarvis"
    assert "ephemeral" in docs
    assert "lost" in docs
    assert "persistent disk" in docs
