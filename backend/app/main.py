"""FastAPI entry point: the /api routes plus the statically built frontend."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.config import Settings, get_settings
from app.db import init_db
from app.errors import register_error_handlers


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        init_db(settings.db_path)
        yield

    app = FastAPI(title="Pre-Legal", lifespan=lifespan)
    app.state.settings = settings
    register_error_handlers(app)
    app.include_router(api_router)
    # Mounted last so it only handles paths no API route matched.
    # html=True serves index.html for folders and 404.html for unknown paths.
    if settings.static_dir.is_dir():
        app.mount("/", StaticFiles(directory=settings.static_dir, html=True), name="frontend")
    return app


app = create_app()
