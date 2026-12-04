"""One turn of the Mutual NDA chat: ask Claude, then apply its changes."""

from datetime import date

from anthropic import Anthropic
from pydantic import ValidationError

from app.documents.mutual_nda.merge import apply_patch, confirmed_fields
from app.documents.mutual_nda.prompt import build_system_prompt
from app.documents.mutual_nda.schemas import ChatRequest, ChatResponse, NdaTurn
from app.llm import MODEL, LLMBadOutput, LLMRefusal


def run_turn(client: Anthropic, request: ChatRequest) -> ChatResponse:
    try:
        response = client.beta.messages.parse(
            model=MODEL,
            max_tokens=4096,
            system=build_system_prompt(request.today or date.today(), request.fields),
            messages=[message.model_dump() for message in request.messages],
            output_format=NdaTurn,
            output_config={"effort": "medium"},
            # The beta endpoint (vs. the skill's client.messages.parse) is only for this: if Claude
            # declines on safety grounds, the API retries on a fallback model in the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except ValidationError:
        # The SDK checks the reply against NdaTurn inside parse(). Text that isn't valid NdaTurn
        # JSON (a reply cut off by max_tokens, or a plain-text refusal) fails there, before we
        # can look at stop_reason. `from None` keeps the model's text out of error logs.
        raise LLMBadOutput() from None
    # Check for a refusal before reading the answer: a refused reply has no usable output.
    if response.stop_reason == "refusal":
        raise LLMRefusal()
    turn = response.parsed_output
    if turn is None:  # the reply had no text block at all
        raise LLMBadOutput()

    fields, updated = apply_patch(request.fields, turn.updates)
    return ChatResponse(
        reply=turn.reply.strip(),
        fields=fields,
        updated=updated,
        confirmed=confirmed_fields(fields, turn.updates),
    )
