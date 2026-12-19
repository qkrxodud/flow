import type { Lesson } from '../types'

const GO_MOD = `module hello

go 1.27
`

const MAIN_GO = `package main

import (
	"fmt"
	"net/http"
)

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "hello from multistage")
	})
	http.ListenAndServe(":8080", nil)
}
`

const SINGLE = `FROM golang:1.27-alpine
WORKDIR /src
COPY . .
RUN go build -o /hello .
EXPOSE 8080
CMD ["/hello"]
`

const MULTI = `# syntax=docker/dockerfile:1
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod ./
COPY main.go ./
RUN CGO_ENABLED=0 go build -ldflags "-s -w" -o /out/hello .

FROM gcr.io/distroless/static-debian13:nonroot AS runtime
COPY --from=build /out/hello /hello
EXPOSE 8080
ENTRYPOINT ["/hello"]
`

const IMAGES_FMT = "docker images --format 'table {{.Repository}}\\t{{.Tag}}\\t{{.Size}}' hello"

const lesson: Lesson = {
  id: 'docker-lab-06-multistage',
  category: 'docker-lab',
  order: 6,
  section: 'Part2. 이미지 만들기',
  title: '멀티스테이지 빌드',
  subtitle: 'Go 앱을 한 스테이지와 두 스테이지로 빌드해 498MB와 14MB를 비교하고, --target과 COPY --from을 써 보는 실습',
  related: ['docker-multistage-build', 'docker-dockerfile-build', 'docker-image-container'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 실행 중 (01장)', '05장에서 익힌 docker build와 레이어 캐시', '맥의 8080 포트가 비어 있을 것 (쓰이고 있으면 -p 18080:8080처럼 바꾼다)'],
    cleanup: ['docker rm -f hello', 'docker rmi hello:single hello:multi hello:build'],
  },
  intro: {
    problem: '컴파일 언어 앱을 golang 이미지 하나로 빌드하면 컴파일러, 표준 라이브러리 소스, 빌드 캐시까지 실행 이미지에 들어간다. 실행에 필요한 것은 바이너리 하나인데 이미지는 500MB에 가깝고, 공격에 쓸 도구도 함께 실린다.',
    why: [
      '멀티스테이지 빌드는 Dockerfile 하나에 FROM을 여러 번 쓴다. 앞 스테이지에서 빌드하고, 마지막 스테이지에는 COPY --from으로 결과물만 옮긴다. 최종 이미지에는 마지막 스테이지만 남는다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2, BuildKit 기본)에서 golang:1.27-alpine으로 빌드하고 gcr.io/distroless/static-debian13:nonroot에 담는다. distroless는 셸도 패키지 관리자도 없는 실행 전용 이미지다.',
    ],
    goals: [
      '한 스테이지로 빌드한 이미지의 크기를 본다',
      'AS로 이름 붙인 스테이지와 COPY --from으로 바이너리만 옮긴다',
      '두 이미지의 크기와 레이어를 비교한다',
      '--target으로 중간 스테이지만 빌드한다',
      '셸이 없는 실행 이미지와 non-root 사용자를 확인한다',
    ],
  },
  nodes: [
    { id: 'file', label: 'Dockerfile', kind: 'file', x: 120, y: 100, w: 200, sublabel: 'FROM 두 번' },
    { id: 'buildkit', label: 'BuildKit', kind: 'daemon', x: 420, y: 100, w: 240, sublabel: 'docker build' },
    { id: 'single', label: 'hello:single', kind: 'image', x: 120, y: 320, w: 200, sublabel: '한 스테이지', status: 'removed' },
    { id: 'build', label: 'build 스테이지', kind: 'image', x: 420, y: 320, w: 240, h: 110, sublabel: 'golang:1.27-alpine', items: [] },
    { id: 'runtime', label: 'runtime 스테이지', kind: 'image', x: 760, y: 320, w: 240, h: 110, sublabel: 'distroless nonroot', items: [] },
    { id: 'container', label: 'hello 컨테이너', kind: 'container', x: 420, y: 520, w: 240, sublabel: ':8080', status: 'removed' },
    { id: 'multi', label: 'hello:multi', kind: 'image', x: 760, y: 520, w: 240, sublabel: '최종 이미지', status: 'removed' },
  ],
  edges: [
    { id: 'file-bk', from: 'file', to: 'buildkit' },
    { id: 'bk-single', from: 'buildkit', to: 'single', dashed: true },
    { id: 'bk-build', from: 'buildkit', to: 'build' },
    { id: 'build-runtime', from: 'build', to: 'runtime', label: 'COPY --from' },
    { id: 'runtime-multi', from: 'runtime', to: 'multi' },
    { id: 'multi-container', from: 'multi', to: 'container' },
  ],
  steps: [
    {
      id: 'single',
      title: '한 스테이지로 빌드',
      detail: [
        '먼저 익숙한 방식으로 빌드한다. golang:1.27-alpine 위에 소스를 복사하고 go build로 바이너리를 만든다.',
        '이 이미지에는 Go 컴파일러와 표준 라이브러리, 빌드 캐시가 그대로 남는다. 실행에 필요한 것은 /hello 하나뿐이다.',
      ],
      lab: {
        files: [
          { path: 'go.mod', lang: 'text', content: GO_MOD },
          { path: 'main.go', lang: 'text', content: MAIN_GO },
          { path: 'Dockerfile.single', lang: 'dockerfile', content: SINGLE },
        ],
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/06-multistage && cd ~/docker-lab/06-multistage', note: '이 장의 폴더를 만들고 위 세 파일을 저장한다' },
          { cmd: 'docker build -f Dockerfile.single -t hello:single .', note: '-f로 Dockerfile 이름을 지정해 한 스테이지 이미지를 만든다' },
          { cmd: IMAGES_FMT, note: '이미지 크기를 본다', output: 'REPOSITORY   TAG       SIZE\nhello        single    498MB' },
        ],
        check: 'hello:single이 500MB 가까이 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'file', to: 'buildkit', kind: 'command', label: 'build -f', description: 'BuildKit이 Dockerfile.single을 읽는다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e2',
          time: '15s',
          from: 'buildkit',
          to: 'single',
          kind: 'data',
          label: '498MB',
          description: 'golang 이미지 전체 위에 바이너리가 얹힌 이미지가 나온다',
          apply: { nodes: { buildkit: { status: 'idle' }, single: { status: 'idle', sublabel: '498MB' } } },
        },
      ],
    },
    {
      id: 'multi',
      title: '스테이지를 나눠 빌드',
      detail: [
        'FROM ... AS build로 첫 스테이지에 이름을 붙인다. 여기서 CGO_ENABLED=0으로 C 라이브러리에 기대지 않는 정적 바이너리를 만든다. -ldflags "-s -w"는 디버그 정보를 빼서 크기를 줄인다.',
        '두 번째 FROM이 새 스테이지를 시작한다. COPY --from=build는 앞 스테이지의 파일 시스템에서 /out/hello만 가져온다. 최종 이미지는 이 마지막 스테이지다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: MULTI }],
        commands: [
          {
            cmd: 'docker build --progress=plain -t hello:multi .',
            note: '빌드 로그에서 스테이지 이름이 붙은 단계를 본다. 해시와 시간은 매번 다르다',
            output:
              '#8 [build 1/5] FROM docker.io/library/golang:1.27-alpine@sha256:8a75a689...\n#9 [build 2/5] WORKDIR /src\n#11 [build 3/5] COPY go.mod ./\n#12 [build 4/5] COPY main.go ./\n#13 [build 5/5] RUN CGO_ENABLED=0 go build -ldflags "-s -w" -o /out/hello .\n#7 [runtime 1/2] FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87...\n#14 [runtime 2/2] COPY --from=build /out/hello /hello\n#16 naming to docker.io/library/hello:multi done',
          },
        ],
        check: '로그에 [build …]와 [runtime …] 단계가 함께 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'file', to: 'buildkit', kind: 'command', label: 'build', description: 'BuildKit이 두 스테이지를 그래프로 읽는다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e2',
          time: '1s',
          from: 'buildkit',
          to: 'build',
          kind: 'command',
          label: 'go build',
          description: 'build 스테이지에서 정적 바이너리를 만든다',
          apply: { nodes: { build: { status: 'active', items: [{ id: 'bin', label: '/out/hello 5.4MB', tone: 'new' }] } } },
        },
        {
          id: 'e3',
          time: '8s',
          from: 'build',
          to: 'runtime',
          kind: 'data',
          label: 'COPY --from',
          description: '바이너리 하나만 runtime 스테이지로 옮긴다',
          apply: { nodes: { build: { status: 'idle' }, runtime: { status: 'active', items: [{ id: 'bin', label: '/hello', tone: 'new' }] } } },
        },
        {
          id: 'e4',
          time: '9s',
          from: 'runtime',
          to: 'multi',
          kind: 'data',
          label: '최종 이미지',
          description: '마지막 스테이지만 hello:multi로 태그된다',
          apply: { nodes: { buildkit: { status: 'idle' }, runtime: { status: 'idle' }, multi: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'compare',
      title: '크기와 레이어 비교',
      detail: [
        '같은 바이너리인데 이미지 크기는 30배 넘게 차이 난다. 최종 이미지에는 distroless 베이스(약 7MB)와 바이너리 5.4MB만 있다.',
        'docker history로 보면 runtime 스테이지의 레이어만 남아 있다. build 스테이지의 레이어는 최종 이미지에 들어가지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: IMAGES_FMT, note: '두 이미지의 크기를 나란히 본다', output: 'REPOSITORY   TAG       SIZE\nhello        multi     14.4MB\nhello        single    498MB' },
          {
            cmd: "docker history --format 'table {{.CreatedBy}}\\t{{.Size}}' hello:multi | head -n 5",
            note: '최종 이미지의 위쪽 레이어를 본다. 아래쪽은 distroless 베이스 레이어다',
            output: 'CREATED BY                                      SIZE\nENTRYPOINT ["/hello"]                           0B\nEXPOSE 8080/tcp                                 0B\nCOPY /out/hello /hello # buildkit               5.45MB\nbazel build //common:cacerts_debian13_arm64_…   319kB',
          },
        ],
        check: 'hello:multi가 20MB 아래이고, history에 go build 단계가 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'single', to: 'single', kind: 'control', label: '498MB', description: '컴파일러와 소스가 모두 들어 있다', apply: { nodes: { single: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'multi', to: 'multi', kind: 'control', label: '14.4MB', description: 'distroless 베이스와 바이너리만 있다', apply: { nodes: { single: { status: 'idle' }, multi: { status: 'active', sublabel: '14.4MB' } } } },
        { id: 'e3', time: '2s', from: 'build', to: 'build', kind: 'control', label: '버려짐', description: 'build 스테이지 레이어는 최종 이미지에 남지 않는다', apply: { nodes: { multi: { status: 'idle' } } } },
      ],
    },
    {
      id: 'target',
      title: '--target으로 중간 스테이지만',
      detail: [
        '--target은 지정한 스테이지까지만 빌드하고 그 스테이지를 이미지로 만든다. 빌드 환경을 들여다보거나, 테스트용 스테이지를 따로 돌릴 때 쓴다.',
        'build 스테이지 이미지에는 셸이 있으므로 안에 무엇이 만들어졌는지 직접 볼 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker build --target build -t hello:build .', note: 'build 스테이지까지만 빌드한다. 캐시를 써서 바로 끝난다' },
          {
            cmd: 'docker run --rm hello:build ls -la /out/',
            note: 'build 스테이지 안의 결과물을 본다',
            output: 'total 5324\ndrwxr-xr-x    2 root     root          4096 Dec 18 10:44 .\ndrwxr-xr-x    1 root     root          4096 Dec 18 10:44 ..\n-rwxr-xr-x    1 root     root       5439648 Dec 18 10:44 hello',
          },
          { cmd: IMAGES_FMT, note: 'build 스테이지 이미지 크기도 본다', output: 'REPOSITORY   TAG       SIZE\nhello        build     494MB\nhello        multi     14.4MB\nhello        single    498MB' },
        ],
        check: '/out/hello가 보이고 hello:build가 490MB 남짓이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'buildkit', to: 'build', kind: 'command', label: '--target', description: 'runtime 스테이지는 건너뛰고 build 스테이지에서 멈춘다', apply: { nodes: { buildkit: { status: 'active' }, build: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'build', to: 'build', kind: 'data', label: 'ls /out', description: '셸이 있는 빌드 환경에서 바이너리를 확인한다', apply: { nodes: { buildkit: { status: 'idle' }, build: { status: 'idle' } } } },
      ],
    },
    {
      id: 'run',
      title: '셸 없는 실행 이미지',
      detail: [
        'hello:multi로 컨테이너를 띄우면 바이너리가 바로 실행된다. distroless에는 sh가 없어 docker exec로 셸에 들어갈 수 없다. 공격자가 들어와도 쓸 도구가 거의 없다.',
        ':nonroot 태그는 기본 사용자가 UID 65532다. 컨테이너 안 프로세스가 root로 돌지 않는다. 디버깅이 필요하면 셸이 든 :debug 태그를 잠시 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run -d --name hello -p 8080:8080 hello:multi', note: '최종 이미지로 컨테이너를 띄운다' },
          { cmd: 'curl -s localhost:8080', note: '앱이 응답하는지 본다', output: 'hello from multistage' },
          {
            cmd: 'docker exec hello sh',
            note: '셸에 들어가 보려 하면 실패한다',
            output: 'OCI runtime exec failed: exec failed: unable to start container process: exec: "sh": executable file not found in $PATH: unknown',
          },
          { cmd: "docker image inspect hello:multi --format '{{.Config.User}}'", note: '이미지의 기본 사용자를 본다', output: '65532' },
        ],
        check: 'curl 응답이 오고, exec sh는 executable file not found로 실패하면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'multi',
          to: 'container',
          kind: 'command',
          label: 'run',
          description: 'UID 65532로 /hello가 실행된다',
          apply: { nodes: { container: { status: 'running', sublabel: ':8080 · UID 65532' } } },
        },
        { id: 'e2', time: '1s', from: 'container', to: 'container', kind: 'response', label: 'curl 200', description: 'hello from multistage로 응답한다' },
        { id: 'e3', time: '2s', from: 'container', to: 'container', kind: 'error', label: 'exec sh', description: '셸이 없어 exec가 실패한다' },
      ],
    },
  ],
  summary: {
    points: [
      '멀티스테이지 빌드는 FROM을 여러 번 쓰고, 최종 이미지에는 마지막 스테이지만 남는다.',
      'COPY --from=스테이지이름으로 앞 스테이지의 결과물만 옮긴다.',
      '같은 Go 앱이 한 스테이지 498MB에서 두 스테이지 14.4MB로 줄었다.',
      '--target은 지정한 스테이지까지만 빌드한다.',
      'distroless :nonroot는 셸이 없고 UID 65532로 실행된다.',
    ],
    commands: ['docker build -t hello:multi .', 'docker build --target build -t hello:build .', 'docker history hello:multi', "docker images --format 'table {{.Repository}}\\t{{.Tag}}\\t{{.Size}}'"],
  },
}

export default lesson
