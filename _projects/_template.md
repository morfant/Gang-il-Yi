---
# 프로젝트 페이지 템플릿
# 이 파일을 복사해서 _projects/<프로젝트-슬러그>.md 로 저장한 뒤 내용을 채워 주세요.
# (파일 이름이 밑줄(_)로 시작하면 사이트 빌드에서 제외됩니다.)
# 필요 없는 항목은 지우거나 주석 처리해도 됩니다.

title: "프로젝트 제목"            # 한국어 제목 (예: "숨겨진 프로토콜")
title_en: "Project Title"        # 영어 제목 (예: "Hidden Protocol")
year: 2024                       # 제작/발표 연도
type: installation               # 작업 유형: performance | installation | sound | research | workshop | web 중 하나
tags: [김지연, 라이브 스트리밍]     # 그래프 뷰(/graph/) 연결용 키워드: 협업자, 기법, 주제. 기존 태그와 같은 표기를 쓰세요
cover: /img/example_0.jpg        # 목록에 표시될 대표 이미지 (img/ 폴더의 정확한 파일명)
medium: "빛 반응 아날로그 오실레이터 77개, 철판, 스피커"   # 매체·재료 (작품 캡션처럼). 페이지 제목 아래와 CV에 표시
medium_en: "77 light-reactive analog oscillators, steel plate, speakers"

media:                           # 임베드할 미디어 (필요한 것만 남기세요). 목록 형식(- )을 지켜 주세요.
  - youtube: "XXXXXXXXXXX"        # 유튜브 영상 ID (주소의 v= 뒤 11글자)
  - soundcloud: "https://soundcloud.com/username/track-name"
  - bandcamp: { album: "123456789" }   # Share/Embed 코드의 album=숫자 (트랙이면 { track: "숫자" })

links:                           # 관련 링크 목록 (제목 + 주소)
  - label: "전시 정보"
    url: "https://example.com/exhibition"
  - label: "리뷰 기사"
    url: "https://example.com/article"

featured: true                   # true 로 설정하면 메인 페이지에 강조 표시

# ── CV 항목 (/cv/ 페이지와 PDF에 자동으로 들어갑니다) ─────────────
cv: exhibition                   # CV 섹션: exhibition | performance | dance | workshop | research | false(CV에서 제외)
period: "2024.10"                # 표시용 기간. "2024.10" / "2024.10 – 11" / "2019.11 – 2020.01" — 항상 연도부터
venue: "문화공간 양, 제주"          # 장소 (한국어)
venue_en: "Culture Space Yang, Jeju"
event: "파라다이스아트랩 쇼케이스 2024"  # 소속 전시·페스티벌·행사명 (없으면 지우세요)
event_en: "Paradise Art Lab Showcase 2024"
# untitled: true                 # 행사 참여일 뿐 따로 작품 제목이 없을 때: CV에서 〈제목〉 없이 행사명(event)으로 시작
role: "사운드 인스톨레이션 (w/ 김지연)"   # 역할·형식·협업자
role_en: "sound installation (with Ji-yeon Kim)"
# draft_stub: true               # 아직 내용이 없는 임시 페이지일 때만 사용
---

여기에 작업 설명을 씁니다. (한국어/영어 자유롭게)

추가 이미지는 아래처럼 넣습니다:

![](/img/example_1.jpg)
![](/img/example_2.jpg)
