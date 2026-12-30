"""Unit tests for the engine bind-host default (W4 F11)."""

from __future__ import annotations

from stockdepth.api.server import resolve_bind_host


def test_default_is_loopback():
    assert resolve_bind_host({}) == '127.0.0.1'


def test_explicit_hosts_pass_through():
    assert resolve_bind_host({'STOCKDEPTH_WEB_HOST': '0.0.0.0'}) == '0.0.0.0'
    assert resolve_bind_host({'STOCKDEPTH_WEB_HOST': '127.0.0.1'}) == '127.0.0.1'
    assert resolve_bind_host({'STOCKDEPTH_WEB_HOST': '10.1.2.3'}) == '10.1.2.3'


def test_empty_or_blank_falls_back_to_loopback():
    # An empty host would bind INADDR_ANY (all interfaces) — never allow it.
    assert resolve_bind_host({'STOCKDEPTH_WEB_HOST': ''}) == '127.0.0.1'
    assert resolve_bind_host({'STOCKDEPTH_WEB_HOST': '   '}) == '127.0.0.1'


def test_unrelated_env_does_not_leak():
    assert resolve_bind_host({'OTHER_HOST': '0.0.0.0'}) == '127.0.0.1'