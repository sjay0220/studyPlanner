# 우리 가족 Study Planner

가족용 학습·일정 관리 웹 앱입니다. 기존 디자인 미리보기와 별도의 실행 앱으로 구성했습니다.

## 설치 및 실행

Node.js 및 npm을 설치한 뒤 프로젝트 폴더에서 실행합니다.

```powershell
npm.cmd install
npm.cmd run dev
```

터미널에 표시된 주소(기본 http://localhost:5173)에 접속합니다. Firebase 설정이 없는 상태에서도 부모 및 아이 샘플 화면을 체험할 수 있습니다. 샘플 데이터는 브라우저 IndexedDB에 저장됩니다.

오늘, 캘린더, 공부, 진행상황의 가족 선택 메뉴에서 다른 아이의 기록을 조회할 수 있습니다. 일반 회원은 본인 기록만 변경할 수 있으며 부모님 개인 기록은 조회할 수 없습니다. 관리자는 기존 아이별 관리 권한을 유지합니다. 일정 등록 시 사용하는 일정 설명과 오늘·캘린더에서 입력하는 발생 건별 메모는 따로 저장하며, 공유 일정의 메모는 대상 가족별로 관리합니다. 메모는 입력을 마치고 입력란을 벗어날 때 저장됩니다.

```powershell
npm.cmd run build
npm.cmd run preview
```

## Firebase 설정

1. Firebase 콘솔에서 Spark 요금제 프로젝트를 생성하고 웹 앱을 등록합니다.
2. Authentication에서 이메일/비밀번호 로그인 방식을 활성화합니다.
3. Cloud Firestore 데이터베이스를 생성합니다.
4. `.env.example`을 `.env.local`로 복사하고 웹 앱 설정값을 입력합니다.
5. 관리자 인증 계정을 콘솔에서 생성합니다. Firestore의 `users/{관리자 UID}`에 `name`(문자열), `role`(`admin`), `active`(true), `createdAt`(timestamp)을 등록합니다.
6. 아이 인증 계정을 생성한 후 관리자 로그인 화면의 회원 관리에서 각각 UID와 표시 이름을 등록합니다.

Firebase CLI를 설치하고 프로젝트를 연결한 뒤 규칙과 인덱스를 배포합니다.

```powershell
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules,firestore:indexes
```

Firebase 연결은 실제 프로젝트 계정과 설정값이 필요한 단계입니다. 실사용 전 에뮬레이터에서 가족별 접근 권한과 쓰기 동작을 검증해야 합니다.

일정 유형과 용돈 수입·지출 항목은 각각 `src/planner.js`, `src/allowance.js`의 선택값과 입력 검증에서 관리합니다. 항목을 추가하거나 이름을 변경할 때는 앱 코드만 수정하면 됩니다. Firestore 규칙은 로그인 및 역할 확인, 기록의 소유자·대상 검사와 필수 데이터 형식 및 금액 검증을 담당합니다. 접근 권한이나 데이터 구조의 필수 조건이 변경되는 경우 규칙도 검토하고 배포합니다.

현재 개발 상태는 웹 기능 초안을 샘플 데이터로 구동하는 단계입니다. 실제 Firebase 연동, Security Rules의 세부 권한 검증, 메시지 오프라인 저장·재시도 및 반복 변경의 경계 사례는 추가 검증과 보완이 필요합니다.

## Firebase Emulator

`.env.local`에 테스트 프로젝트 웹 설정 및 `VITE_FIREBASE_EMULATOR=true`를 입력합니다.

```powershell
npx firebase-tools emulators:start --only auth,firestore
```

Emulator UI(http://localhost:4000)에서 테스트 인증 계정과 관리자 사용자 문서를 만든 뒤 앱을 실행합니다.

## 웹 배포

Firebase 프로젝트 설정 및 통합 검증 후 빌드하여 Hosting에 배포합니다.

```powershell
npm.cmd run build
npx firebase-tools deploy --only hosting
```

## Android 앱과 APK

Android 앱은 기존 Android Studio에서 열 수 있는 Capacitor `android` 프로젝트를 사용합니다. 앱 ID는 `com.family.studyplanner`입니다. Android Studio에서 Gradle JDK로 설치되어 있는 JDK 21을 선택하고 Android SDK 36을 사용합니다.

프로젝트 폴더에서 다음 명령을 실행해 웹 앱을 빌드하고 Android Studio 프로젝트와 동기화합니다.

```powershell
npm.cmd ci
npm.cmd run android:sync
npm.cmd run android:open
```

Android Studio에서 `android` 프로젝트의 Gradle 동기화를 마친 다음, Build 메뉴의 Build APK(s)를 선택해 APK를 만듭니다. 기본 테스트 APK는 `android/app/build/outputs/apk/debug/app-debug.apk`에 생성됩니다. APK를 다시 만들 때 웹 앱 코드를 수정했다면 먼저 `npm.cmd run android:sync`를 실행합니다.

웹 앱은 기존 GitHub Pages 작업을 통해 `main` 브랜치 push 후 Pages 사이트에 배포됩니다. 브라우저에서 사이트에 접속해 바로 사용할 수 있습니다. Android 설치 파일은 웹 페이지의 다운로드 파일로 게시하지 않습니다. APK를 만들려면 Android Studio의 Build 메뉴에서 Build APK(s)를 선택합니다. Google Play 배포에는 Android Studio에서 별도의 서명 키를 설정해 서명된 릴리스 APK 또는 AAB를 만들어야 합니다.

Android 로그인에는 웹 앱과 동일한 Firebase Authentication 및 Firestore 프로젝트 설정을 사용합니다. GitHub Pages와 Actions 빌드에는 GitHub 저장소 Actions 변수 `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`를 지정합니다. 로컬 Android 앱에는 `.env.local`의 값을 사용합니다. 앱의 아이콘, 출시용 서명 키와 스토어 등록 설정은 별도로 Android Studio에서 구성합니다. 홈 화면 위젯은 Android 네이티브 기능으로 추후 추가합니다.
