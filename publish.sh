#!/bin/sh
# 사이트에 올리기: CV PDF 재생성 → 커밋 → 푸시.  사용법: ./publish.sh "메시지"
set -e
cd "$(dirname "$0")"
# 안전장치: 비공개 글(_writing/private)이 사이트 저장소에 추적되고 있으면 중단
if [ -n "$(git ls-files _writing/private)" ]; then
  echo "중단: _writing/private 의 파일이 사이트 저장소에 추적되고 있습니다. (git rm -r --cached _writing/private)" >&2; exit 1
fi
./_cv/build.sh
git add -A
if git diff --cached --quiet; then echo "변경 사항이 없습니다."; exit 0; fi
git commit -q -m "${1:-Update site}"
git pull -q --rebase origin master   # 휴대폰에서 올린 글이 있으면 먼저 받아 합침
git push -q origin master
echo "→ 푸시 완료. 1~3분 뒤 https://gangilyi.xyz 에 반영됩니다."
