"""Build one local pair from GenRank's public read API, never from page HTML."""
import argparse
from datetime import date, timedelta
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode, urlsplit, parse_qsl
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import URLError

API = "https://www.genrank.com/api/v2/"
SOURCE = "https://www.genrank.com/ko-kr/q/"
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,160}")
SENSITIVE = re.compile(r"(^|[_-])(key|sig|auth|session|access|password|token|email|secret)([_-]|$)", re.I)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def retrieve(slug, week):
    if not SLUG.fullmatch(slug):
        raise ValueError("한국 질문 주소의 마지막 영문 식별자를 입력하세요.")
    bearer = os.environ.get("GENRANK_API_KEY")
    if not bearer:
        raise ValueError("이 컴퓨터의 환경 변수 GENRANK_API_KEY가 필요합니다.")
    query = urlencode({"language": "ko", "week": week.isoformat()})
    url = API + "questions/" + slug + "/results?" + query
    req = Request(url, headers={"Authorization": "Bearer " + bearer, "Accept": "application/json"})
    try:
        with build_opener(NoRedirect).open(req, timeout=18) as resp:
            payload = json.load(resp)
    except URLError as err:
        raise ValueError(f"주간 응답을 가져올 수 없습니다. {week} · HTTP {getattr(err,'code','연결 실패')}") from None
    if payload["week_start"] != str(week) or payload["question"]["slug"] != slug:
        raise ValueError("요청한 주 또는 질문과 응답이 일치하지 않습니다.")
    return payload


def clean_link(value):
    """Drop unsafe or ambiguous links. Do not collapse different URLs into one."""
    if not isinstance(value, str) or len(value) > 1600 or re.search(r"[\s\\\x00-\x1f]", value):
        return False
    try:
        parsed = urlsplit(value)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username is not None:
            return False
        if parsed.port not in (None, 443) or not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", parsed.hostname):
            return False
        return not any(SENSITIVE.search(key) for key, _ in parse_qsl(parsed.query, keep_blank_values=True))
    except ValueError:
        return False


def compact(weeks):
    """Retain only the answer IDs, names and vetted outgoing URLs for a single question."""
    if len(weeks) != 2:
        raise ValueError("두 주가 필요합니다.")
    q = weeks[1]["question"]
    dates = [date.fromisoformat(w["week_start"]) for w in weeks]
    if dates[1].weekday() != 6 or dates[1] - dates[0] != timedelta(days=7):
        raise ValueError("연속한 두 일요일이 필요합니다.")
    if not SLUG.fullmatch(q["slug"]):
        raise ValueError("질문 주소가 바르지 않습니다.")
    versions = [str(w["methodology_version"]) for w in weeks]
    if any(not re.fullmatch(r"v?\d+(\.\d+)*", v) for v in versions) or len({v.split(".")[0] for v in versions}) != 1:
        raise ValueError("집계 방식의 주 버전이 일치하지 않습니다.")
    roster, names = {}, {}
    for week in weeks:
        meta, other = week["meta"], week["question"]
        if (meta["language"], meta["scope"], meta.get("region_id"), other.get("region_id")) != ("ko","national",None,None):
            raise ValueError("한국 전국 자료만 비교합니다.")
        if other.get("status") != "active" or any(not q[k] or q[k] != other[k] for k in ("id", "slug", "text")):
            raise ValueError("두 주의 질문이 다르거나 종료됐습니다.")
        for model in week["models"]:
            roster[model["model_id"]] = model["name"]

    def slim(week, ident):
        if not any(m["model_id"] == ident for m in week["models"]):
            return None
        found = [r for r in week["responses"] if r["model_id"] == ident]
        if len(found) != 1:
            return None
        row = found[0]
        if (row.get("status") != "ok" or row.get("week_start") != week["week_start"]
                or not (row.get("response_text") or "").strip() or not isinstance(row.get("entities"), list)):
            return None
        ids = []
        for e in row["entities"]:
            if e.get("role") != "answer":
                continue
            if not e.get("id") or not e.get("name"):
                return None
            names[e["id"]] = e["name"]
            ids.append(e["id"])
        links = list(dict.fromkeys(x.get("url") for x in (row.get("citations") or [])))
        kept = [s for s in links if clean_link(s)]
        return {"ids": sorted(set(ids)), "links": kept, "omitted": len(links)-len(kept)}

    models = [{"name": title, "key": mid, "pair": [slim(w, mid) for w in weeks]} for mid, title in roster.items()]
    if not any(all(row["pair"]) for row in models) or not names:
        raise ValueError("비교할 수 있는 이름이 없습니다.")
    return {"format": "two-weeks-1", "slug": q["slug"], "question": q["text"],
            "dates": list(map(str, dates)), "versions": versions, "names": names, "models": models}


def main():
    parser = argparse.ArgumentParser(description="GenRank.com에서 질문 하나의 두 주를 개인용 파일로 만듭니다.")
    parser.add_argument("slug")
    parser.add_argument("sunday", type=date.fromisoformat, help="뒤 주의 시작일 YYYY-MM-DD")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.sunday.weekday() != 6 or not SLUG.fullmatch(args.slug):
        parser.error("질문 식별자와 뒤 주의 일요일을 확인하세요.")
    if args.output.suffix.lower() != ".json" or args.output.exists():
        parser.error("저장할 새 JSON 파일명을 정하세요.")
    try:
        pair = compact([retrieve(args.slug, args.sunday - timedelta(days=7)), retrieve(args.slug, args.sunday)])
        text = json.dumps(pair, ensure_ascii=False, indent=2)
        if os.environ["GENRANK_API_KEY"] in text:
            raise ValueError("자료에 보호 정보가 들어 있습니다.")
        with args.output.open("x", encoding="utf-8") as f:
            f.write(text + "\n")
    except (ValueError, TypeError, KeyError, OSError) as e:
        parser.error(str(e) if type(e) is ValueError else "응답 형식과 파일 위치를 확인하세요.")


if __name__ == "__main__":
    main()
