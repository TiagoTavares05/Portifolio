# Documentation Quality Checklist

Report each item as ✅ pass or ❌ fail with the symbols that fail.

## Coverage
- [ ] Every public module, class, function, method and constant is documented (public = no leading underscore, or listed in `__all__`).
- [ ] Module overview explains purpose and main entry points.

## Accuracy
- [ ] Every parameter has a type (from annotation or docstring) and a description.
- [ ] Defaults and valid ranges are stated.
- [ ] Return values are described; generators document `Yields`.
- [ ] Raised exceptions match the code.
- [ ] Signatures in the doc match the source exactly.

## Usability
- [ ] At least one usage example per public function or method.
- [ ] Examples are runnable and their outputs are correct.
- [ ] Cross-references link related symbols.
- [ ] No internal/private implementation details leaked.

## Format
- [ ] Follows `docstring-style.md`.
- [ ] Follows the structure in `api-doc-template.md`.
- [ ] Consistent terminology and tense; no TODO placeholders.
