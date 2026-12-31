"""Unit tests for the static-serving narrowing (W4 F2, blacklist mode)."""

from __future__ import annotations

from pathlib import Path

import pytest

from stockdepth.api.server import static_path_allowed


@pytest.mark.parametrize('name', [
    'index.html', 'app.js', 'style.css', 'favicon.ico',
    'viewer/assets/app.js', 'notes/readme.md', 'data/config.json',
])
def test_allowed_paths(name):
    assert static_path_allowed(Path('/srv/app/' + name))


@pytest.mark.parametrize('name', [
    'server.py', 'analysis_runner.py', 'usage.PY', 'module.pyd',
    '__pycache__/server.cpython-311.pyc', '__pycache__/notes.pyc',
    '.env', '.hidden/secret.txt', 'viewer/.git/config',
])
def test_rejected_paths(name):
    assert not static_path_allowed(Path('/srv/app/' + name))


# translate_path judges the served-relative portion, so an absolute ancestor
# under a hidden directory (e.g. ~/.local/...) must not taint a valid asset.
@pytest.mark.parametrize('name', ['index.html', 'app.js', 'style.css', 'viewer/app.js'])
def test_relative_served_paths_are_allowed(name):
    assert static_path_allowed(Path(name))


@pytest.mark.parametrize('name', ['server.py', '__pycache__/x.pyc', '.env'])
def test_relative_served_paths_are_rejected(name):
    assert not static_path_allowed(Path(name))