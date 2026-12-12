# Skills ADK

Biblioteca de skills no formato [Agent Skills](https://agentskills.io) para usar em agentes do
Google ADK quando precisarmos. Elas **não** estão ligadas ao assistente do portfólio (aquele agente
não tem ferramentas, por segurança).

| Skill | Padrão | Para quê |
| --- | --- | --- |
| `api-expert` | tool-wrapper | Boas práticas de FastAPI e Pydantic |
| `report-generator` | generator | Relatórios técnicos em Markdown a partir de um template |
| `code-reviewer` | reviewer | Revisão de código Python com severidades |
| `project-planner` | inversion | Entrevista de requisitos antes de planejar |
| `doc-pipeline` | pipeline | Documentação de API a partir de código Python, em 4 etapas |

## Como usar num agente ADK

```python
from pathlib import Path

from google.adk.agents import LlmAgent
from google.adk.skills import load_skill_from_dir
from google.adk.tools.skill_toolset import SkillToolset

SKILLS = Path("skills")
toolset = SkillToolset(skills=[load_skill_from_dir(SKILLS / name) for name in ("code-reviewer", "doc-pipeline")])

agent = LlmAgent(
    name="dev_assistant",
    model="gemini-3.5-flash-lite",
    instruction="Você ajuda o time de desenvolvimento. Use as skills disponíveis quando fizer sentido.",
    tools=[toolset],
)
```

O `SkillToolset` carrega as skills sob demanda: o modelo vê só nome e descrição e abre o
`SKILL.md` e os arquivos de `references/` e `assets/` quando precisa.

## Regras para criar uma skill nova

- Uma pasta por skill, com o mesmo nome do campo `name` (kebab-case).
- `SKILL.md` com frontmatter `name` e `description` (a descrição diz **quando** usar).
- Todo arquivo citado no `SKILL.md` precisa existir. O teste `tests/python/test_skills.py` confere isso.
