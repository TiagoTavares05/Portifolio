# Python Review Checklist

Default severity is in brackets; raise or lower it based on real impact.

## Correctness
- **C1** [error] Mutable default arguments (`def f(x=[])`).
- **C2** [error] Bare `except:` or `except Exception: pass` that hides failures.
- **C3** [error] Off-by-one, wrong comparison (`is` vs `==` for values), integer/float division mistakes.
- **C4** [error] Resources not closed (files, sockets, DB sessions) — use `with`.
- **C5** [error] Shared mutable state across threads/async tasks without synchronization.
- **C6** [warning] `None` not handled where a function can return it.
- **C7** [warning] Async code calling blocking I/O (`time.sleep`, `requests`) inside `async def`.

## Security
- **S1** [error] Secrets, tokens or passwords in code, logs or error messages.
- **S2** [error] SQL built with string formatting; use parameters.
- **S3** [error] `eval`/`exec`/`pickle.loads`/`yaml.load` on untrusted input; `subprocess` with `shell=True` and user data.
- **S4** [error] Untrusted input reaching file paths without validation (path traversal).
- **S5** [warning] Missing input validation or size limits at system boundaries.
- **S6** [warning] HTTP calls without timeouts; TLS verification disabled.

## Design (OOP and architecture)
- **D1** [warning] Function or class with more than one responsibility; functions longer than ~40 lines.
- **D2** [warning] Business logic mixed with I/O (HTTP, DB, files) — separate layers and inject dependencies.
- **D3** [warning] Concrete dependencies instantiated inside classes instead of injected (hurts testing).
- **D4** [info] Inheritance used where composition is simpler.
- **D5** [info] Duplicate logic that should be a shared function.
- **D6** [info] Data containers that should be `@dataclass(frozen=True)` or Pydantic models.

## Readability and style
- **R1** [warning] Missing type hints on public functions.
- **R2** [info] Names that don't reveal intent; single-letter names outside short loops/comprehensions.
- **R3** [info] Magic numbers/strings that should be named constants or Enums.
- **R4** [info] Public functions/classes without docstrings.
- **R5** [info] PEP 8 issues a formatter (`ruff format`) would fix.
- **R6** [info] Commented-out code or stale TODOs.

## Performance
- **P1** [warning] Repeated work inside loops (queries, regex compilation, attribute lookups on hot paths).
- **P2** [info] Using lists for membership tests in hot paths instead of sets/dicts.
- **P3** [info] Loading entire large files/results in memory when streaming would do.

## Tests
- **T1** [warning] New behavior without tests; tests that only cover the happy path.
- **T2** [warning] Tests depending on network, time or order without fakes/fixtures.
- **T3** [info] Assertions too weak to catch regressions (e.g. only `assert result`).

## Scoring guide
- **9–10**: no errors, at most minor info items.
- **7–8**: no errors, a few warnings.
- **5–6**: one error or many warnings.
- **1–4**: multiple errors, security issues, or code that doesn't work.
