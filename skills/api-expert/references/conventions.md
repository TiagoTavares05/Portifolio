# FastAPI Conventions

Cite rules by their ID (e.g. `FA-03`) when reporting violations.

## Project structure
- **FA-01** Split by domain: `routers/`, `schemas/` (Pydantic), `services/` (business logic), `repositories/` (data access). Routers never talk to the database directly.
- **FA-02** One `APIRouter` per domain, mounted in `main.py` with a `prefix` and `tags`.
- **FA-03** Configuration comes from a `pydantic-settings` `BaseSettings` class, loaded once and injected with `Depends`. Never read `os.environ` inside handlers.

## Typing and dependency injection
- **FA-04** Every function has full type annotations, including return types.
- **FA-05** Use `Annotated` for dependencies and parameters: `db: Annotated[Session, Depends(get_db)]`, `limit: Annotated[int, Query(ge=1, le=100)] = 20`.
- **FA-06** Define reusable aliases for common dependencies: `SessionDep = Annotated[Session, Depends(get_db)]`.
- **FA-07** Dependencies that open resources use `yield` and clean up in `finally`.

## Schemas (Pydantic v2)
- **FA-08** Separate input and output models (`UserCreate`, `UserRead`). Never return ORM objects or models that contain secrets.
- **FA-09** Declare `response_model` (or a return annotation) on every route so output is filtered and documented.
- **FA-10** Validate with `Field(...)` constraints (`min_length`, `max_length`, `ge`, `pattern`) instead of manual checks in handlers.
- **FA-11** Use `model_config = ConfigDict(from_attributes=True)` to read ORM objects; use `model_dump()` / `model_validate()`, not v1 methods (`dict()`, `parse_obj()`).

## Routes and HTTP semantics
- **FA-12** Use correct verbs and status codes: `POST` → `201`, `DELETE` → `204`, validation errors → `422`, missing resource → `404`.
- **FA-13** Raise `HTTPException` (or custom exceptions with registered handlers) with a stable, client-safe `detail`. Never leak stack traces or internal messages.
- **FA-14** Paginate list endpoints (`limit`/`offset` or cursor) with an upper bound.
- **FA-15** Version public APIs with a prefix (`/v1`).

## Async
- **FA-16** Use `async def` only when every awaited call is async. Blocking I/O (sync DB drivers, `requests`) goes in a plain `def` route or `run_in_threadpool`.
- **FA-17** Reuse HTTP clients (`httpx.AsyncClient`) through the app lifespan, not per request.
- **FA-18** Use the `lifespan` context manager instead of `@app.on_event`.

## Security
- **FA-19** Secrets come from environment / Secret Manager, never from code or the repo.
- **FA-20** Configure `CORSMiddleware` with an explicit origin list; never `allow_origins=["*"]` together with credentials.
- **FA-21** Authenticate with `OAuth2PasswordBearer` / API key dependencies; authorize inside services, not only in the UI.
- **FA-22** Limit request body size and rate limit public endpoints.

## Testing and quality
- **FA-23** Test with `TestClient` (or `httpx.AsyncClient` + `ASGITransport`) and override dependencies with `app.dependency_overrides`.
- **FA-24** Every route has at least one success test and one failure test.
- **FA-25** Run `ruff` and `mypy` (or `pyright`) in CI.
