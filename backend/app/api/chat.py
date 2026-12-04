from anthropic import Anthropic
from fastapi import APIRouter, Depends, HTTPException

from app.documents import selector
from app.documents.catalog import MUTUAL_NDA, DocumentSpec, get_catalog
from app.documents.conversation import ConversationRequest
from app.documents.generic import service as generic
from app.documents.generic.schemas import DocumentChatRequest, DocumentChatResponse
from app.documents.mutual_nda.schemas import ChatRequest, ChatResponse
from app.documents.mutual_nda.service import run_turn
from app.llm import get_llm_client

# Every route is a plain `def`, so FastAPI runs the blocking Claude call in a worker thread.
# Nothing is stored: each request carries the whole conversation and the current details.
router = APIRouter()


@router.post("/select")
def select(
    request: ConversationRequest,
    client: Anthropic = Depends(get_llm_client),
    catalog: dict[str, DocumentSpec] = Depends(get_catalog),
) -> selector.SelectResponse:
    """Find out which document the user wants. Returns a reply, and the document's id once chosen."""
    return selector.run_turn(client, catalog, request)


@router.post("/chat")
def chat(request: ChatRequest, client: Anthropic = Depends(get_llm_client)) -> ChatResponse:
    """One Mutual NDA chat turn: the conversation so far plus the current fields in, Claude's
    reply and the updated fields out."""
    return run_turn(client, request)


@router.post("/documents/{document_id}/chat")
def document_chat(
    document_id: str,
    request: DocumentChatRequest,
    client: Anthropic = Depends(get_llm_client),
    catalog: dict[str, DocumentSpec] = Depends(get_catalog),
) -> DocumentChatResponse:
    """One chat turn for any other document (the Mutual NDA uses /chat)."""
    spec = catalog.get(document_id)
    if spec is None or document_id == MUTUAL_NDA:
        raise HTTPException(404, "That document isn't available.")
    return generic.run_turn(client, spec, request)
