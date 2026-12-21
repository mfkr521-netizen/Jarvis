from __future__ import annotations

import hashlib

import pytest

from openjarvis.core.paths import get_config_dir, get_tenant_subject, tenant_context


def test_config_dir_is_scoped_to_tenant(tmp_path, monkeypatch):
    base = tmp_path / "jarvis"
    monkeypatch.setenv("OPENJARVIS_HOME", str(base))
    monkeypatch.delenv("XDG_DATA_HOME", raising=False)

    expected_user = base / "users" / hashlib.sha256(b"google-sub-1").hexdigest()
    with tenant_context("google-sub-1"):
        assert get_tenant_subject() == "google-sub-1"
        assert get_config_dir() == expected_user

    assert get_tenant_subject() is None
    assert get_config_dir() == base


def test_tenant_context_is_nested_and_restored(tmp_path, monkeypatch):
    monkeypatch.setenv("OPENJARVIS_HOME", str(tmp_path / "jarvis"))
    monkeypatch.delenv("XDG_DATA_HOME", raising=False)

    with tenant_context("first"):
        first_path = get_config_dir()
        with tenant_context("second"):
            assert get_config_dir() != first_path
            assert get_tenant_subject() == "second"
        assert get_config_dir() == first_path
        assert get_tenant_subject() == "first"


def test_tenant_context_rejects_empty_subject():
    with pytest.raises(ValueError, match="Tenant subject"):
        with tenant_context(" "):
            pass
