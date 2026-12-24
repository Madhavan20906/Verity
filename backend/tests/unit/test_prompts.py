from app.llm import prompts


def test_prompt_templates_format_without_stray_braces():
    prompts.REF_PARSER_USER.format(refs_json="[]")
    prompts.SECTION_FINDER_USER.format(text_tail="x")
    prompts.SUPPORT_JUDGE_USER.format(claim="c", title="t", year=2020, passages="p", authors="a")
    prompts.FIND_SOURCE_QUERY_USER.format(claim="c")


def test_the_judge_is_told_to_judge_only_its_own_part_of_a_multi_citation_sentence():
    assert "ONLY the part attributed to this SOURCE" in prompts.SUPPORT_JUDGE_SYSTEM
    assert "by Hviid, A." in prompts.SUPPORT_JUDGE_USER.format(claim="c", title="t", year=2019, passages="p", authors="Hviid, A.")
