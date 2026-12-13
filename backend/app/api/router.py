"""All API routes live under /api. Add new feature routers here."""

from fastapi import APIRouter, Depends

from app.api import auth, chat, drafts, health
from app.auth import current_user

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(drafts.router)
# The AI chat is for signed-in users only, so nobody can use Claude anonymously.
api_router.include_router(chat.router, dependencies=[Depends(current_user)])
