"""Offline regression checks. No API access or account required."""
import json
from pathlib import Path
import unittest
from extract import compact, clean_link


def week(day):
    return dict(
        week_start=day, methodology_version="7.2", meta=dict(language="ko", scope="national"),
        question=dict(id="q", slug="sample", text="종이 가게는?", status="active"),
        models=[dict(model_id=i, name=i) for i in ("A","B")],
        responses=[dict(model_id=i, week_start=day, status="ok", response_text="가게",
                        entities=[dict(id="shop", name="가게", role="answer")]*2 +
                                 [dict(id="other", name="문맥에만 나옴", role="context")],
                        citations=[{"url":"https://example.org/news"}]*2)
                   for i in ("A","B")])


class PairTest(unittest.TestCase):
    def setUp(self):
        self.pair = [week(day) for day in ("2026-12-20","2026-12-27")]

    def test_distinct_answer_only(self):
        result = compact(self.pair)
        self.assertEqual(result["names"], {"shop":"가게"})
        self.assertEqual(result["models"][0]["pair"][0],
                         dict(ids=["shop"], links=["https://example.org/news"], omitted=0))

    def test_gap(self):
        self.pair[0]["week_start"] = "2026-12-13"
        self.assertRaises(ValueError, compact, self.pair)

    def test_other_question(self):
        self.pair[1]["question"]["text"] = "다른 질문"
        self.assertRaises(ValueError, compact, self.pair)

    def test_other_country(self):
        self.pair[0]["meta"]["language"] = "en"
        self.assertRaises(ValueError, compact, self.pair)

    def test_new_method(self):
        self.pair[0]["methodology_version"] = "6.7"
        self.assertRaises(ValueError, compact, self.pair)

    def test_duplicate_rows(self):
        resp = self.pair[1]["responses"]
        resp.append(resp[0])
        self.assertIsNone(compact(self.pair)["models"][0]["pair"][1])

    def test_missing_is_not_loss(self):
        self.pair[1]["responses"][0]["status"] = "timeout"
        first = compact(self.pair)["models"][0]["pair"]
        self.assertTrue(first[0]["ids"])
        self.assertIsNone(first[1])

    def test_empty_reply(self):
        self.pair[0]["responses"][0]["response_text"] = " "
        self.assertIsNone(compact(self.pair)["models"][0]["pair"][0])

    def test_links(self):
        self.assertTrue(clean_link("https://example.org/ok"))
        for bad in ("http://example.org/","https://user@example.org/","https://example.org/?token=1","file:///test",None):
            self.assertFalse(clean_link(bad))

    def test_actual_weekly_pairs(self):
        raw = Path(__file__).with_name("weeks.js").read_text(encoding="utf8")
        examples = json.loads(raw.split(" = ",1)[1].strip(";\n"))
        self.assertEqual(len(examples), 3)
        self.assertEqual(sum(bool(r) for x in examples for m in x["models"] for r in m["pair"]), 36)
        data = examples[0]
        for name, expected in (("우정사업본부",(2,2,0)), ("교보문고",(3,2,1))):
            ident = next(k for k,v in data["names"].items() if v==name)
            a,b = [{m["key"] for m in data["models"] if all(m["pair"]) and ident in m["pair"][j]["ids"]}
                   for j in (0,1)]
            self.assertEqual((len(a),len(b),len(a&b)),expected)


if __name__=="__main__":
    unittest.main()
