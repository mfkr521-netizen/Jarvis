"""Tests for #380 per-invocation persona scope (_resolve_persona)."""

from pathlib import Path

import pytest

from openjarvis.core.config import MemoryFilesConfig
from openjarvis.core.paths import get_config_dir, tenant_context
from openjarvis.prompt.builder import SystemPromptBuilder


def test_empty_persona_passes_through_global_defaults():
    mf = MemoryFilesConfig()
    out = SystemPromptBuilder._resolve_persona(mf)
    assert out.soul_path == mf.soul_path  # unchanged = backward compatible


def test_none_persona_disables_all_files():
    out = SystemPromptBuilder._resolve_persona(MemoryFilesConfig(persona_name="none"))
    assert out.soul_path == "" and out.memory_path == "" and out.user_path == ""


def test_named_persona_resolves_to_personas_dir():
    out = SystemPromptBuilder._resolve_persona(MemoryFilesConfig(persona_name="coder"))
    base = get_config_dir() / "personas" / "coder"
    assert Path(out.soul_path) == base / "SOUL.md"
    assert Path(out.memory_path) == base / "MEMORY.md"
    assert Path(out.user_path) == base / "USER.md"


@pytest.mark.parametrize("bad", ["../etc", "a/b", "..\\win", "/abs", "x/../y"])
def test_path_traversal_rejected(bad):
    with pytest.raises(ValueError):
        SystemPromptBuilder._resolve_persona(MemoryFilesConfig(persona_name=bad))


def test_none_persona_build_does_not_raise(tmp_path, monkeypatch):
    """Regression (#497): `--persona none` resolves to empty file paths; building
    the prompt must not raise IsADirectoryError when those empty paths are read
    (Path("") is "." — reading a directory raised before the empty-path guard).
    """
    import dataclasses

    from openjarvis.core.config import load_config

    monkeypatch.setenv("OPENJARVIS_HOME", str(tmp_path / "home"))
    cfg = load_config(tmp_path / "missing-config.toml")
    mf = dataclasses.replace(cfg.memory_files, persona_name="none")
    builder = SystemPromptBuilder(
        agent_template=cfg.agent.default_system_prompt or "",
        memory_files_config=mf,
        system_prompt_config=cfg.system_prompt,
    )
    out = builder.build()
    assert isinstance(out, str)


def test_default_persona_files_are_isolated_and_cached_per_tenant(
    tmp_path, monkeypatch
):
    from openjarvis.core.config import SystemPromptConfig

    monkeypatch.setenv("OPENJARVIS_HOME", str(tmp_path / "shared"))
    shared_dir = get_config_dir()
    shared_dir.mkdir(parents=True)
    (shared_dir / "MEMORY.md").write_text("shared-memory")

    builder = SystemPromptBuilder(
        agent_template="Jarvis",
        memory_files_config=MemoryFilesConfig(),
        system_prompt_config=SystemPromptConfig(include_current_time=False),
    )
    prompts = {}
    for subject, memory in (
        ("account-one", "one-memory"),
        ("account-two", "two-memory"),
    ):
        with tenant_context(subject):
            user_dir = get_config_dir()
            user_dir.mkdir(parents=True)
            (user_dir / "MEMORY.md").write_text(memory)
            prompts[subject] = builder.build()

    assert "one-memory" in prompts["account-one"]
    assert "two-memory" not in prompts["account-one"]
    assert "two-memory" in prompts["account-two"]
    assert "one-memory" not in prompts["account-two"]
    assert "shared-memory" not in prompts["account-one"]
    with tenant_context("account-one"):
        assert builder.build() == prompts["account-one"]


def test_tenant_does_not_read_persona_files_outside_account_home(tmp_path, monkeypatch):
    from openjarvis.core.config import SystemPromptConfig

    monkeypatch.setenv("OPENJARVIS_HOME", str(tmp_path / "shared"))
    external_user_file = tmp_path / "owner" / "USER.md"
    external_user_file.parent.mkdir()
    external_user_file.write_text("owner-private-profile")
    builder = SystemPromptBuilder(
        agent_template="Jarvis",
        memory_files_config=MemoryFilesConfig(user_path=str(external_user_file)),
        system_prompt_config=SystemPromptConfig(include_current_time=False),
    )

    with tenant_context("account-one"):
        assert "owner-private-profile" not in builder.build()
