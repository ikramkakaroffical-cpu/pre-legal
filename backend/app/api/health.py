from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    """Liveness check, used by the Docker healthcheck and the start scripts."""
    return {"status": "ok"}
