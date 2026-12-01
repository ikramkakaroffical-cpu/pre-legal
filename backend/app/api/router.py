"""All API routes live under /api. Add new feature routers here."""

from fastapi import APIRouter

from app.api import chat, health

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(chat.router)
