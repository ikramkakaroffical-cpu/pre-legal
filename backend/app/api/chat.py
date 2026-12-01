from anthropic import Anthropic
from fastapi import APIRouter, Depends

from app.documents.mutual_nda.schemas import ChatRequest, ChatResponse
from app.documents.mutual_nda.service import run_turn
from app.llm import get_llm_client

router = APIRouter()


@router.post("/chat")
def chat(request: ChatRequest, client: Anthropic = Depends(get_llm_client)) -> ChatResponse:
    """One chat turn: the conversation so far plus the current fields in, Claude's reply and
    the updated fields out. Nothing is stored. A plain `def`, so FastAPI runs the blocking
    Claude call in a worker thread."""
    return run_turn(client, request)
