import type { Lesson } from '../types'

const GO_MOD = `module hello-api

go 1.27

require github.com/google/uuid v1.6.0
`

const MAIN_GO = `package main

import (
	"log"
	"net/http"
	"os"
)

// version은 빌드할 때 -ldflags "-X main.version=..."로 바꾼다.
var version = "dev"

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("hello-api %s listening on :%s", version, port)
	log.Fatal(http.ListenAndServe(":"+port, newMux()))
}
`

const HELLO_GO = `package main

import (
	"encoding/json"
	"net/http"

	"github.com/google/uuid"
)

func newMux() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /hello", helloHandler)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("ok\\n"))
	})
	return withRequestID(mux)
}

// withRequestID는 응답마다 X-Request-ID 헤더를 붙인다. 요청에 있으면 그 값을 그대로 쓴다.
func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if id == "" {
			id = uuid.NewString()
		}
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r)
	})
}

func greeting(name string) string {
	if name == "" {
		name = "world"
	}
	return "hello, " + name
}

func helloHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"message": greeting(r.URL.Query().Get("name")),
		"version": version,
	})
}
`

const HELLO_TEST_GO = `package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestGreeting(t *testing.T) {
	cases := map[string]string{"": "hello, world", "flow": "hello, flow"}
	for in, want := range cases {
		if got := greeting(in); got != want {
			t.Errorf("greeting(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestHelloHandler(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux().ServeHTTP(rec, httptest.NewRequest("GET", "/hello?name=flow", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), \`"message":"hello, flow"\`) {
		t.Errorf("body = %s", rec.Body.String())
	}
	if rec.Header().Get("X-Request-ID") == "" {
		t.Error("X-Request-ID header is missing")
	}
}

func TestHealthz(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux().ServeHTTP(rec, httptest.NewRequest("GET", "/healthz", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "ok\\n" {
		t.Errorf("got %d %q", rec.Code, rec.Body.String())
	}
}
`

const DOCKERFILE = `# syntax=docker/dockerfile:1
FROM golang:1.27-alpine AS build
WORKDIR /src
# 의존성을 받을 Go 모듈 프록시. Nexus를 쓸 때 --build-arg로 바꾼다.
ARG GOPROXY=https://proxy.golang.org,direct
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG VERSION=dev
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=\${VERSION}" -o /out/hello-api .

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /out/hello-api /hello-api
EXPOSE 8080
ENTRYPOINT ["/hello-api"]
`

const DOCKERIGNORE = `.git
*.md
Dockerfile
.dockerignore
`

const GITIGNORE = `# go build로 만든 실행 파일
/hello-api
`

const CURL_OUT = `HTTP/1.1 200 OK
Content-Type: application/json
X-Request-Id: f07f2378-952d-4028-bd56-390ffaf51dc7
Date: Fri, 18 Dec 2026 10:41:59 GMT
Content-Length: 42

{"message":"hello, flow","version":"dev"}`

const lesson: Lesson = {
  id: 'cicd-lab-01-sample-app',
  category: 'cicd-lab',
  order: 1,
  section: 'Part1. CI',
  title: '샘플 앱과 로컬 빌드·테스트',
  subtitle: 'hello-api를 만들어 로컬에서 테스트·실행·이미지 빌드까지 하고 GitHub에 올린다',
  related: ['cicd-why', 'cicd-ci-pipeline', 'docker-multistage-build', 'docker-dockerfile-build'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중', 'Homebrew', 'GitHub 계정'],
    cleanup: ['docker rm -f hello   # 저장소, 이미지 hello-api:dev, GitHub 저장소는 다음 장에서 쓰므로 남긴다'],
  },
  intro: {
    problem: 'CI가 무엇을 자동으로 해 주는지 알려면, 먼저 사람이 손으로 하던 일을 알아야 한다. 테스트하고, 실행해 보고, 이미지를 만드는 순서를 모르면 워크플로 파일이 왜 그렇게 생겼는지 보이지 않는다.',
    why: [
      '이 장에서 만드는 hello-api는 CI/CD 실습 13장 전체가 쓰는 샘플 앱이다. Go 표준 라이브러리로 만든 작은 HTTP 서버이고, 의존성은 github.com/google/uuid 하나다. 테스트와 멀티스테이지 Dockerfile이 함께 들어 있다.',
      'CI/CD 실습은 장마다 폴더를 새로 만들지 않는다. 저장소 ~/cicd-lab/hello-api 하나를 이어서 고친다. 실습 카드의 파일 경로는 이 저장소 기준이다.',
      '쓰는 버전은 Go 1.27.5, Docker Desktop 4.103.0(Engine 29.10.2), GitHub CLI 2.107.0이다. 최종 이미지는 gcr.io/distroless/static-debian13:nonroot 위에 실행 파일 하나만 얹는다.',
    ],
    goals: [
      'go mod tidy가 모듈 프록시에서 의존성을 받는다',
      'go test로 핸들러를 테스트한다',
      'go run으로 띄운 서버에 curl로 요청한다',
      '멀티스테이지 빌드로 15MB 남짓한 이미지를 만든다',
      '저장소를 GitHub에 올려 다음 장의 CI를 준비한다',
    ],
  },
  nodes: [
    { id: 'dev', label: '내 맥 터미널', kind: 'client', x: 120, y: 100, w: 200, sublabel: 'go · docker · gh' },
    { id: 'repo', label: 'hello-api', kind: 'git', x: 120, y: 300, w: 200, h: 120, sublabel: '~/cicd-lab/hello-api', items: [] },
    { id: 'proxy', label: 'Go 모듈 프록시', kind: 'registry', x: 120, y: 510, w: 200, sublabel: 'proxy.golang.org' },
    { id: 'gotest', label: 'go test', kind: 'pipeline', x: 420, y: 100, w: 200, sublabel: '단위 테스트' },
    { id: 'gorun', label: 'go run', kind: 'pipeline', x: 420, y: 300, w: 200, sublabel: '로컬 서버 :8080' },
    { id: 'buildkit', label: 'BuildKit', kind: 'daemon', x: 420, y: 510, w: 200, sublabel: 'docker build' },
    { id: 'github', label: 'GitHub', kind: 'git', x: 760, y: 100, w: 240, sublabel: 'hello-api 저장소' },
    { id: 'container', label: 'hello', kind: 'container', x: 760, y: 300, w: 240, sublabel: '-p 8080:8080', status: 'removed' },
    { id: 'image', label: 'hello-api:dev', kind: 'image', x: 760, y: 500, w: 240, h: 120, sublabel: '15.3MB', status: 'removed', items: [] },
  ],
  edges: [
    { id: 'dev-repo', from: 'dev', to: 'repo' },
    { id: 'proxy-repo', from: 'proxy', to: 'repo', dashed: true },
    { id: 'repo-gotest', from: 'repo', to: 'gotest' },
    { id: 'repo-gorun', from: 'repo', to: 'gorun' },
    { id: 'repo-buildkit', from: 'repo', to: 'buildkit' },
    { id: 'buildkit-image', from: 'buildkit', to: 'image' },
    { id: 'image-container', from: 'image', to: 'container' },
    { id: 'repo-github', from: 'repo', to: 'github', dashed: true, label: 'git push' },
  ],
  steps: [
    {
      id: 'tools',
      title: 'Go와 GitHub CLI 설치',
      detail: [
        'Go와 GitHub CLI(gh)를 Homebrew로 설치한다. Docker Desktop은 쿠버네티스 실습이나 도커 실습에서 이미 깔았다면 그대로 쓴다.',
        'gh는 GitHub 저장소를 만들고 push 인증을 맡는다. 처음 한 번 gh auth login으로 브라우저 로그인을 해 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'brew install go gh', note: 'Go와 GitHub CLI를 설치한다' },
          { cmd: 'go version', note: 'Go 버전을 본다', output: 'go version go1.27.5 darwin/arm64' },
          { cmd: 'gh auth login', note: 'GitHub.com, HTTPS, 브라우저 로그인을 차례로 고른다. 이미 로그인했다면 건너뛴다' },
          { cmd: 'gh auth status', note: '로그인 상태를 본다. 계정 이름은 사람마다 다르다', output: 'github.com\n  ✓ Logged in to github.com account <your-github-id> (keyring)\n  - Active account: true\n  - Git operations protocol: https' },
          { cmd: 'mkdir -p ~/cicd-lab/hello-api && cd ~/cicd-lab/hello-api', note: '실습 저장소 폴더를 만들고 들어간다. 다음 단계의 파일을 여기에 저장한다' },
        ],
        check: 'go1.27이 나오고 gh auth status에 Logged in이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'dev', kind: 'command', label: 'brew install', description: 'Go 1.27.5와 gh 2.107.0을 설치한다', apply: { nodes: { dev: { status: 'active' } } } },
        { id: 'e2', time: '30s', from: 'dev', to: 'github', kind: 'request', label: 'gh auth login', description: '브라우저로 GitHub에 로그인해 인증을 요청한다', apply: { nodes: { dev: { status: 'idle' } } } },
        { id: 'e3', time: '40s', from: 'github', to: 'dev', kind: 'response', label: '토큰 발급', description: 'GitHub가 발급한 토큰을 gh가 키체인에 저장한다', apply: { nodes: { dev: { sublabel: 'go · docker · gh (로그인됨)' } } } },
      ],
    },
    {
      id: 'code',
      title: '코드와 의존성',
      detail: [
        '앞 단계에서 만든 ~/cicd-lab/hello-api 폴더에 아래 세 파일을 저장한다. main.go는 PORT 환경 변수(기본 8080)로 서버를 띄운다. hello.go에 라우트가 있다. GET /hello는 인사와 버전을 JSON으로, GET /healthz는 ok를 돌려준다. 뒤 장의 쿠버네티스 Probe가 /healthz를 쓴다.',
        'withRequestID는 응답마다 X-Request-ID 헤더를 붙이는 미들웨어다. 이 기능 때문에 외부 모듈 github.com/google/uuid를 쓴다. Nexus 장에서 이 의존성을 프록시로 받아 본다.',
        'version 변수는 빌드할 때 -ldflags로 바꾼다. CI가 커밋 해시를 넣으면 /hello 응답만 보고도 어떤 빌드인지 안다.',
        'go mod tidy는 코드가 import한 모듈을 GOPROXY(기본 proxy.golang.org)에서 받고, 체크섬을 go.sum에 적는다.',
      ],
      lab: {
        files: [
          { path: 'go.mod', lang: 'text', content: GO_MOD },
          { path: 'main.go', lang: 'text', content: MAIN_GO },
          { path: 'hello.go', lang: 'text', content: HELLO_GO },
        ],
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api', note: '위 세 파일을 저장한 저장소 폴더로 들어간다' },
          { cmd: 'go mod tidy', note: 'uuid 모듈을 받고 go.sum을 만든다', output: 'go: downloading github.com/google/uuid v1.6.0' },
          {
            cmd: 'cat go.sum',
            note: '모듈과 go.mod의 체크섬 두 줄이 생겼다',
            output: 'github.com/google/uuid v1.6.0 h1:NIvaJDMOsjHA8n1jAhLSgzrAzy1Hgr+hNrb57e+94F0=\ngithub.com/google/uuid v1.6.0/go.mod h1:TIyPZe4MgqvfeYDBFedMoGGpEw/LqOeaOT+nhxU+yHo=',
          },
        ],
        check: 'go.sum이 생기고 uuid v1.6.0 줄이 두 개 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'dev',
          to: 'repo',
          kind: 'data',
          label: '소스 3개',
          description: 'go.mod, main.go, hello.go를 저장소 폴더에 만든다',
          apply: { nodes: { repo: { status: 'active', items: [{ id: 'src', label: 'main.go · hello.go', tone: 'new' }] } } },
        },
        { id: 'e2', time: '1s', from: 'repo', to: 'proxy', kind: 'request', label: 'uuid v1.6.0', description: 'go mod tidy가 모듈 프록시에 uuid v1.6.0을 요청한다' },
        {
          id: 'e3',
          time: '2s',
          from: 'proxy',
          to: 'repo',
          kind: 'data',
          label: '모듈 + 체크섬',
          description: '모듈을 받아 캐시에 두고 체크섬을 go.sum에 적는다',
          apply: { nodes: { repo: { status: 'idle', items: [{ id: 'src', label: 'main.go · hello.go' }, { id: 'sum', label: 'go.sum', tone: 'new' }] } } },
        },
      ],
    },
    {
      id: 'test',
      title: 'go test로 테스트',
      detail: [
        '테스트는 같은 패키지의 hello_test.go에 둔다. httptest로 가짜 요청을 만들어 서버를 띄우지 않고 핸들러를 검사한다.',
        'TestGreeting은 이름이 없을 때 world로 인사하는지, TestHelloHandler는 응답 본문과 X-Request-ID 헤더를, TestHealthz는 /healthz 응답을 본다. 다음 장의 CI가 바로 이 명령을 실행한다.',
      ],
      lab: {
        files: [{ path: 'hello_test.go', lang: 'text', content: HELLO_TEST_GO }],
        commands: [
          { cmd: 'go vet ./...', note: '흔한 실수를 정적으로 검사한다. 문제가 없으면 아무것도 출력하지 않는다' },
          { cmd: 'go test ./...', note: '모든 패키지의 테스트를 실행한다. 걸린 시간은 매번 다르다', output: 'ok  \thello-api\t0.003s' },
          {
            cmd: 'go test -v ./...',
            note: '테스트 함수별 결과를 본다',
            output: '=== RUN   TestGreeting\n--- PASS: TestGreeting (0.00s)\n=== RUN   TestHelloHandler\n--- PASS: TestHelloHandler (0.00s)\n=== RUN   TestHealthz\n--- PASS: TestHealthz (0.00s)\nPASS\nok  \thello-api\t0.003s',
          },
        ],
        check: 'ok  hello-api가 나오고 PASS가 세 번 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'gotest', kind: 'command', label: 'go test', description: '소스와 테스트를 함께 컴파일해 테스트 바이너리를 만든다', apply: { nodes: { gotest: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'gotest', to: 'gotest', kind: 'control', label: 'PASS ×3', description: 'httptest로 가짜 요청을 보내 세 테스트가 모두 통과한다' },
        { id: 'e3', time: '1s', from: 'gotest', to: 'dev', kind: 'response', label: 'ok', description: '종료 코드 0으로 끝난다. CI는 이 종료 코드로 성공을 판단한다', apply: { nodes: { gotest: { status: 'idle' } } } },
      ],
    },
    {
      id: 'run',
      title: '로컬에서 실행해 보기',
      detail: [
        'go run .은 임시로 컴파일해 바로 실행한다. 서버는 8080 포트에서 요청을 기다린다.',
        '다른 터미널에서 curl -i로 요청하면 상태 줄과 헤더, JSON 본문이 함께 보인다. X-Request-Id 값은 요청마다 다르다. Go는 헤더 이름을 X-Request-Id처럼 정규화해 보낸다.',
      ],
      lab: {
        commands: [
          { cmd: 'go run .', note: '서버를 띄운다. 이 터미널은 열어 두고, 끝나면 Ctrl+C로 멈춘다', output: '2026/12/18 10:41:58 hello-api dev listening on :8080' },
          { cmd: 'curl -i "localhost:8080/hello?name=flow"', note: '새 터미널에서 요청한다', output: CURL_OUT },
          { cmd: 'curl -s localhost:8080/healthz', note: '헬스 체크 경로를 부른다', output: 'ok' },
        ],
        check: 'message가 hello, flow이고 /healthz가 ok면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'gorun', kind: 'command', label: 'go run .', description: '임시 실행 파일을 만들어 8080에서 띄운다', apply: { nodes: { gorun: { status: 'running' } } } },
        { id: 'e2', time: '5s', from: 'dev', to: 'gorun', kind: 'request', label: 'GET /hello', description: 'curl로 name=flow를 넘겨 요청한다' },
        { id: 'e3', time: '5s', from: 'gorun', to: 'dev', kind: 'response', label: '200 JSON', description: 'X-Request-Id 헤더와 함께 인사 JSON을 돌려준다' },
        { id: 'e4', time: '20s', from: 'dev', to: 'gorun', kind: 'control', label: 'Ctrl+C', description: '확인이 끝나면 서버를 멈춘다', apply: { nodes: { gorun: { status: 'stopped' } } } },
      ],
    },
    {
      id: 'image',
      title: '멀티스테이지로 이미지 빌드',
      detail: [
        '첫 스테이지는 golang:1.27-alpine에서 실행 파일을 만든다. go.mod와 go.sum을 먼저 복사하고 go mod download를 해 두면, 소스만 바뀐 빌드에서는 의존성 레이어를 캐시에서 쓴다.',
        'GOPROXY는 빌드 인자다. 기본은 proxy.golang.org이고, Nexus 장에서 --build-arg로 바꾼다. CGO_ENABLED=0으로 C 라이브러리 없이 정적으로 링크한다.',
        '두 번째 스테이지는 distroless static 이미지에 실행 파일 하나만 복사한다. 셸도 패키지 관리자도 없고, nonroot 사용자(UID 65532)로 실행된다. 그래서 이미지가 15MB 남짓이다.',
      ],
      lab: {
        files: [
          { path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE },
          { path: '.dockerignore', lang: 'text', content: DOCKERIGNORE },
        ],
        commands: [
          {
            cmd: 'docker build -t hello-api:dev --build-arg VERSION=dev .',
            note: '이미지를 빌드한다. 처음에는 베이스 이미지를 받느라 1분쯤 걸린다. 해시와 시간은 매번 다르다',
            output: '...\n#14 [build 7/7] RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=dev" -o /out/hello-api .\n#14 DONE 6.8s\n\n#15 [stage-1 2/2] COPY --from=build /out/hello-api /hello-api\n#15 DONE 0.0s\n\n#16 exporting to image\n#16 naming to docker.io/library/hello-api:dev done\n#16 unpacking to docker.io/library/hello-api:dev 0.0s done\n#16 DONE 0.4s',
          },
          { cmd: "docker images hello-api --format '{{.Repository}}:{{.Tag}} {{.Size}}'", note: '만든 이미지와 크기를 본다', output: 'hello-api:dev 15.3MB' },
        ],
        check: 'hello-api:dev가 20MB보다 작으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'buildkit', kind: 'data', label: '빌드 컨텍스트', description: '.dockerignore에 없는 파일을 BuildKit에 보낸다', apply: { nodes: { buildkit: { status: 'active' } } } },
        { id: 'e2', time: '5s', from: 'proxy', to: 'buildkit', kind: 'data', label: 'go mod download', description: 'build 스테이지에서 GOPROXY로 의존성을 받는다' },
        { id: 'e3', time: '15s', from: 'buildkit', to: 'buildkit', kind: 'control', label: 'go build', description: 'CGO 없이 정적 실행 파일을 만들고 버전을 dev로 새긴다' },
        {
          id: 'e4',
          time: '16s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: 'COPY --from',
          description: 'distroless 위에 실행 파일 하나만 얹은 이미지를 만든다',
          apply: {
            nodes: {
              buildkit: { status: 'idle' },
              image: { status: 'idle', items: [{ id: 'base', label: 'distroless static' }, { id: 'bin', label: '/hello-api', tone: 'new' }] },
            },
          },
        },
      ],
    },
    {
      id: 'container',
      title: '컨테이너로 실행',
      detail: [
        '같은 앱을 이번에는 컨테이너로 띄운다. go run과 응답이 같아야 한다. 같으면 이미지가 제대로 만들어진 것이다.',
        'docker logs로 시작 로그를 본다. distroless에는 셸이 없어 docker exec로 들어갈 수 없다. 이것이 공격 표면을 줄이는 대가다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run -d --name hello -p 8080:8080 hello-api:dev', note: '8080 포트로 컨테이너를 띄운다. go run을 멈췄는지 먼저 확인한다. 컨테이너 ID는 매번 다르다', output: 'a67e22fe600adfda2d62558c4e1f08ffb831d3b4e1b4b37d8637371453ef713f' },
          { cmd: 'curl -s "localhost:8080/hello?name=flow"', note: '컨테이너에 요청한다', output: '{"message":"hello, flow","version":"dev"}' },
          { cmd: 'docker logs hello', note: '시작 로그를 본다', output: '2026/12/18 10:41:58 hello-api dev listening on :8080' },
          { cmd: 'docker rm -f hello', note: '확인이 끝나면 지운다. 이미지는 남긴다', output: 'hello' },
        ],
        check: 'go run 때와 같은 JSON이 나오면 된다. 8080을 다른 프로그램이 쓰고 있으면 -p 18080:8080처럼 바꾸고 curl도 그 포트로 보낸다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'image',
          to: 'container',
          kind: 'command',
          label: 'docker run',
          description: '이미지로 컨테이너를 만들고 8080을 맥에 연결한다',
          apply: { nodes: { container: { status: 'running' } } },
        },
        { id: 'e2', time: '2s', from: 'dev', to: 'container', kind: 'request', label: 'GET /hello', description: 'localhost:8080으로 요청이 컨테이너에 닿는다' },
        { id: 'e3', time: '2s', from: 'container', to: 'dev', kind: 'response', label: 'version dev', description: 'go run 때와 같은 JSON이 돌아온다' },
        { id: 'e4', time: '10s', from: 'dev', to: 'container', kind: 'command', label: 'rm -f', description: '컨테이너를 지운다. 이미지 hello-api:dev는 남는다', apply: { nodes: { container: { status: 'removed' } } } },
      ],
    },
    {
      id: 'github',
      title: 'GitHub 저장소로 올리기',
      detail: [
        '저장소를 git으로 초기화하고 첫 커밋을 만든다. go run이나 go build가 만든 실행 파일은 .gitignore로 뺀다.',
        'gh repo create에 --source와 --push를 주면 GitHub에 공개 저장소 hello-api를 만들고, origin을 연결하고, main을 push한다. 다음 장부터 이 저장소에 워크플로를 더한다.',
      ],
      note: '이후 장은 GitHub 저장소 <your-github-id>/hello-api와 로컬 폴더 ~/cicd-lab/hello-api를 그대로 쓴다.',
      lab: {
        files: [{ path: '.gitignore', lang: 'text', content: GITIGNORE }],
        commands: [
          {
            cmd: 'git init -b main\ngit add .\ngit commit -m "hello-api: 첫 버전"',
            note: 'main 브랜치로 저장소를 만들고 첫 커밋을 남긴다. 해시는 매번 다르다',
            output: 'Initialized empty Git repository in /Users/me/cicd-lab/hello-api/.git/\n[main (root-commit) 4b7e1d2] hello-api: 첫 버전\n 8 files changed, 130 insertions(+)',
          },
          {
            cmd: 'gh repo create hello-api --public --source=. --remote=origin --push',
            note: 'GitHub에 공개 저장소를 만들고 main을 push한다',
            output: '✓ Created repository <your-github-id>/hello-api on github.com\n  https://github.com/<your-github-id>/hello-api\n✓ Added remote https://github.com/<your-github-id>/hello-api.git\n✓ Pushed commits to https://github.com/<your-github-id>/hello-api.git',
          },
        ],
        check: 'gh repo view --web으로 연 저장소에 Dockerfile과 go 파일이 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'dev',
          to: 'repo',
          kind: 'command',
          label: 'git commit',
          description: '소스, 테스트, Dockerfile을 첫 커밋으로 남긴다',
          apply: { nodes: { repo: { status: 'active', items: [{ id: 'src', label: 'main.go · hello.go' }, { id: 'sum', label: 'go.sum' }, { id: 'c1', label: 'main · 커밋 1', tone: 'new' }] } } },
        },
        {
          id: 'e2',
          time: '3s',
          from: 'repo',
          to: 'github',
          kind: 'data',
          label: 'git push',
          description: 'gh가 저장소를 만들고 main을 push한다',
          apply: { nodes: { repo: { status: 'idle' }, github: { status: 'active', sublabel: 'main · 커밋 1' } } },
        },
        { id: 'e3', time: '4s', from: 'github', to: 'dev', kind: 'response', label: '저장소 URL', description: 'https://github.com/<your-github-id>/hello-api가 생긴다', apply: { nodes: { github: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'hello-api는 Go 1.27 표준 라이브러리 HTTP 서버이고, 의존성은 github.com/google/uuid v1.6.0 하나다.',
      '포트는 8080이고, GET /hello는 인사와 버전을, GET /healthz는 ok를 돌려준다.',
      'go mod tidy는 GOPROXY에서 모듈을 받아 go.sum에 체크섬을 적고, go test는 종료 코드로 성공을 알린다.',
      '멀티스테이지 Dockerfile은 golang:1.27-alpine에서 빌드하고 distroless static nonroot에 실행 파일만 얹는다.',
      '저장소 ~/cicd-lab/hello-api는 GitHub <your-github-id>/hello-api로 올라가고 이후 장이 이어서 쓴다.',
    ],
    commands: [
      'go mod tidy',
      'go test -v ./...',
      'docker build -t hello-api:dev --build-arg VERSION=dev .',
      'docker run -d --name hello -p 8080:8080 hello-api:dev',
      'gh repo create hello-api --public --source=. --remote=origin --push',
    ],
  },
}

export default lesson
