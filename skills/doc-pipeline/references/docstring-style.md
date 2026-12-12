# Docstring Style (Google style)

Use Google-style docstrings with triple double quotes. Types come from annotations; repeat them in
`Args` only when the function has no type hints.

## Function template
```python
def fetch_user(user_id: int, *, include_roles: bool = False) -> User:
    """Fetch a user by id.

    Loads the user from the repository and optionally resolves their roles.

    Args:
        user_id: Primary key of the user. Must be positive.
        include_roles: If True, also load the user's roles. Defaults to False.

    Returns:
        The matching user.

    Raises:
        UserNotFoundError: If no user has this id.

    Example:
        >>> fetch_user(42).name
        'Ana'
    """
```

## Rules
1. First line: imperative summary, one line, ends with a period, under 80 characters.
2. Blank line, then an optional paragraph explaining behavior (not implementation).
3. Sections, in this order, only when relevant: `Args`, `Returns` (or `Yields`), `Raises`, `Example`.
4. Every parameter appears in `Args`, including keyword-only ones; say the default and valid range.
5. `Returns` describes meaning, not just the type. Omit it for functions returning `None`.
6. `Raises` lists only exceptions callers should handle.
7. Classes: summary + `Attributes` section for public attributes; document `__init__` args in the class docstring.
8. Modules: a one-paragraph docstring at the top explaining the module's purpose.
9. Examples must be runnable doctests where possible.
