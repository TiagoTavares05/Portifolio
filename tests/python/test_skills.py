"""Garante que as skills em skills/ carregam no ADK e que todo arquivo citado existe."""

import re
from pathlib import Path

import pytest
from google.adk.skills import load_skill_from_dir
from google.adk.tools.skill_toolset import SkillToolset

SKILLS_DIR = Path(__file__).resolve().parents[2] / "skills"
EXPECTED = {"api-expert", "report-generator", "code-reviewer", "project-planner", "doc-pipeline"}
SKILL_DIRS = sorted(p for p in SKILLS_DIR.iterdir() if (p / "SKILL.md").is_file())


def test_all_expected_skills_exist():
    assert {p.name for p in SKILL_DIRS} == EXPECTED


@pytest.mark.parametrize("skill_dir", SKILL_DIRS, ids=lambda p: p.name)
def test_skill_loads_in_adk(skill_dir):
    skill = load_skill_from_dir(skill_dir)
    assert skill.frontmatter.name == skill_dir.name
    assert skill.frontmatter.description.startswith(skill.frontmatter.description[:1].upper())
    assert "Use when" in skill.frontmatter.description
    assert skill.instructions.strip()


@pytest.mark.parametrize("skill_dir", SKILL_DIRS, ids=lambda p: p.name)
def test_referenced_files_exist(skill_dir):
    text = (skill_dir / "SKILL.md").read_text(encoding="utf-8")
    for ref in re.findall(r"'((?:references|assets|scripts)/[^']+)'", text):
        assert (skill_dir / ref).is_file(), f"{skill_dir.name}: {ref} não existe"


def test_toolset_accepts_all_skills():
    toolset = SkillToolset(skills=[load_skill_from_dir(p) for p in SKILL_DIRS])
    assert toolset is not None
