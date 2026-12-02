from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from .config import get_settings
from .store.db import init_db

log = structlog.get_logger()
limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    await init_db(settings.database_url)
    log.info("verity.startup", model=settings.gemini_model)
    yield
    log.info("verity.shutdown")


app = FastAPI(title="Verity API", version="0.1.0", lifespan=lifespan)

settings = get_settings()
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.frontend_origin.split(",") if o.strip()] + ["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes registered after models are ready to avoid import-time model loads
from .api import routes_eval, routes_health, routes_jobs, sse  # noqa: E402
from .api.middleware import security_headers_middleware  # noqa: E402

app.middleware("http")(security_headers_middleware)

app.include_router(routes_health.router, prefix="/api")
app.include_router(routes_jobs.router, prefix="/api")
app.include_router(routes_eval.router, prefix="/api")
app.include_router(sse.router, prefix="/api")
