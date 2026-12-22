# 사내 AI 검색 서비스

Vercel의 검색 화면이 VPN 또는 사내망에서 이 API를 직접 호출한다. VM은 Google 인증과 검색어 생성·요약만 처리한다. Node.js 내장 모듈만 사용하므로 별도 npm 패키지 설치가 필요 없다.

## 1. 준비

- VM에 지원 중인 Node.js 22 이상과 전용 일반 사용자 계정을 준비한다. Codex를 root 또는 다른 업무 파일이 있는 계정에서 실행하지 않는다.
- 작업 폴더에 `server.mjs`, `search.mjs`, `model.mjs`와 비공개 `.env`를 둔다. Git을 통해 복사하면 실제 `.env`가 빠지므로 별도 전달한다. 예를 들어 아래 명령은 저장소 루트의 PowerShell에서 전용 계정의 새 폴더로 전송한다. 접속 전 서버의 SSH 호스트 키 지문을 관리자가 확인한 값과 대조한다.

```powershell
$target = '전용계정@사내호스트'
ssh $target 'umask 077 && mkdir "$HOME/erp-ai"'
Set-Location services/internal-ai-search
scp server.mjs search.mjs model.mjs .env "${target}:erp-ai/"
ssh $target 'chmod 600 "$HOME/erp-ai/.env"'
```

- `.env`가 없다면 VM에서 `umask 077` 후 `.env.example`을 복사해 채운다. 운영용 설정은 Git, 브라우저, 공유 문서에 넣지 않는다. Node의 기존 프로세스 환경변수가 파일보다 우선하므로 중복 설정을 피한다.

| VM 환경변수 | 설정 |
|---|---|
| `ERP_ORIGIN` | 브라우저에 보이는 ERP 주소의 스킴과 호스트 및 포트. 경로와 끝 슬래시 제외. 한 개만 지정 |
| `GOOGLE_CLIENT_ID` | ERP의 `NEXT_PUBLIC_GOOGLE_CLIENT_ID`와 동일한 Google 웹 OAuth 클라이언트 ID |
| `AI_ALLOWED_EMAILS` | Google Workspace 또는 Gmail의 인증된 이메일 전체 주소. 쉼표 구분, 빈 목록·와일드카드 거부. 변경 후 API 재시작 |
| `AI_PROVIDER` | `codex`, `ollama`, `openai` 중 하나. 다른 모델로 자동 전환하지 않음 |
| `PORT` | 기본 8787. HTTP 서버는 VM의 127.0.0.1에만 바인딩 |

## 2. 모델 선택

- **Codex 개인 테스트** — 허용 계정 1개만 설정한다. 전용 계정으로 [Codex CLI](https://developers.openai.com/codex/cli/)를 설치하고 `codex login --device-auth` 후 `codex login status`를 확인한다. 서비스와 로그인에 같은 HOME 및 기본 인증 저장소를 사용한다. CLI가 `exec --ignore-user-config --ephemeral`을 지원해야 한다. 인증 캐시를 복사해 배포하거나 여러 사람이 하나의 Plus 계정을 쓰지 않는다. 임시 빈 폴더에서 읽기 전용으로 실행하며 셸 도구, 웹 검색, 다중 에이전트를 끈다. 서비스 자체에 파일·도구 접근이 필요하지 않으므로 MCP·플러그인·훅 및 기타 자격 증명이 없는 격리된 실행 계정을 쓴다. 외부 공개를 금지한다.
- **Ollama** — `AI_MODEL`과 `OLLAMA_URL`에 실제 설치된 모델명과 전체 `/api/chat` 주소를 넣는다. 로컬 loopback 이외의 경로는 HTTPS가 필요하다. 저장소의 Ollama 게이트웨이를 사용한다면 `OLLAMA_API_KEY`에 서비스 키를 등록한다. 게이트웨이가 모델을 지정하며 모델의 JSON 형식 준수 여부를 실제 답변으로 확인한다.
- **OpenAI API** — `AI_MODEL`과 서버 전용 `OPENAI_API_KEY`를 설정한다. Responses API의 JSON 모드를 지원하는 모델을 쓴다. API는 별도 과금된다.

Codex와 OpenAI API 사용 시 질문과 발췌문이 외부로 전송된다. 사내 자료의 외부 처리 허용 여부를 확인한 후 사용한다. 사용자 토큰, 모델 키, 검색 요청 본문을 프록시와 모니터링 로그에 남기지 않는다.

## 3. 실행과 연결 확인

VM의 전용 계정에서 실행한다. 첫 실행 때는 서비스 폴더에서 아래 명령을 사용한다.

```bash
node --env-file=.env server.mjs
```

다른 SSH 세션에서 상태를 확인한다. 첫 호출은 200, 두 번째는 401이어야 한다. 상태 확인은 모델 로그인과 추론을 검사하지 않는다.

```bash
curl -i http://127.0.0.1:8787/healthz
curl -i http://127.0.0.1:8787/v1/capabilities
```

운영 시 전용 계정으로 프로세스 관리자에 등록한다. 실행 파일 경로와 HOME, PATH, 작업 폴더는 실제 로그인 환경에 맞춘다. HTTPS 리버스 프록시에서 해당 호스트의 경로만 중계한다. Nginx의 전용 HTTPS 서버 블록에 넣는 예시다.

```nginx
location ~ ^/(healthz|v1/(capabilities|keywords|summary))$ {
    client_max_body_size 24k;
    proxy_pass http://127.0.0.1:8787;
    proxy_read_timeout 110s;
    proxy_set_header Authorization $http_authorization;
    proxy_set_header Origin $http_origin;
}
```

사내망·VPN에서만 접속하도록 방화벽을 제한한다. 사내 DNS 이름 또는 IP와 인증서 SAN이 일치하고 PC에서 인증서를 신뢰해야 한다. 공개 인터넷에 VM 서버나 모델을 노출하지 않는다. 브라우저로 HTTPS의 `/healthz`에 접속한 다음 ERP 화면에서도 로컬 네트워크 권한과 CORS를 확인한다.

## 4. 웹 설정과 검증

1. 웹의 `NEXT_PUBLIC_AI_SEARCH_URL`에 사내 API의 HTTPS origin을 넣는다. 브라우저 번들에 공개되는 값이며 Google 토큰이 전달될 목적지이므로 관리자가 신뢰하는 고정 주소만 사용한다. 로컬 개발은 서버를 재시작하고 Vercel에서는 재빌드한다. 미설정 시 AI 관련 호출은 없다.
2. 로컬 테스트는 웹과 API의 origin 설정을 한 쌍으로 맞춘다. 예를 들어 웹은 `http://localhost:3000`, 로컬 API는 `http://127.0.0.1:8787`이다. Google 클라이언트에 등록한 origin으로 접속한다. 운영 브라우저가 내부 VM에 접근할 수 있는지는 별도로 확인한다.
3. 기존 Google Drive 연결을 사용한다. Google 토큰은 VM에서 Google tokeninfo와 userinfo에만 보내 발급 대상·만료·계정 ID·이메일 인증 여부를 검사한다. 이메일은 대소문자를 구분하지 않고 전체 주소를 대조한다. Gmail 외에는 Workspace의 hd 정보가 필요하다. 브라우저가 보낸 이메일만으로는 권한을 얻을 수 없다.
4. 허용 계정에서 AI 검색 체크박스를 선택하고 비민감 질문으로 검색한다. 잘못된 계정은 403, 만료·누락 토큰은 401이며 체크박스가 숨겨진다. API 중단·요약 오류·권한 철회도 점검한다.
5. AI 검색을 끄려면 웹 설정을 비우고 재빌드한다. 즉시 차단이 필요하면 VM 서비스를 중지한다.

## 요청과 제한

- `GET /healthz`는 프로세스 상태, `GET /v1/capabilities`는 인증 후 모델 제공자만 반환한다.
- `POST /v1/keywords`는 400자 이하 질문에서 하나의 검색 구문을 만든다. 기존 웹 API가 사용자별 권한, 검색 대상, 기간 및 제외어를 적용한다. 생성된 검색어는 기존 Vercel 검색 요청의 URL에 포함된다. AI가 검색 권한이나 필터를 변경하지 않는다.
- `POST /v1/summary`에는 질문, 관련도 상위 최대 8건의 출처·제목(100자)·발췌문(360자)이 들어간다. 제목 또는 발췌문에 민감 정보가 포함될 수 있다. Google Drive는 현재 파일 제목만 제공한다. 모델이 반환한 번호를 원본 검색 결과에 대조하고 해당 결과의 미리보기를 연다.
- 모델 요청은 프로세스당 동시 1개, 계정당 최근 60초에 12회까지 허용한다. 결과가 있는 검색은 모델을 두 번 호출한다. 한도 초과·동시 사용 시 429를 반환한다. 설정된 모델이 도중에 변경되면 409를 반환한다. 이 제한은 단일 프로세스 기준이며 재시작하면 초기화된다.
- 로컬 회귀 검사는 저장소 루트에서 `node --test tests/ai-search.test.mjs`로 실행한다. 실제 Google, 모델, VM 연결에는 별도 검증이 필요하다.
