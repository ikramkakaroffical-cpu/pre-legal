"""One chat turn for any document except the Mutual NDA: ask Claude, then apply its updates."""

from datetime import date

from anthropic import Anthropic

from app.documents.catalog import DocumentSpec
from app.documents.generic.merge import apply_updates, keep_known
from app.documents.generic.prompt import build_system_prompt
from app.documents.generic.schemas import (
    DocumentChatRequest,
    DocumentChatResponse,
    turn_model,
)
from app.llm import ask_structured


def run_turn(client: Anthropic, spec: DocumentSpec, request: DocumentChatRequest) -> DocumentChatResponse:
    current = keep_known(spec, request.fields)
    turn = ask_structured(
        client,
        system=build_system_prompt(spec, request.today or date.today(), current),
        messages=request.api_messages(),
        output_format=turn_model(tuple(spec.keys)),
    )
    fields, updated, confirmed = apply_updates(spec, current, turn.updates)
    return DocumentChatResponse(reply=turn.reply.strip(), fields=fields, updated=updated, confirmed=confirmed)
