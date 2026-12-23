"""The shared Gemini call keeps going when a fallback model dislikes a setting."""

from __future__ import annotations

import pytest
from google.genai import types

from app.services.ai import gemini_call


class Models:
    """The first model is out of quota; the second refuses thinking_budget=0."""

    def __init__(self):
        self.calls = []

    def generate_content(self, model, contents, config):
        self.calls.append((model, config.thinking_config is not None))
        if model == "first":
            raise RuntimeError("429 RESOURCE_EXHAUSTED: You exceeded your current quota")
        if config.thinking_config is not None:
            raise RuntimeError("400 INVALID_ARGUMENT: Request contains an invalid argument.")
        return config.temperature


class Client:
    def __init__(self):
        self.models = Models()


def config(**extra):
    return types.GenerateContentConfig(temperature=0.2, **extra)


def test_a_model_that_refuses_the_thinking_setting_is_asked_without_it():
    client = Client()
    thinking = types.ThinkingConfig(thinking_budget=0)
    answer = gemini_call.generate(
        client, models=["first", "second"], contents="hi", config=config(thinking_config=thinking)
    )
    assert answer == 0.2  # the rest of the settings are kept
    assert client.models.calls == [("first", True), ("second", True), ("second", False)]


def test_any_other_bad_request_is_still_raised():
    class Bad(Models):
        def generate_content(self, model, contents, config):
            self.calls.append(model)
            raise RuntimeError("400 INVALID_ARGUMENT: contents are empty")

    client = Client()
    client.models = Bad()
    with pytest.raises(RuntimeError, match="contents are empty"):
        gemini_call.generate(client, models=["second"], contents="", config=config())
    assert client.models.calls == ["second"]
