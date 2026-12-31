"""Central validation for StockDepth runtime environment variables (additive).

Validation only: no variable's meaning or read location changes. Service
entry points (``stockdepth.api.server`` and ``stockdepth.api.analysis_runner``)
call :func:`validate_server` / :func:`validate_runner` at startup so a
misconfigured environment fails fast with one consolidated, actionable message
instead of surfacing deep inside a run (or as a bare ``int()`` traceback).

Unknown variables are never rejected — forward compatibility with newer
deployments is intentional. Add a row to ``_SPECS`` when exposing a new knob.
"""
from __future__ import annotations

import math
import os
from dataclasses import dataclass
from typing import Callable, Optional


@dataclass(frozen=True)
class _Spec:
    name: str
    kind: str  # 'port' | 'int' | 'positive_int' | 'choice' | 'positive_float' | 'text' | 'bool'
    min_value: Optional[float] = None
    max_value: Optional[float] = None
    choices: Optional[tuple] = None
    description: str = ''

    def check(self, raw: str) -> Optional[str]:
        """Return an error message when ``raw`` is invalid, else None."""
        try:
            if self.kind == 'bool':
                if raw.strip().lower() not in ('true', '1', 'yes', 'on', 'false', '0', 'no', 'off', ''):
                    return f'{self.name}={raw!r} is not a boolean (true/false)'
                return None
            if self.kind in ('port', 'int', 'positive_int', 'choice'):
                value = int(raw)
                if self.kind == 'port' and not 1 <= value <= 65535:
                    return f'{self.name}={raw!r} is not a valid port (1-65535)'
                if self.min_value is not None and value < self.min_value:
                    return f'{self.name}={raw!r} is below the minimum ({self.min_value})'
                if self.max_value is not None and value > self.max_value:
                    return f'{self.name}={raw!r} exceeds the maximum ({self.max_value})'
                if self.kind == 'positive_int' and value < 1:
                    return f'{self.name}={raw!r} must be a positive integer'
                if self.choices is not None and value not in self.choices:
                    return f'{self.name}={raw!r} must be one of {sorted(self.choices)}'
                return None
            if self.kind == 'positive_float':
                value = float(raw)
                if not math.isfinite(value) or value <= 0:
                    return f'{self.name}={raw!r} must be a positive finite number'
                return None
            if self.kind == 'text':
                if not raw.strip():
                    return f'{self.name} is set but empty'
                return None
        except ValueError:
            pass
        return f'{self.name}={raw!r} is not a valid {self.kind}' + (f' — {self.description}' if self.description else '')


_SPECS: tuple[_Spec, ...] = (
    # server.py
    _Spec('STOCKDEPTH_WEB_HOST', 'text', description='listen address'),
    _Spec('STOCKDEPTH_WEB_PORT', 'port', description='analysis API port'),
    _Spec('STOCKDEPTH_RESULTS_DIR', 'text', description='run/report output directory'),
    _Spec('STOCKDEPTH_CACHE_DIR', 'text', description='checkpoint/data cache directory'),
    _Spec('STOCKDEPTH_ANALYST_CONCURRENCY', 'choice', choices=(1, 2, 4),
          description='default analyst concurrency for /api/start'),
    _Spec('STOCKDEPTH_MAX_TOOL_ROUNDS', 'int', min_value=1, max_value=20,
          description='default tool-round budget for /api/start'),
    # analysis_runner.py / providers
    _Spec('STOCKDEPTH_MODEL_MAX_RETRIES', 'int', min_value=0, max_value=5,
          description='SDK retry budget for model calls'),
    _Spec('STOCKDEPTH_JOB_ID', 'positive_int', description='database job id for usage attribution'),
    _Spec('STOCKDEPTH_RATE_LIMIT_DIR', 'text', description='provider rate-limit lock directory'),
    _Spec('STOCKDEPTH_PROVIDER_RPM', 'positive_float', description='default provider requests-per-minute'),
)

# Shared with default_config._ENV_OVERRIDES int/bool coercion; a malformed
# value crashes at import time there, so validate these before importing.
_DEFAULT_CONFIG_INT_SPECS: tuple[_Spec, ...] = (
    _Spec('STOCKDEPTH_MAX_DEBATE_ROUNDS', 'positive_int'),
    _Spec('STOCKDEPTH_MAX_RISK_ROUNDS', 'positive_int'),
    _Spec('STOCKDEPTH_CHECKPOINT_ENABLED', 'bool'),
)

# STOCKDEPTH_PROVIDER_<PROVIDER>_RPM mirrors STOCKDEPTH_PROVIDER_RPM.
_PROVIDER_RPM_PATTERN = 'STOCKDEPTH_PROVIDER_'


def _errors(env: dict) -> list:
    errors = []
    for spec in _SPECS + _DEFAULT_CONFIG_INT_SPECS:
        raw = env.get(spec.name)
        if raw is None or raw == '':
            continue
        message = spec.check(raw)
        if message:
            errors.append(message)
    for name, raw in env.items():
        if name.startswith(_PROVIDER_RPM_PATTERN) and name != 'STOCKDEPTH_PROVIDER_RPM' and raw:
            message = _Spec(name, 'positive_float').check(raw)
            if message:
                errors.append(message)
    return errors


def validate(env: Optional[dict] = None) -> None:
    """Raise ``RuntimeError`` listing every invalid StockDepth variable."""
    errors = _errors(os.environ if env is None else env)
    if errors:
        joined = '\n'.join(f'  - {message}' for message in errors)
        raise RuntimeError('Invalid StockDepth environment configuration:\n' + joined)


def validate_server(env: Optional[dict] = None) -> None:
    """Startup validation for ``stockdepth.api.server`` (full spec set)."""
    validate(env)


def validate_runner(env: Optional[dict] = None) -> None:
    """Startup validation for ``analysis_runner`` subprocesses."""
    validate(env)