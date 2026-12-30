"""Unit tests for HTTP error classification (W4 F7)."""

from __future__ import annotations

import json

import pytest

from stockdepth.api.errors import CATEGORIES, classify_error, public_error_message


class _StatusError(Exception):
    """Stand-in for a provider SDK error carrying an HTTP status."""

    def __init__(self, status_code, message='provider said no'):
        super().__init__(message)
        self.status_code = status_code


def test_categories_are_declared():
    assert set(CATEGORIES) == {'quota', 'rate_limit', 'upstream', 'validation', 'internal'}


def test_validation_errors_keep_their_message():
    error = ValueError('depth must be 1, 3, or 5')
    assert classify_error(error) == 'validation'
    assert public_error_message('validation', str(error)) == 'depth must be 1, 3, or 5'


def test_json_parse_errors_are_validation_not_internal():
    with pytest.raises(json.JSONDecodeError):
        json.loads('{oops')
    try:
        json.loads('{oops')
    except json.JSONDecodeError as error:  # subclass of ValueError
        assert classify_error(error) == 'validation'


def test_quota_errors_are_classified():
    assert classify_error(RuntimeError('insufficient_quota')) == 'quota'
    assert classify_error(RuntimeError('余额不足，请充值')) == 'quota'


def test_rate_limit_precedes_upstream():
    assert classify_error(RuntimeError('HTTP 429: too many requests')) == 'rate_limit'
    assert classify_error(_StatusError(429, 'RateLimitError: slow down')) == 'rate_limit'


def test_provider_status_errors_are_upstream():
    assert classify_error(_StatusError(401, 'invalid api key')) == 'upstream'
    assert classify_error(_StatusError(500, 'upstream boom')) == 'upstream'


def test_unexpected_errors_are_internal_and_generalized():
    error = OSError('cannot read /srv/secret/path/model.json')
    assert classify_error(error) == 'internal'
    message = public_error_message('internal', str(error))
    assert '/srv/secret' not in message
    assert message == public_error_message('internal', 'anything else')


def test_internal_categories_generalize_every_message():
    for category in ('quota', 'rate_limit', 'upstream', 'validation'):
        assert public_error_message(category, 'keep me') == 'keep me'