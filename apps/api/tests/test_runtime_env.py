"""Unit tests for the central runtime environment validation (W4 F5)."""

from __future__ import annotations

import importlib

import pytest

import stockdepth.default_config as default_config_module
from stockdepth.runtime_env import validate


def test_valid_environment_passes():
    validate({})
    validate({
        'STOCKDEPTH_WEB_HOST': '127.0.0.1',
        'STOCKDEPTH_WEB_PORT': '8008',
        'STOCKDEPTH_RESULTS_DIR': '/tmp/results',
        'STOCKDEPTH_ANALYST_CONCURRENCY': '4',
        'STOCKDEPTH_MAX_TOOL_ROUNDS': '5',
        'STOCKDEPTH_MODEL_MAX_RETRIES': '2',
        'STOCKDEPTH_JOB_ID': '42',
        'STOCKDEPTH_PROVIDER_RPM': '60',
        'STOCKDEPTH_PROVIDER_QWEN_RPM': '30.5',
        'STOCKDEPTH_PROVIDER_DEEPSEEK_RPM': '15',
    })


def test_invalid_port_is_reported():
    with pytest.raises(RuntimeError, match='STOCKDEPTH_WEB_PORT'):
        validate({'STOCKDEPTH_WEB_PORT': 'not-a-port'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_WEB_PORT'):
        validate({'STOCKDEPTH_WEB_PORT': '70000'})


def test_out_of_range_values_are_reported():
    with pytest.raises(RuntimeError, match='STOCKDEPTH_ANALYST_CONCURRENCY'):
        validate({'STOCKDEPTH_ANALYST_CONCURRENCY': '3'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_MAX_TOOL_ROUNDS'):
        validate({'STOCKDEPTH_MAX_TOOL_ROUNDS': '0'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_MAX_TOOL_ROUNDS'):
        validate({'STOCKDEPTH_MAX_TOOL_ROUNDS': '21'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_MODEL_MAX_RETRIES'):
        validate({'STOCKDEPTH_MODEL_MAX_RETRIES': '-1'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_JOB_ID'):
        validate({'STOCKDEPTH_JOB_ID': 'abc'})


def test_bad_provider_rpm_is_reported():
    with pytest.raises(RuntimeError, match='STOCKDEPTH_PROVIDER_DEEPSEEK_RPM'):
        validate({'STOCKDEPTH_PROVIDER_DEEPSEEK_RPM': '0'})
    with pytest.raises(RuntimeError, match='STOCKDEPTH_PROVIDER_RPM'):
        validate({'STOCKDEPTH_PROVIDER_RPM': 'many'})


def test_all_errors_are_listed_together():
    with pytest.raises(RuntimeError) as excinfo:
        validate({'STOCKDEPTH_WEB_PORT': '99999', 'STOCKDEPTH_MAX_TOOL_ROUNDS': '0'})
    message = str(excinfo.value)
    assert 'STOCKDEPTH_WEB_PORT' in message
    assert 'STOCKDEPTH_MAX_TOOL_ROUNDS' in message


def test_unknown_variables_are_ignored():
    validate({'SOME_FUTURE_KNOB': 'whatever', 'PATH': '/usr/bin'})


def test_empty_values_are_skipped():
    validate({'STOCKDEPTH_WEB_PORT': '', 'STOCKDEPTH_PROVIDER_RPM': ''})


def test_default_config_override_error_names_the_variable(monkeypatch):
    """default_config coercion keeps raising ValueError, now naming the env var."""
    monkeypatch.setenv('STOCKDEPTH_MAX_DEBATE_ROUNDS', 'not-a-number')
    try:
        with pytest.raises(ValueError, match='STOCKDEPTH_MAX_DEBATE_ROUNDS'):
            importlib.reload(default_config_module)
    finally:
        monkeypatch.delenv('STOCKDEPTH_MAX_DEBATE_ROUNDS', raising=False)
        importlib.reload(default_config_module)