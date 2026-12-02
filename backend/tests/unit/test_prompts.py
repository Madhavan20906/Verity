from app.llm import prompts


def test_prompt_templates_format_without_stray_braces():
    prompts.REF_PARSER_USER.format(refs_json="[]")
    prompts.SECTION_FINDER_USER.format(text_tail="x")
    prompts.SUPPORT_JUDGE_USER.format(claim="c", title="t", year=2020, passages="p")
    prompts.FIND_SOURCE_QUERY_USER.format(claim="c")
