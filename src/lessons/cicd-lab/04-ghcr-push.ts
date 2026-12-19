import type { Lesson } from '../types'

const DOCKERFILE = `# syntax=docker/dockerfile:1
# 빌드는 러너의 플랫폼에서 돌고, Go가 대상 플랫폼용으로 교차 컴파일한다.
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS build
WORKDIR /src
# 의존성을 받을 Go 모듈 프록시. Nexus를 쓸 때 --build-arg로 바꾼다.
ARG GOPROXY=https://proxy.golang.org,direct
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG VERSION=dev
ARG TARGETOS TARGETARCH
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH \\
    go build -trimpath -ldflags "-s -w -X main.version=\${VERSION}" -o /out/hello-api .

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /out/hello-api /hello-api
EXPOSE 8080
ENTRYPOINT ["/hello-api"]
`

const CI_YML = `name: ci

on:
  push:
    branches: [main]
    tags: ['v*']
  pull_request:

jobs:
  test:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest]
    runs-on: \${{ matrix.os }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: go.mod
      - run: go vet ./...
      - run: go test -v -coverprofile=coverage.out ./...
      - uses: actions/upload-artifact@v7
        with:
          name: coverage-\${{ matrix.os }}
          path: coverage.out

  image:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - id: vars
        run: echo "short_sha=\${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        if: github.event_name != 'pull_request'
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - id: meta
        uses: docker/metadata-action@v6
        with:
          images: ghcr.io/\${{ github.repository_owner }}/hello-api
          tags: |
            type=sha
            type=raw,value=latest,enable={{is_default_branch}}
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
      - uses: docker/build-push-action@v7
        with:
          context: .
          platforms: linux/amd64,linux/arm64
          build-args: VERSION=\${{ steps.vars.outputs.short_sha }}
          push: \${{ github.event_name != 'pull_request' }}
          tags: \${{ steps.meta.outputs.tags }}
          labels: \${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
`

const IMAGE = 'ghcr.io/<your-github-id>/hello-api'

const lesson: Lesson = {
  id: 'cicd-lab-04-ghcr-push',
  category: 'cicd-lab',
  order: 4,
  section: 'Part1. CI',
  title: '이미지 빌드와 GHCR 푸시',
  subtitle: 'main에 push할 때마다 amd64·arm64 이미지를 만들어 GitHub Container Registry에 sha 태그로 올리고, 내 맥에서 받아 실행하는 실습',
  related: ['docker-registry', 'cicd-nexus-release-docker', 'docker-multistage-build', 'cicd-ci-pipeline'],
  lab: {
    prerequisites: ['03장까지의 워크플로가 main에 있는 GitHub 저장소 <your-github-id>/hello-api', 'Docker Desktop 실행 중', 'gh auth login을 마친 GitHub CLI'],
    cleanup: ['docker rm -f hello', 'docker image rm hello-api:multi   # GHCR 패키지와 태그, 워크플로, hello-api:dev는 이후 장이 쓰므로 남긴다'],
  },
  intro: {
    problem: '03장의 빌드 잡은 실행 파일만 아티팩트로 남겼다. 쿠버네티스나 다른 서버가 받아 쓰려면 버전을 알 수 있는 이름으로 레지스트리에 올라간 이미지가 있어야 한다.',
    why: [
      'GitHub Container Registry(ghcr.io)는 GitHub 계정마다 딸린 컨테이너 레지스트리다. 워크플로는 자동으로 받는 GITHUB_TOKEN에 packages: write 권한만 주면 따로 비밀번호 없이 push할 수 있다.',
      '이미지 이름은 ghcr.io/<your-github-id>/hello-api다. 태그는 두 경우에 붙는다. main에 push하면 sha-<커밋 앞 7자리>와 latest가 붙는다. v1.2.3 같은 git 태그를 push하면 1.2.3과 1.2가 붙는다.',
      '이후 장의 매니페스트는 바뀌지 않는 sha- 태그를 쓴다. 이 장은 docker/setup-buildx-action v4.4.1, login-action v4.8.0, metadata-action v6.2.0, build-push-action v7.4.0을 쓴다. kind 클러스터가 도는 Apple Silicon 맥은 arm64 이미지가 필요하므로 amd64와 arm64를 함께 만든다.',
    ],
    goals: [
      'Dockerfile을 고쳐 Go가 두 플랫폼용으로 교차 컴파일한다',
      'metadata-action이 sha, latest, semver 태그를 만든다',
      'PR에서는 빌드만 하고 main에서만 GHCR에 push한다',
      '패키지를 공개로 바꾸고 내 맥에서 pull해 실행한다',
      'git 태그 v0.1.0으로 버전 태그를 만든다',
    ],
  },
  nodes: [
    { id: 'github', label: 'GitHub 저장소', kind: 'git', x: 120, y: 100, w: 200, sublabel: 'main · v0.1.0' },
    { id: 'runner', label: 'image 잡', kind: 'host', x: 120, y: 330, w: 200, sublabel: 'ubuntu-latest', status: 'removed' },
    { id: 'dev', label: '내 맥', kind: 'client', x: 120, y: 530, w: 200, sublabel: 'docker pull' },
    { id: 'meta', label: 'metadata', kind: 'pipeline', x: 420, y: 100, w: 220, h: 120, sublabel: 'metadata-action', items: [] },
    { id: 'buildx', label: 'buildx', kind: 'daemon', x: 420, y: 330, w: 220, h: 120, sublabel: 'BuildKit · gha 캐시', items: [] },
    { id: 'ghcr', label: 'ghcr.io', kind: 'registry', x: 790, y: 210, w: 280, h: 190, sublabel: '<id>/hello-api', status: 'removed', items: [] },
    { id: 'container', label: 'hello', kind: 'container', x: 790, y: 500, w: 280, sublabel: 'linux/arm64', status: 'removed' },
  ],
  edges: [
    { id: 'github-runner', from: 'github', to: 'runner' },
    { id: 'runner-meta', from: 'runner', to: 'meta' },
    { id: 'runner-buildx', from: 'runner', to: 'buildx' },
    { id: 'meta-buildx', from: 'meta', to: 'buildx', dashed: true },
    { id: 'buildx-ghcr', from: 'buildx', to: 'ghcr', label: 'push' },
    { id: 'ghcr-dev', from: 'ghcr', to: 'dev', dashed: true, label: 'pull' },
    { id: 'dev-container', from: 'dev', to: 'container' },
  ],
  steps: [
    {
      id: 'cross',
      title: '두 플랫폼용 Dockerfile',
      detail: [
        '01장의 Dockerfile을 그대로 두 플랫폼으로 빌드하면, 빌드하는 머신과 다른 플랫폼 쪽은 QEMU 에뮬레이션으로 go build를 돌려 몇 배 느리다. 맥에서는 amd64 쪽이, CI 러너(amd64)에서는 arm64 쪽이 에뮬레이션된다.',
        'FROM --platform=$BUILDPLATFORM은 빌드 스테이지를 러너의 플랫폼에서 돌린다. BuildKit이 넘겨주는 TARGETOS와 TARGETARCH로 GOOS와 GOARCH를 정하면 Go가 대상 플랫폼용 실행 파일을 교차 컴파일한다. 최종 스테이지만 대상 플랫폼의 distroless를 쓴다.',
        '이 Dockerfile은 플랫폼을 주지 않고 로컬에서 빌드해도 01장과 똑같이 동작한다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE }],
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api && git switch main && git pull', note: 'main을 최신으로 맞추고 위 내용으로 Dockerfile을 바꾼다' },
          {
            cmd: 'docker buildx build --platform linux/amd64,linux/arm64 --build-arg VERSION=local -t hello-api:multi --load .',
            note: '내 맥에서 두 플랫폼을 한 번에 빌드해 본다. Docker Desktop의 containerd 이미지 저장소라서 --load로 두 플랫폼을 모두 보관한다. "docker exporter does not currently support exporting manifest lists" 오류가 나면 Settings > General의 Use containerd for pulling and storing images를 켠다. 끝의 몇 줄만 보였다',
            output: '#16 exporting to image\n#16 exporting layers 0.4s done\n#16 exporting manifest sha256:3909cb30b0bec084c4551bfcdeb7bf2095ad6f56e9a619bf9c16b86490325658 done\n#16 exporting config sha256:affa662050b7849a216315fba31b4ea6629351387b7c4b33f8a1269587c8f492 done\n#16 exporting attestation manifest sha256:2b605c6604f9af120792022be4607ce7a0ec650589e8d887654fb62c5da41320 0.0s done\n#16 exporting manifest sha256:650c0be599f68cda0ef42de326349a49f56a8aa26468cdacf23ea055054f6ed1 done\n#16 exporting config sha256:fc74a7aa945b9984148931ebb9ac2b2671abc6114ea0d89c630721f0be79fed6 done\n#16 exporting attestation manifest sha256:b9f416c80ff28387948ba369003fce8176cb6797e63faa880c898269abb14d0f 0.0s done\n#16 exporting manifest list sha256:a70c629774da54d068fb124e8b8fe469d6d79dfc4ad882c6fffb5d4a4f3b2f4e done\n#16 naming to docker.io/library/hello-api:multi done\n#16 unpacking to docker.io/library/hello-api:multi 0.3s done\n#16 DONE 0.9s',
          },
          {
            cmd: 'docker image ls --tree hello-api:multi',
            note: '태그 하나 아래 두 플랫폼이 들어 있는지 본다. 실험 기능이라는 WARNING 줄이 먼저 나온다. ID와 크기는 환경마다 다르다',
            output: 'IMAGE                ID             DISK USAGE   CONTENT SIZE   EXTRA\nhello-api:multi      a70c629774da       24.6MB         10.4MB\n├─ linux/amd64       3909cb30b0be       5.31MB         5.31MB\n└─ linux/arm64       650c0be599f6       19.3MB         5.09MB',
          },
          {
            cmd: 'docker run --rm --platform linux/amd64 -d --name hello -p 8080:8080 hello-api:multi\nsleep 2 && curl -s localhost:8080/hello\ndocker rm -f hello',
            note: 'amd64 이미지를 에뮬레이션으로 실행해 본다',
            output: '{"message":"hello, world","version":"local"}\nhello',
          },
        ],
        check: 'image ls --tree에 linux/amd64와 linux/arm64가 함께 보이고, amd64 컨테이너도 version local로 응답하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'buildx', kind: 'command', label: '--platform ×2', description: '빌드 스테이지는 arm64 맥에서 한 번 준비한다', apply: { nodes: { buildx: { status: 'active' } } } },
        {
          id: 'e2',
          time: '10s',
          from: 'buildx',
          to: 'buildx',
          kind: 'control',
          label: '교차 컴파일',
          description: 'GOARCH=amd64와 arm64로 실행 파일 두 개를 만든다. QEMU가 필요 없다',
          apply: { nodes: { buildx: { status: 'idle', items: [{ id: 'amd', label: 'linux/amd64', tone: 'new' }, { id: 'arm', label: 'linux/arm64', tone: 'new' }] } } },
        },
      ],
    },
    {
      id: 'workflow',
      title: 'image 잡 추가',
      detail: [
        'image 잡은 test가 통과한 뒤 돈다. permissions의 packages: write가 GITHUB_TOKEN에 GHCR push 권한을 준다. 03장의 build 잡은 이 잡이 대신하므로 뺐다.',
        'metadata-action은 이벤트에 맞는 태그를 계산한다. type=sha는 sha-5c9a7e0 같은 태그를, enable={{is_default_branch}}가 붙은 latest는 main에서만, type=semver는 v로 시작하는 git 태그에서만 태그를 만든다. 이미지 이름의 대문자는 소문자로 바꿔 준다.',
        'build-push-action은 PR에서도 빌드는 하지만 push: false라서 올리지 않는다. 남의 PR이 내 레지스트리에 이미지를 올릴 수 없게 하는 기본 습관이다. cache-to: type=gha는 레이어를 Actions 캐시에 저장해 다음 빌드를 빠르게 한다.',
      ],
      lab: {
        files: [{ path: '.github/workflows/ci.yml', lang: 'yaml', content: CI_YML }],
        commands: [
          {
            cmd: 'git add Dockerfile .github/workflows/ci.yml\ngit commit -m "ci: 멀티 플랫폼 이미지를 GHCR에 push"\ngit push',
            note: '두 파일을 커밋하고 push한다. 커밋 해시가 이미지 태그가 된다',
            output: '[main 5c9a7e0] ci: 멀티 플랫폼 이미지를 GHCR에 push\n 2 files changed, 45 insertions(+), 14 deletions(-)\nTo https://github.com/<your-github-id>/hello-api.git\n   1e8f3b6..5c9a7e0  main -> main',
          },
          { cmd: 'gh run watch', note: 'test 두 잡과 image 잡이 끝날 때까지 지켜본다. 첫 빌드는 2–3분 걸린다' },
        ],
        check: 'gh run view에서 image 잡이 ✓면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'github', to: 'runner', kind: 'command', label: 'needs: test', description: 'test가 통과하자 image 잡이 새 러너에서 시작된다', apply: { nodes: { runner: { status: 'running' } } } },
        {
          id: 'e2',
          time: '5s',
          from: 'runner',
          to: 'meta',
          kind: 'data',
          label: 'push · main',
          description: 'main push 이벤트이므로 sha 태그와 latest를 만든다',
          apply: { nodes: { meta: { status: 'active', items: [{ id: 'sha', label: 'sha-5c9a7e0', tone: 'new' }, { id: 'latest', label: 'latest', tone: 'new' }] } } },
        },
        { id: 'e3', time: '8s', from: 'meta', to: 'buildx', kind: 'data', label: 'tags · labels', description: '태그와 OCI 라벨(source, revision 등)을 빌드에 넘긴다', apply: { nodes: { meta: { status: 'idle' }, buildx: { status: 'active' } } } },
        {
          id: 'e4',
          time: '90s',
          from: 'buildx',
          to: 'ghcr',
          kind: 'data',
          label: 'push',
          description: 'GITHUB_TOKEN으로 로그인해 두 플랫폼 이미지와 인덱스를 올린다',
          apply: {
            nodes: {
              runner: { status: 'stopped' },
              buildx: { status: 'idle' },
              ghcr: { status: 'idle', items: [{ id: 'sha', label: 'sha-5c9a7e0', tone: 'new' }, { id: 'latest', label: 'latest', tone: 'new' }] },
            },
          },
        },
      ],
    },
    {
      id: 'package',
      title: '패키지를 공개로 바꾸기',
      detail: [
        '처음 push한 패키지는 비공개다. metadata-action이 붙인 org.opencontainers.image.source 라벨 덕분에 패키지가 저장소 hello-api와 연결돼 저장소 화면 오른쪽 Packages에 보인다.',
        '이후 장의 kind 클러스터가 인증 없이 pull하려면 공개여야 한다. 패키지 설정의 Danger Zone에서 Change visibility를 Public으로 바꾼다. 한 번 공개한 패키지는 다시 비공개로 바꿀 수 없다.',
        '태그 목록은 GitHub API로 본다. gh 토큰에 read:packages 범위가 있어야 한다.',
      ],
      lab: {
        commands: [
          { cmd: 'open "https://github.com/users/<your-github-id>/packages/container/hello-api/settings"', note: '패키지 설정을 연다. <your-github-id>는 자기 계정으로 바꾸되, GHCR 이름은 소문자만 쓰므로 아이디에 대문자가 있으면 소문자로 적는다. Danger Zone > Change visibility > Public을 고르고 패키지 이름을 입력해 확인한다' },
          { cmd: 'gh auth refresh -s read:packages', note: 'gh 토큰에 패키지 읽기 범위를 더한다. 브라우저에서 승인한다' },
          {
            cmd: "gh api /user/packages/container/hello-api/versions --jq '.[0].metadata.container.tags'",
            note: '가장 최근 버전에 붙은 태그를 본다',
            output: '["latest","sha-5c9a7e0"]',
          },
        ],
        check: '태그 목록에 latest와 sha-로 시작하는 태그가 보이고 패키지가 Public이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'ghcr', kind: 'command', label: 'Public', description: '패키지 공개 범위를 Public으로 바꾼다', apply: { nodes: { ghcr: { status: 'active', sublabel: 'Public' } } } },
        { id: 'e2', time: '5s', from: 'ghcr', to: 'dev', kind: 'response', label: '태그 2개', description: 'API가 latest와 sha-5c9a7e0을 돌려준다', apply: { nodes: { ghcr: { status: 'idle' } } } },
      ],
    },
    {
      id: 'pull',
      title: '내 맥에서 pull해 실행',
      detail: [
        '같은 태그 하나에 플랫폼별 이미지 두 개가 인덱스로 묶여 있다. Apple Silicon 맥은 arm64를, amd64 서버는 amd64를 자동으로 받는다.',
        'build-push-action은 기본으로 빌드 출처 증명(provenance attestation)을 함께 올린다. imagetools inspect에서 unknown/unknown으로 보이는 항목이 그것이다.',
        '응답의 version이 커밋 앞 7자리와 같으면 어떤 커밋에서 만든 이미지인지 바로 안다.',
      ],
      lab: {
        commands: [
          {
            cmd: `docker buildx imagetools inspect ${IMAGE}:sha-5c9a7e0 | grep -E "Name:|Platform:"`,
            note: '인덱스 안의 플랫폼을 본다. 자기 계정(대문자는 소문자로)과 커밋 해시로 바꾼다. 다이제스트는 매번 다르다',
            output: `Name:      ${IMAGE}:sha-5c9a7e0\n  Name:        ${IMAGE}:sha-5c9a7e0@sha256:9d1f…\n  Platform:    linux/amd64\n  Name:        ${IMAGE}:sha-5c9a7e0@sha256:4a7c…\n  Platform:    linux/arm64\n  Name:        ${IMAGE}:sha-5c9a7e0@sha256:c02e…\n  Platform:    unknown/unknown\n  Name:        ${IMAGE}:sha-5c9a7e0@sha256:77b9…\n  Platform:    unknown/unknown`,
          },
          {
            cmd: `docker run -d --name hello -p 8080:8080 ${IMAGE}:sha-5c9a7e0\nsleep 2 && curl -s localhost:8080/hello`,
            note: 'GHCR에서 받아 실행하고 버전을 본다',
            output: '{"message":"hello, world","version":"5c9a7e0"}',
          },
          { cmd: 'docker rm -f hello', note: '확인이 끝나면 지운다', output: 'hello' },
        ],
        check: 'version이 push한 커밋의 앞 7자리와 같으면 된다. 8080을 다른 프로그램이 쓰고 있으면 -p 18080:8080처럼 바꾼다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'ghcr', to: 'dev', kind: 'data', label: 'linux/arm64', description: '인덱스에서 맥에 맞는 arm64 이미지를 골라 받는다', apply: { nodes: { dev: { status: 'active' } } } },
        { id: 'e2', time: '5s', from: 'dev', to: 'container', kind: 'command', label: 'docker run', description: 'sha-5c9a7e0 이미지로 컨테이너를 띄운다', apply: { nodes: { dev: { status: 'idle' }, container: { status: 'running' } } } },
        { id: 'e3', time: '7s', from: 'container', to: 'dev', kind: 'response', label: 'version 5c9a7e0', description: '커밋 해시가 응답에 그대로 보인다' },
      ],
    },
    {
      id: 'semver',
      title: 'git 태그로 버전 붙이기',
      detail: [
        '릴리스할 때는 v0.1.0 같은 git 태그를 push한다. on.push.tags: [\'v*\']가 워크플로를 실행하고, metadata-action의 type=semver가 v를 뗀 0.1.0과 0.1을 만든다.',
        '태그 실행은 같은 커밋을 다시 빌드한다. 실행 파일은 같아도 build-push-action이 붙이는 출처 증명에 빌드마다 다른 정보가 들어가서 인덱스 다이제스트가 달라질 수 있다. 그러면 sha 태그는 새 버전으로 옮겨 가고, 태그 실행에서는 만들지 않는 latest는 이전 버전에 남는다.',
        '사람은 버전 태그로, 매니페스트는 sha 태그나 다이제스트로 이미지를 고른다.',
      ],
      note: 'CI/CD 실습 11장은 main의 새 커밋마다 생기는 sha-<7자리> 태그를 매니페스트 저장소에 반영한다.',
      lab: {
        commands: [
          { cmd: 'git tag v0.1.0\ngit push origin v0.1.0', note: '현재 main 커밋에 버전 태그를 달고 push한다', output: 'To https://github.com/<your-github-id>/hello-api.git\n * [new tag]         v0.1.0 -> v0.1.0' },
          { cmd: 'gh run watch', note: '태그로 시작된 실행을 지켜본다' },
          {
            cmd: "gh api /user/packages/container/hello-api/versions --jq '.[0].metadata.container.tags'",
            note: '가장 최근 버전의 태그를 본다. 다이제스트가 같으면 latest도 함께 보인다. 순서는 다를 수 있다',
            output: '["0.1","0.1.0","sha-5c9a7e0"]',
          },
        ],
        check: '태그 목록에 0.1.0과 0.1이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'github', to: 'runner', kind: 'command', label: 'tag v0.1.0', description: '태그 push가 워크플로를 실행한다', apply: { nodes: { runner: { status: 'running' }, github: { sublabel: 'tag v0.1.0' } } } },
        {
          id: 'e2',
          time: '5s',
          from: 'runner',
          to: 'meta',
          kind: 'data',
          label: 'semver',
          description: 'v0.1.0에서 0.1.0과 0.1을 계산한다',
          apply: { nodes: { meta: { items: [{ id: 'v', label: '0.1.0', tone: 'new' }, { id: 'mm', label: '0.1', tone: 'new' }, { id: 'sha', label: 'sha-5c9a7e0' }] } } },
        },
        {
          id: 'e3',
          time: '40s',
          from: 'buildx',
          to: 'ghcr',
          kind: 'data',
          label: 'push',
          description: '캐시 덕분에 빠르게 끝나고, 새 버전에 0.1.0, 0.1과 sha 태그가 붙는다',
          apply: {
            nodes: {
              runner: { status: 'stopped' },
              ghcr: {
                items: [
                  { id: 'sha', label: 'sha-5c9a7e0' },
                  { id: 'latest', label: 'latest' },
                  { id: 'v', label: '0.1.0', tone: 'new' },
                  { id: 'mm', label: '0.1', tone: 'new' },
                ],
              },
            },
          },
        },
      ],
    },
  ],
  summary: {
    points: [
      '이미지 이름은 ghcr.io/<your-github-id>/hello-api다. main push마다 sha-<7자리>와 latest, v1.2.3 태그 push마다 1.2.3과 1.2가 붙는다.',
      'permissions의 packages: write가 GITHUB_TOKEN에 GHCR push 권한을 준다. PR에서는 빌드만 하고 push하지 않는다.',
      'FROM --platform=$BUILDPLATFORM과 TARGETOS, TARGETARCH로 QEMU 없이 amd64와 arm64를 교차 컴파일한다.',
      '첫 패키지는 비공개다. kind가 인증 없이 받으려면 Public으로 바꾼다.',
      '응답의 version이 커밋 해시라서 실행 중인 이미지가 어느 커밋인지 바로 안다.',
    ],
    commands: [
      'docker buildx imagetools inspect ghcr.io/<your-github-id>/hello-api:latest',
      "gh api /user/packages/container/hello-api/versions --jq '.[0].metadata.container.tags'",
      'git tag v0.1.0 && git push origin v0.1.0',
      'docker run -d -p 8080:8080 ghcr.io/<your-github-id>/hello-api:sha-<7자리>',
    ],
  },
}

export default lesson
