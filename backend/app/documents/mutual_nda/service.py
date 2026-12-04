"""One turn of the Mutual NDA chat: ask Claude, then apply its changes."""

from datetime import date

from anthropic import Anthropic

from app.documents.mutual_nda.merge import apply_patch, confirmed_fields
from app.documents.mutual_nda.prompt import build_system_prompt
from app.documents.mutual_nda.schemas import ChatRequest, ChatResponse, NdaTurn
from app.llm import ask_structured


def run_turn(client: Anthropic, request: ChatRequest) -> ChatResponse:
    turn = ask_structured(
        client,
        system=build_system_prompt(request.today or date.today(), request.fields),
        messages=request.api_messages(),
        output_format=NdaTurn,
    )
    fields, updated = apply_patch(request.fields, turn.updates)
    return ChatResponse(
        reply=turn.reply.strip(),
        fields=fields,
        updated=updated,
        confirmed=confirmed_fields(fields, turn.updates),
    )
