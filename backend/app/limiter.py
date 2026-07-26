"""SlowAPI rate-limiter singleton.

Import ``limiter`` wherever a ``@limiter.limit(...)`` decorator is needed.
Wire the limiter into the FastAPI app in ``main.py``.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address, default_limits=[])
