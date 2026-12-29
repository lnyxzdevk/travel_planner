# 여행 일정

macOS·Windows용 오프라인 여행 계획표 앱입니다. 서버나 계정이 필요 없고, 일정은 이 컴퓨터에만 저장됩니다.

[Claude Code](https://claude.com/claude-code)를 사용해 만들었습니다.

## 기능

- **일정**: 날짜별 시간표. 블록을 끌어서 옮기거나 길이를 바꿀 수 있음
- **목록**: 날짜별로 일정을 한눈에 보는 화면
- **비용**: 일차별 비용과 공통 비용(항공·숙소·보험 등), 환율 환산, 이미 결제한 금액과 남은 금액
- **체크리스트**: 준비물과 할 일
- 다크 모드, 인쇄용 레이아웃, 창 너비에 맞춘 반응형 화면
- 외부 글꼴이나 네트워크 요청 없음 (시스템 글꼴만 사용)

## 앱 (macOS · Windows)

여러 여행을 한 창에서 관리하고, 고칠 때마다 자동으로 저장합니다.

- 데이터 위치
  - macOS: `~/Library/Application Support/TripPlanner/Trips/<UUID>.json`
  - Windows: `%APPDATA%\TripPlanner\Trips\<UUID>.json`
- 여행을 지우면 JSON 파일이 휴지통으로 이동합니다.
- **가져오기**(⌘O / Ctrl+O)로 기존 HTML 파일을 불러오고, **HTML로 내보내기**(⇧⌘E / Ctrl+Shift+E)로 가족에게 보낼 파일을 만듭니다.

앱은 정식 서명이 없습니다. 처음 열 때 경고가 나오면:

- macOS: **시스템 설정 › 개인정보 보호 및 보안**에서 "그래도 열기", 또는 `xattr -dr com.apple.quarantine TripPlanner.app`
- Windows: SmartScreen 창에서 **추가 정보 › 실행**

## 개발

필요한 것: Node.js 22+, Rust(`rustup`), macOS에서는 Xcode Command Line Tools.

```sh
npm install
npm test                 # 데이터 정규화·시간 해석·파일 저장 테스트
npm run build            # → dist/index.html (앱 화면)
npm run tauri dev        # 앱을 개발 모드로 실행
npm run tauri build      # → src-tauri/target/release/bundle/ 에 TripPlanner.app, .dmg
```

- 화면: `src/` (React + TypeScript). 빌드하면 JS·CSS가 모두 들어간 `dist/index.html` 한 개가 나오고, 이것이 앱 화면입니다.
- 앱: `src-tauri/` (Rust). 여행 파일 읽기·쓰기, 휴지통, 파일 대화상자, 인쇄를 맡습니다.
- Windows 설치 파일은 GitHub Actions(`.github/workflows/build.yml`)에서 만듭니다. Actions 탭에서 **build › Run workflow**를 실행하면 결과물이 Artifacts로 올라옵니다.

## 면책

개인 프로젝트라 사용 중 생긴 문제에 책임지지 않습니다. 중요한 예약 정보는 따로 보관하세요.

## 라이선스

[PolyForm Noncommercial 1.0.0](LICENSE). 개인적·비상업적 용도로는 자유롭게 쓰고 고치고 나눌 수 있지만, 상업적 이용은 허용하지 않습니다.
