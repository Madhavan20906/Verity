import asyncio
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded

from .api.middleware import limiter
from .config import get_settings
from .store.db import init_db
from .store.ttl import cleanup_loop

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    await init_db(settings.database_url)
    log.info("verity.startup", model=settings.gemini_model)
    sweeper = asyncio.create_task(cleanup_loop())  # deletes reports once their 24 hours are up
    yield
    sweeper.cancel()
    log.info("verity.shutdown")


app = FastAPI(title="Verity API", version="0.1.0", lifespan=lifespan)

settings = get_settings()
app.state.limiter = limiter


async def _too_many(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    # "detail" is the field the frontend shows to the user.
    return JSONResponse({"detail": f"Too many checks from your connection ({exc.detail}). Please wait and try again."}, status_code=429)


app.add_exception_handler(RateLimitExceeded, _too_many)  # type: ignore[arg-type]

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
