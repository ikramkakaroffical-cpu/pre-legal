import pytest

from app import config


@pytest.fixture
def fresh_settings(monkeypatch, tmp_path):
    """get_settings() with a clean cache and no real .env file."""
    monkeypatch.setattr(config, "ROOT_ENV_FILE", tmp_path / "missing.env")
    config.get_settings.cache_clear()
    yield config.get_settings
    config.get_settings.cache_clear()


def test_reads_the_api_key_from_the_environment(monkeypatch, fresh_settings):
    monkeypatch.setenv("CLAUDE_API_KEY", "test-key")
    assert fresh_settings().claude_api_key == "test-key"


def test_a_blank_api_key_counts_as_missing(monkeypatch, fresh_settings):
    monkeypatch.setenv("CLAUDE_API_KEY", "")
    assert fresh_settings().claude_api_key is None


def test_loads_the_key_from_a_dotenv_file(monkeypatch, tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("CLAUDE_API_KEY=from-file\n")
    monkeypatch.delenv("CLAUDE_API_KEY", raising=False)
    monkeypatch.setattr(config, "ROOT_ENV_FILE", env_file)
    config.get_settings.cache_clear()
    try:
        assert config.get_settings().claude_api_key == "from-file"
    finally:
        config.get_settings.cache_clear()
        monkeypatch.delenv("CLAUDE_API_KEY", raising=False)  # load_dotenv set it; undo
