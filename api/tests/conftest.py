"""Tests never spend Sarvam or Lyzr credits, whatever keys are in the local .env."""

import pytest

from app.core.config import settings


@pytest.fixture(autouse=True)
def no_paid_keys(monkeypatch):
    monkeypatch.setattr(settings, "SARVAM_API_KEY", "")
    monkeypatch.setattr(settings, "SARVAM_API_KEY_FALLBACK", "")
    monkeypatch.setattr(settings, "LYZR_API_KEY", "")
