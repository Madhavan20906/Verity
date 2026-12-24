from app.llm import prompts


def test_prompt_templates_format_without_stray_braces():
    prompts.REF_PARSER_USER.format(refs_json="[]")
    prompts.SECTION_FINDER_USER.format(text_tail="x")
    prompts.SUPPORT_JUDGE_USER.format(claim="c", title="t", year=2020, passages="p", authors="a", part_line="")
    prompts.FIND_SOURCE_QUERY_USER.format(claim="c")


def test_the_judge_is_told_to_judge_only_its_own_part_of_a_multi_citation_sentence():
    assert "ONLY the part attributed to this SOURCE" in prompts.SUPPORT_JUDGE_SYSTEM
    assert "by Hviid, A." in prompts.SUPPORT_JUDGE_USER.format(claim="c", title="t", year=2019, passages="p", authors="Hviid, A.", part_line="")


def test_the_judge_gets_the_part_to_judge_with_the_sentence_as_context():
    assert "PART TO JUDGE" in prompts.SUPPORT_JUDGE_SYSTEM
    text = prompts.SUPPORT_JUDGE_USER.format(claim="whole sentence", title="t", year=2019, passages="p", authors="a",
                                             part_line='PART TO JUDGE: "my part"\n')
    assert 'CLAIM: "whole sentence"\nPART TO JUDGE: "my part"\nSOURCE:' in text
