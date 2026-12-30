"""Error classification for the analysis engine's HTTP surface (W4 F7).

Wire-compatible by design: ``/api/*`` responses keep the frozen
``{error: <string>}`` shape and the existing status codes. Classification is
used to (a) log failures with a machine-readable category and (b) replace
*genuinely internal* failure messages (OSError paths, KeyError, SDK-internal
tracebacks) with a generic sentence, so unexpected details never reach the
worker-persisted job error text. Validation messages (our own, user-actionable)
and provider-facing messages (quota/rate-limit/upstream status text) keep their
existing content; API keys stay redacted by the caller before use.
"""
from __future__ import annotations

import re

from stockdepth.api.usage import is_quota_exhausted

# Categories, in check order. Keep the tuple order meaningful: the first match
# wins and callers may rely on precedence for quota/rate-limit routing.
CATEGORIES = ('quota', 'rate_limit', 'upstream', 'validation', 'internal')

_RATE_LIMIT_PATTERN = re.compile(r'(rate.?limit|too many requests|\b429\b)', re.IGNORECASE)

_INTERNAL_MESSAGE = ('Internal engine error while processing the request. '
                     'Check the analysis API service log for details.')


def classify_error(error: BaseException) -> str:
    """Return a machine-readable category for ``error``.

    Precedence: quota (billing) → rate limit → upstream (provider SDK errors
    carrying an HTTP status) → validation (our own ValueError messages) →
    internal (anything else).
    """
    text = str(error)
    if is_quota_exhausted(error):
        return 'quota'
    if _RATE_LIMIT_PATTERN.search(text):
        return 'rate_limit'
    status = getattr(error, 'status_code', None)
    if status is None:
        status = getattr(error, 'status', None)
    if isinstance(status, int):
        return 'upstream'
    if isinstance(error, ValueError):
        return 'validation'
    return 'internal'


def public_error_message(category: str, message: str) -> str:
    """Response-safe error text for a classified error.

    Internal categories are generalized; every other category passes the
    (already key-redacted by the caller) message through unchanged.
    """
    if category == 'internal':
        return _INTERNAL_MESSAGE
    return message