# 사내 통합검색 (ERP Console)

Jira, Confluence, Google Workspace(Drive, Docs 등)의 데이터를 한 곳에서 통합하여 검색할 수 있는 사내 통합검색 시스템입니다.

사이트 주소: https://erp-console.vercel.app/search


## 기능
- **Atlassian 연동**: Jira 이슈와 Confluence 페이지 통합 검색 (OAuth 2.0 지원)
- **Google Workspace 연동**: Google Drive, Docs, Sheets, Slides 파일 검색 (OAuth 2.0 지원)

Jira Service Management에서 생성된 고객 문의도 Jira 이슈이므로 별도 연결 없이 회사 Jira 검색 결과에 포함됩니다.

선택 기능인 AI 검색은 사내망 또는 VPN에서 브라우저가 별도 VM의 API에 직접 연결합니다. 허용된 Google 계정만 검색어 생성과 결과 요약을 사용할 수 있습니다. 웹의 `NEXT_PUBLIC_AI_SEARCH_URL`을 비워 두면 일반 검색만 동작합니다. [VM 설치와 접근 권한 설정](services/internal-ai-search/README.md)을 참고하세요.

## 개발 서버 실행 방법

```bash
Copy-Item .env.example .env.local
npm ci
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)으로 접속하세요.

## 환경변수

필요한 환경변수 전체 목록과 설명은 [`.env.example`](.env.example)에 있습니다. 로컬에서는 이 파일을 `.env.local`로 복사한 뒤 실제 값을 입력하고, Vercel에서는 Project Settings의 Environment Variables에 같은 이름으로 등록합니다.

- `NEXT_PUBLIC_` 접두사가 있는 값은 브라우저에 공개됩니다. Client ID와 서버 URL처럼 공개 가능한 값만 사용합니다.
- `ATLASSIAN_CLIENT_SECRET`과 `MATTERMOST_CLIENT_SECRET`은 서버 전용 비밀값입니다.
- 실제 `.env.local`, Client Secret, access token은 Git에 커밋하지 않습니다.
- 환경변수를 변경한 후에는 로컬 개발 서버를 재시작하고 Vercel을 다시 배포해야 합니다.

---

## INFO 조회 설정

검색 화면의 **도구 → INFO 조회** 또는 `/info`에서 직원용 Notion 자료를 조회합니다. 직원은 통합검색의 연결 관리에서 회사 Confluence 계정을 연결합니다. 기존 Confluence OAuth 범위를 사용합니다.

1. 직원 그룹만 조회할 수 있는 회사 Confluence 페이지를 정합니다. 게스트 또는 익명 열람이 가능한 페이지는 사용하지 않습니다. 회사 Confluence 사이트의 Cloud ID를 `INFO_CONFLUENCE_CLOUD_ID`에, 페이지 주소의 `/pages/` 뒤 숫자를 `INFO_CONFLUENCE_PAGE_ID`에 넣습니다. Cloud ID는 [Atlassian의 연결된 사이트 조회 안내](https://developer.atlassian.com/cloud/oauth/getting-started/making-calls-to-api/)를 참고합니다.
2. Notion에 `INFO 공유용` 데이터베이스를 준비합니다. 속성은 `종류`(제목), `분류`(선택), `링크`(URL), `텍스트`(텍스트) 네 개로 구성하고 직원에게 보여 줄 자료만 넣습니다. 원본 INFO의 계정 정보는 복사하지 않습니다. **Manage data sources**에서 해당 데이터 소스 ID를 복사해 `INFO_NOTION_DATA_SOURCE_ID`에 넣습니다.
3. Notion에 콘텐츠 읽기 권한을 가진 내부 연결을 만들고 `INFO 공유용` 데이터베이스만 연결합니다. 토큰을 서버 전용 `INFO_NOTION_TOKEN`에 저장합니다. [Notion 데이터 소스 조회 안내](https://developers.notion.com/reference/query-a-data-source)
4. 설정을 반영한 뒤 직원 계정의 화면 조회와 비인가 계정·미연결 상태의 API 직접 접근을 각각 확인합니다.

## ⚙️ Atlassian (Jira/Confluence) 설정 가이드

시스템에서 '간편 로그인(OAuth)'을 사용하기 위해서는 Atlassian Developer Console에서 앱을 등록해야 합니다.

### 1. 환경 변수 설정
프로젝트 최상단의 `.env.example` 파일을 복사하여 `.env.local` 파일을 만들고, 아래의 `Client ID`와 `Secret`을 입력합니다. (값을 채우려면 아래 2번 과정을 진행해야 합니다.)

```env
NEXT_PUBLIC_ATLASSIAN_CLIENT_ID=여기에_발급받은_Client_ID_입력
ATLASSIAN_CLIENT_SECRET=여기에_발급받은_Client_Secret_입력
NEXT_PUBLIC_ATLASSIAN_JIRA_SITE_URL=https://회사-jira.atlassian.net
NEXT_PUBLIC_ATLASSIAN_CONFLUENCE_SITE_URL=https://회사-confluence.atlassian.net
```

Jira와 Confluence가 서로 다른 Atlassian 계정을 사용하면 각각 한 번씩 연결합니다. ERP Console은 연결마다 제품 역할과 로그인한 계정 정보를 저장하고, Jira 연결에는 Jira 검색만, Confluence 연결에는 Confluence 검색만 요청합니다. 이후 access token이 만료되기 전에 refresh token으로 각 연결을 자동 갱신합니다.

**중요**: `.env.local` 파일이 수정된 경우 반드시 터미널에서 `npm run dev` 서버를 종료(Ctrl+C)하고 다시 실행해야 변경된 환경 변수가 적용됩니다.

### 2. Atlassian 앱 생성 및 설정
[developer.atlassian.com/console/myapps/](https://developer.atlassian.com/console/myapps/) 에 접속하여 새 앱(OAuth 2.0 3LO)을 생성합니다.

#### A. 권한(Permissions) 추가
앱 화면 좌측의 **Permissions** 메뉴로 들어가 다음 API를 추가(Add)하고 **Configure**를 눌러 필수 권한들을 체크(Edit Scopes)합니다.

*   **Jira API** (Classic scopes)
    *   `read:jira-work`
*   **Confluence API** (Classic scopes)
    *   `read:confluence-content.all`
    *   `search:confluence` (검색 기능을 위해 필수!)
*   **User identity API**
    *   `read:me`

OAuth 인증 요청에는 리프레시 토큰 발급을 위한 `offline_access`도 포함됩니다. 이 값은 Permissions 화면에서 별도의 API 권한으로 추가하지 않습니다.

#### B. 콜백 주소(Authorization) 등록
좌측 메뉴의 **Authorization** 메뉴에서 `OAuth 2.0 (3LO)` 항목을 추가(Add)합니다.
`Callback URL` 항목에 정확히 아래 주소를 입력하고 저장합니다.
*   `http://localhost:3000/api/auth/atlassian/callback`
*   `https://erp-console.vercel.app/api/auth/atlassian/callback`
*(주의: 브라우저 주소창이 `127.0.0.1:3000`인 상태로 로그인을 시도하면 콜백 주소 불일치 에러가 발생합니다.)*

Vercel 미리보기 배포 주소를 사용하는 경우 해당 배포 주소의 콜백 URL도 별도로 등록해야 합니다. 평소에는 고정 운영 주소인 `https://erp-console.vercel.app`을 사용하세요.

#### C. Client ID 및 Secret 확인
좌측 메뉴의 **Settings** 메뉴로 이동하여 `Client ID`와 `Secret` 값을 복사한 뒤, 1번의 `.env.local` 파일에 붙여넣습니다.

---

## ⚙️ Google Workspace 설정 가이드

Google Drive 검색을 위해서는 Google Cloud Console에서 OAuth 클라이언트 ID를 발급받아야 합니다.

1. [Google Cloud Console](https://console.cloud.google.com/) 접속
2. 새 프로젝트 생성 후 **API 및 서비스 > 사용자 인증 정보**로 이동
3. `OAuth 클라이언트 ID` 생성 (웹 애플리케이션)
4. 승인된 자바스크립트 원본에 `http://localhost:3000` 추가
5. 발급된 클라이언트 ID를 `.env.local`의 `NEXT_PUBLIC_GOOGLE_CLIENT_ID`에 입력

---

## ⚙️ Mattermost 설정 가이드

Mattermost는 Confidential OAuth Client와 ERP Console 서버 중계 방식을 사용합니다. 토큰 교환과 메시지 검색은 ERP Console 서버에서 처리하므로 Mattermost의 브라우저 CORS 허용 설정은 필요하지 않습니다.

필요한 환경변수:

```env
MATTERMOST_BASE_URL=https://mattermost.example.com
MATTERMOST_CLIENT_ID=발급받은_Client_ID
MATTERMOST_CLIENT_SECRET=발급받은_Client_Secret
NEXT_PUBLIC_MATTERMOST_URL=https://mattermost.example.com
NEXT_PUBLIC_MATTERMOST_CLIENT_ID=발급받은_Client_ID
```

Mattermost OAuth 앱에는 사용하는 환경에 맞는 콜백 URL을 등록합니다.

```text
http://localhost:3000/api/auth/mattermost/callback
https://erp-console.vercel.app/api/auth/mattermost/callback
```

Vercel 미리보기 배포에서 OAuth를 테스트한다면 해당 미리보기 주소의 콜백 URL도 별도로 등록해야 합니다.
