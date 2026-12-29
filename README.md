# 빠진 이름

[두 주 응답 겹쳐 보기](https://dgkmon-ux.github.io/missing-name/) · [GenRank.com 원래 질문](https://www.genrank.com/ko-kr/q/services-best-general)

서비스 기업을 묻는 같은 질문에서 우정사업본부를 답한 AI는 2026년 12월 20일과 27일 각각 두 곳입니다. 두 주에 공통으로 이 이름을 답한 곳은 없습니다.

|주 시작일|우정사업본부를 답으로 제시한 AI|
|---|---|
|12월 20일|Gemini 3.5 Flash-Lite, GPT-6 Luna|
|12월 27일|Claude Haiku 5.5, Naver AI Tab|

## 주간 보고서를 쓰기 전에

1. ‘두 주 응답 겹쳐 보기’를 누릅니다. 검은 점은 그 AI의 답 목록에 이름이 있음을 뜻합니다.
2. ‘빠짐’을 골라 AI별로 이름의 변화를 살펴봅니다. ‘두 주 답변에 나온 이름 보기’에서는 옆에 있던 이름을 눌러 비교 대상을 바꿀 수 있습니다.
3. ‘인용 링크 비교’에서 기준 주와 비교 주에만 나온 글을 엽니다. 링크는 각 답변 전체에 달려 있어 특정 이름이 빠진 이유를 보여 주지는 않습니다.
4. 확인할 일을 적고 ‘비교 메모 저장’을 누릅니다. 같은 질문과 이름에 관해 여러 AI에 적은 메모가 한 파일에 담깁니다. 탭을 닫으면 저장하지 않은 메모가 사라집니다.
5. ‘링크 복사’로 동료와 같은 질문, 이름, AI를 엽니다. 링크에는 메모가 들어가지 않습니다. 직접 불러온 자료는 공유 기능이 꺼집니다.

## 실행

웹페이지는 로그인이나 설치 없이 열립니다. 저장소를 내려받은 경우에는 해당 폴더에서 다음 명령을 실행하고 [이 컴퓨터에서 열기](http://127.0.0.1:8000/)를 누릅니다. Python 3.10 이상이면 추가 패키지가 필요 없습니다.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

### 내 질문으로 비교하기

공개 예시는 별도 키 없이 동작합니다. 다른 질문을 비교하려면 [본인 키](https://www.genrank.com/api-key)를 로컬 터미널의 환경 변수 `GENRANK_API_KEY`에만 설정합니다. 키를 웹페이지에 입력하거나 파일, 화면 녹화, 저장소에 넣지 마세요. 키를 설정한 환경에서 다음 명령을 실행합니다. 자료는 공개 폴더 밖에 저장합니다.

```sh
python extract.py services-best-general 2026-12-27 ../pair.json
```

마지막 일요일과 그 전 일요일의 한국 전국 자료를 각각 한 번 읽습니다. 식별자는 GenRank.com의 질문 주소에서 마지막 부분입니다. 날짜는 뒤 주의 시작일입니다. 같은 이름의 파일은 덮어쓰지 않습니다. 완성된 JSON을 ‘내 자료 열기’로 선택하세요. 읽은 파일은 서버로 전송되지 않습니다.

### 재현 및 검사

```sh
python -m unittest -v test_extract
```

출처: GenRank.com [API v2](https://www.genrank.com/data/api). 2026년 12월 20일과 27일 한국 전국 자료에서 다음 질문 세 개만 골랐습니다.

- [서비스 기업](https://www.genrank.com/ko-kr/q/services-best-general)
- [전자책 리더기](https://www.genrank.com/ko-kr/q/e-readers-overall-ko)
- [노트와 다이어리](https://www.genrank.com/ko-kr/q/notebooks-planners-offer-value-money-ko)

`extract.py`가 `/api/v2/questions/{slug}/results`에서 같은 질문, 같은 범위, 7일 간격, 같은 집계 방식 주 버전을 확인합니다. 이 예시의 집계 방식은 7.2와 7.3입니다. 세부 방식이 달라질 수 있어 두 시점의 응답 자체를 비교합니다. 자료가 없는 주의 값을 다른 주로 대체하지 않습니다.

`weeks.js`에는 위 질문의 두 주에 대해 `compact`로 만든 비교 자료만 들어갑니다. 답변 전문은 담지 않습니다. `app.js`가 서비스 식별자와 답으로 분류된 항목의 식별자를 맞춥니다. 한 주라도 응답이 없거나 중복되거나 정상 상태가 아니면 해당 AI를 두 주 집계에서 모두 뺍니다. 같은 이름이 여러 번 나와도 서비스별로 한 번만 셉니다. 전체 URL이 같은 HTTPS 링크만 묶으며 민감한 매개변수 등이 있는 주소는 생략합니다. 이 도구에서 세는 횟수는 응답에 나타난 이름의 변화만 보여 줍니다.

## 제작

OpenAI Codex를 사용해 아이디어를 구체화하고 데이터 처리, 화면 설계와 구현, 테스트, 시연 녹화를 진행했습니다. Gemini Neon으로 화면과 설명 문구를 검토했습니다. 글꼴은 [길형진의 Pretendard Variable](https://github.com/orioncactus/pretendard)을 사용했습니다. [글꼴 이용 조건](Pretendard-LICENSE.txt)을 함께 실었습니다.
