# Firebase Cost Inspector

Local source review for modular Firestore Web SDK projects. No Firebase credentials or app execution. The HTML report includes an independent Korean-language scenario calculator.

## Quick start (Node 22+)

```sh
npm ci --ignore-scripts
npm test
npm run demo
node inspect.js ../my-game/src --report review.html
```

Open the new HTML file locally. Choose a fresh filename on each run. JSON on stdout includes file paths and line numbers. Review before sharing. Use --fail in CI to exit 2 on findings. Invalid syntax or no input files exits 1. Use npm test to run the fixture checks.

## Review guide

- LOOP / REPEAT — inspect calls inside loops or direct interval, map and forEach callbacks. Measure frequency before changing persistence.
- BOUND — inline collection or query without a visible limit. Paginate if the UI only needs a subset.
- CLEANUP — discarded listener handle. Save it and call it when the screen closes.
- DUPLICATE — same textual subscription target in one function. Check whether lifetimes overlap. This does not establish extra billing.

Uses a TypeScript syntax tree for JS, JSX, TS and TSX. Supports named aliases and namespace ES imports. No symbol resolution, cross-file tracing, wrappers, Admin SDK or runtime telemetry. Shadowed names and dynamic references can cause incorrect or missed findings. Hidden directories, build, dist, coverage, node_modules and symlinks are skipped during traversal.

## 한국어 사용법

위 명령으로 설치 및 테스트 후 demo.html을 열어 보세요. 예제는 실행용 게임이 아닌 분석용 코드입니다. 실제 프로젝트는 ../my-game/src 대신 소스 폴더 경로를 지정하세요. 경고는 수동 검토 후보입니다.

일 읽기 = 일 사용자 × 세션 수 × (쿼리 수 × 최대(1, 반환 문서 수) + 추가 읽기). 일 쓰기 = 일 사용자 × 세션 수 × 세션당 쓰기. 각각 일 무료 한도를 차감하고 0 미만은 0으로 처리한 뒤 10만 건당 단가를 적용하고 기간을 곱합니다. 예제에서는 무료 한도 0, 30일 기준 4.14입니다.

일정한 사용량을 가정합니다. 단가는 예시이며 실제 지역별 단가와 무료 한도를 확인하세요. 재연결·규칙 평가 등 추가 읽기는 직접 입력합니다. 인덱스, 삭제, 저장 공간, 트래픽, 세금은 제외합니다. 실제 청구액은 Firebase 콘솔에서 확인하세요.

[Firestore billing reference](https://firebase.google.com/docs/firestore/pricing)

## Contributing

Include a minimal sanitized fixture, expected rule and a regression test. Never include credentials or production data. MIT licensed.
