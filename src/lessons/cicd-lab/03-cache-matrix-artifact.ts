import type { Lesson } from '../types'

const CI_YML = `name: ci

on:
  push:
    branches: [main]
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

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: go.mod
      - run: CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=\${GITHUB_SHA::7}" -o hello-api .
      - uses: actions/upload-artifact@v7
        with:
          name: hello-api-linux-amd64
          path: hello-api
          retention-days: 7
`

const lesson: Lesson = {
  id: 'cicd-lab-03-cache-matrix-artifact',
  category: 'cicd-lab',
  order: 3,
  section: 'Part1. CI',
  title: '캐시·매트릭스·아티팩트',
  subtitle: '한 워크플로를 두 OS에서 나란히 돌리고, 모듈 캐시로 시간을 줄이고, 빌드 결과를 아티팩트로 남기는 실습',
  related: ['cicd-build-cache-artifact', 'cicd-ci-pipeline'],
  lab: {
    prerequisites: ['02장의 .github/workflows/ci.yml이 main에 있고 실행이 성공한 상태', 'gh auth login을 마친 GitHub CLI'],
    cleanup: ['rm -rf ~/cicd-lab/artifacts   # 내려받은 아티팩트만 지운다. 워크플로는 04장이 이어서 고친다'],
  },
  intro: {
    problem: '02장의 워크플로는 ubuntu 한 곳에서만 돌고, 실행할 때마다 Go 모듈을 처음부터 받으며, 잡이 끝나면 만든 파일이 러너와 함께 사라진다.',
    why: [
      '매트릭스(strategy.matrix)는 같은 잡을 값만 바꿔 여러 벌 만든다. 여기서는 ubuntu와 macOS 러너에서 테스트를 나란히 돌린다.',
      'setup-go는 go.sum의 해시를 키로 모듈 캐시와 빌드 캐시를 저장했다가 다음 실행에서 되살린다. 의존성이 그대로면 내려받기를 건너뛴다.',
      '아티팩트는 잡이 만든 파일을 실행에 붙여 보관하는 기능이다. 이 장은 actions/upload-artifact v7.0.2를 쓰고, 내려받기는 gh run download로 한다.',
    ],
    goals: [
      '매트릭스로 OS 두 개에서 테스트 잡이 동시에 돈다',
      'needs로 테스트가 모두 통과한 뒤에만 빌드한다',
      '두 번째 실행에서 캐시가 되살아나는 것을 본다',
      '빌드한 실행 파일과 커버리지를 아티팩트로 내려받는다',
    ],
  },
  nodes: [
    { id: 'github', label: 'GitHub 저장소', kind: 'git', x: 120, y: 110, w: 200, sublabel: 'main push' },
    { id: 'actions', label: 'GitHub Actions', kind: 'pipeline', x: 120, y: 330, w: 200, sublabel: 'run · 잡 3개' },
    { id: 'dev', label: '내 맥', kind: 'client', x: 120, y: 520, w: 200, sublabel: 'gh run download' },
    { id: 'ubuntu', label: 'test (ubuntu)', kind: 'host', x: 430, y: 110, w: 220, sublabel: 'matrix.os', status: 'removed' },
    { id: 'macos', label: 'test (macos)', kind: 'host', x: 430, y: 330, w: 220, sublabel: 'matrix.os', status: 'removed' },
    { id: 'build', label: 'build', kind: 'host', x: 430, y: 520, w: 220, sublabel: 'needs: test', status: 'removed' },
    { id: 'cache', label: 'Actions 캐시', kind: 'cache', x: 790, y: 160, w: 260, h: 120, sublabel: '키: go.sum 해시', items: [] },
    { id: 'artifacts', label: '아티팩트', kind: 'repository', x: 790, y: 450, w: 260, h: 140, sublabel: '실행에 붙어 보관', items: [] },
  ],
  edges: [
    { id: 'github-actions', from: 'github', to: 'actions' },
    { id: 'actions-ubuntu', from: 'actions', to: 'ubuntu' },
    { id: 'actions-macos', from: 'actions', to: 'macos' },
    { id: 'actions-build', from: 'actions', to: 'build' },
    { id: 'ubuntu-cache', from: 'ubuntu', to: 'cache', dashed: true },
    { id: 'macos-cache', from: 'macos', to: 'cache', dashed: true },
    { id: 'build-artifacts', from: 'build', to: 'artifacts' },
    { id: 'macos-artifacts', from: 'macos', to: 'artifacts', dashed: true },
    { id: 'artifacts-dev', from: 'artifacts', to: 'dev', dashed: true },
  ],
  steps: [
    {
      id: 'matrix',
      title: '매트릭스로 OS 두 개',
      detail: [
        'strategy.matrix.os에 값 두 개를 주면 잡 test가 두 벌 생긴다. runs-on: ${{ matrix.os }}로 각 잡이 자기 OS의 러너를 받는다. 두 잡은 동시에 돈다.',
        '매트릭스로 Go 버전을 나누고 싶을 수 있다. 하지만 go.mod에 go 1.27이 있으면 그보다 낮은 Go는 1.27 툴체인을 자동으로 받아 쓰므로, 낮은 버전으로 나눠도 결국 같은 Go로 테스트한다.',
        '그래서 이 앱에서는 OS를 나누는 편이 의미가 있다.',
        '한 잡이 실패하면 기본값(fail-fast: true)에 따라 아직 돌고 있는 나머지 매트릭스 잡을 취소한다.',
      ],
      lab: {
        files: [{ path: '.github/workflows/ci.yml', lang: 'yaml', content: CI_YML }],
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api && git switch main && git pull', note: 'main을 최신으로 맞추고 위 내용으로 ci.yml을 바꾼다' },
          {
            cmd: 'git commit -am "ci: 매트릭스, 빌드 잡, 아티팩트"\ngit push',
            note: '바꾼 워크플로를 push한다',
            output: '[main 1e8f3b6] ci: 매트릭스, 빌드 잡, 아티팩트\n 1 file changed, 24 insertions(+), 1 deletion(-)\nTo https://github.com/<your-github-id>/hello-api.git\n   9c2d4e1..1e8f3b6  main -> main',
          },
          {
            cmd: 'gh run watch',
            note: '실행을 골라 잡 세 개가 끝날 때까지 지켜본다. 끝나면 아래 요약이 남는다(단계 목록은 줄였다). ID와 시간은 매번 다르다',
            output: "✓ main ci · 20432550118\nTriggered via push about 1 minute ago\n\nJOBS\n✓ test (ubuntu-latest) in 41s (ID 58616620350)\n✓ test (macos-latest) in 55s (ID 58616620352)\n✓ build in 22s (ID 58616702113)\n\nARTIFACTS\ncoverage-ubuntu-latest\ncoverage-macos-latest\nhello-api-linux-amd64\n\n✓ Run ci (20432550118) completed with 'success'",
          },
        ],
        check: 'gh run view에 test (ubuntu-latest), test (macos-latest), build 세 잡이 모두 ✓면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'github', to: 'actions', kind: 'control', label: 'push 이벤트', description: '바뀐 워크플로로 실행 하나가 만들어진다', apply: { nodes: { actions: { status: 'active' } } } },
        {
          id: 'e2',
          time: '3s',
          from: 'actions',
          to: 'ubuntu',
          kind: 'command',
          label: 'os: ubuntu',
          description: '매트릭스 첫 값으로 ubuntu 러너에 잡이 배정된다',
          apply: { nodes: { ubuntu: { status: 'running' } } },
        },
        {
          id: 'e3',
          time: '3s',
          from: 'actions',
          to: 'macos',
          kind: 'command',
          label: 'os: macos',
          description: '같은 순간 macOS 러너에도 같은 잡이 배정된다',
          apply: { nodes: { actions: { status: 'idle' }, macos: { status: 'running' } } },
        },
      ],
    },
    {
      id: 'cache',
      title: '캐시가 되살아난다',
      detail: [
        'setup-go는 Go를 설치한 뒤 go.sum의 해시가 들어간 키로 캐시를 찾는다. 첫 실행에는 없으므로 모듈을 받고, 잡이 끝날 때 GOMODCACHE와 GOCACHE를 캐시로 저장한다.',
        '다음 실행에서 go.sum이 그대로면 같은 키의 캐시를 되살린다. 의존성 내려받기와 컴파일 일부를 건너뛴다. 캐시는 OS별로 키가 달라 따로 저장된다.',
        '캐시는 7일 동안 쓰이지 않으면 지워지고, 저장소마다 용량 한도가 있다. 캐시는 속도를 위한 것이고, 없어도 결과는 같아야 한다.',
      ],
      lab: {
        commands: [
          { cmd: 'git commit --allow-empty -m "ci: 캐시 확인"\ngit push', note: '빈 커밋을 push해 워크플로를 한 번 더 돌린다. 코드는 그대로라 go.sum 해시도 같다' },
          {
            cmd: "NEW=$(gh run list --branch main --limit 2 --json databaseId -q '.[0].databaseId')\nOLD=$(gh run list --branch main --limit 2 --json databaseId -q '.[1].databaseId')\ngh run watch $NEW",
            note: '방금 push로 생긴 실행(NEW)과 그 앞의 첫 실행(OLD)의 ID를 변수에 담고, NEW가 끝날 때까지 기다린다. 로그는 실행이 끝나야 볼 수 있다. 출력을 grep으로 넘길 때는 gh가 실행을 고르는 화면을 띄울 수 없으므로 ID를 꼭 넘긴다',
          },
          {
            cmd: "gh run view $OLD --log | grep -E 'Cache restored from key|Cache saved with the key|Cache is not found'",
            note: '첫 실행: test 잡 둘은 캐시가 없어 저장하고, build 잡은 ubuntu test가 막 저장한 캐시를 되살린다. 줄 앞의 시각은 생략했다',
            output: 'test (ubuntu-latest)\tRun actions/setup-go@v7\tCache is not found\ntest (ubuntu-latest)\tPost Run actions/setup-go@v7\tCache saved with the key: setup-go-Linux-x64-ubuntu24-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03\ntest (macos-latest)\tRun actions/setup-go@v7\tCache is not found\ntest (macos-latest)\tPost Run actions/setup-go@v7\tCache saved with the key: setup-go-macOS-arm64-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03\nbuild\tRun actions/setup-go@v7\tCache restored from key: setup-go-Linux-x64-ubuntu24-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03',
          },
          {
            cmd: "gh run view $NEW --log | grep -E 'Cache restored from key|Cache saved with the key|Cache is not found'",
            note: '두 번째 실행: go.sum이 그대로라 세 잡 모두 같은 키의 캐시를 되살린다',
            output: 'test (ubuntu-latest)\tRun actions/setup-go@v7\tCache restored from key: setup-go-Linux-x64-ubuntu24-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03\ntest (macos-latest)\tRun actions/setup-go@v7\tCache restored from key: setup-go-macOS-arm64-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03\nbuild\tRun actions/setup-go@v7\tCache restored from key: setup-go-Linux-x64-ubuntu24-go-1.27.5-5d1c8e0f3b9a27c46e1f0d8b72a5c3e94f6b1d2a8c7e05f39b4d6a1c2e8f7b03',
          },
          {
            cmd: 'gh cache list',
            note: '저장소의 캐시 목록을 본다. 키의 해시와 크기는 사람마다 다르다',
            output: 'Showing 2 of 2 caches in <your-github-id>/hello-api\n\nID          KEY                                                SIZE      CREATED             ACCESSED\n4815162342  setup-go-macOS-arm64-go-1.27.5-5d1c…             61.2 MiB  about 3 minutes ago  about 1 minute ago\n4815162341  setup-go-Linux-x64-ubuntu24-go-1.27.5-5d1c…      58.7 MiB  about 3 minutes ago  about 1 minute ago',
          },
        ],
        check: 'OLD에는 Cache saved, NEW에는 Cache restored from key가 세 줄 보이고, gh cache list에 setup-go-Linux…와 setup-go-macOS… 두 개가 보이면 된다',
      },
      note: '버튼이나 gh workflow run으로 돌리려면 워크플로에 on.workflow_dispatch를 더해야 한다. 이 장은 빈 커밋으로 대신한다.',
      events: [
        { id: 'e1', time: '첫 실행', from: 'ubuntu', to: 'cache', kind: 'data', label: '저장', description: '첫 실행이 끝나면 모듈과 빌드 캐시를 OS별 키로 저장한다', apply: { nodes: { cache: { items: [{ id: 'l', label: 'setup-go-Linux…', tone: 'new' }, { id: 'm', label: 'setup-go-macOS…', tone: 'new' }] } } } },
        { id: 'e2', time: '두 번째', from: 'cache', to: 'ubuntu', kind: 'data', label: 'restored', description: 'go.sum이 그대로라 같은 키의 캐시를 되살린다', apply: { nodes: { cache: { status: 'active', items: [{ id: 'l', label: 'setup-go-Linux…', tone: 'cached' }, { id: 'm', label: 'setup-go-macOS…', tone: 'cached' }] } } } },
        { id: 'e3', time: '두 번째', from: 'cache', to: 'macos', kind: 'data', label: 'restored', description: 'macOS 잡도 자기 키의 캐시를 되살려 내려받기를 건너뛴다', apply: { nodes: { cache: { status: 'idle' } } } },
      ],
    },
    {
      id: 'needs',
      title: 'needs로 순서 정하기',
      detail: [
        '잡은 기본적으로 동시에 돈다. build에 needs: test를 주면 매트릭스로 만든 test 잡이 모두 성공한 뒤에만 build가 시작된다. 하나라도 실패하면 build는 건너뛴다.',
        'build 잡은 리눅스 amd64용 실행 파일을 만든다. 버전에는 GITHUB_SHA의 앞 7자리를 넣는다. 러너는 기본 셸이 bash라 ${GITHUB_SHA::7} 같은 문법을 쓸 수 있다.',
        'test 잡은 go test -coverprofile로 커버리지 파일도 남긴다. main 함수는 테스트하지 않으므로 커버리지가 100%는 아니다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'gh run view',
            note: '최근 실행의 잡 순서와 걸린 시간을 본다. ID와 시간은 매번 다르다',
            output: '✓ main ci · 20433102974\nTriggered via push about 2 minutes ago\n\nJOBS\n✓ test (ubuntu-latest) in 24s (ID 58618835011)\n✓ test (macos-latest) in 38s (ID 58618835013)\n✓ build in 19s (ID 58618911402)\n\nARTIFACTS\ncoverage-ubuntu-latest\ncoverage-macos-latest\nhello-api-linux-amd64\n\nFor more information about a job, try: gh run view --job=<job-id>\nView this run on GitHub: https://github.com/<your-github-id>/hello-api/actions/runs/20433102974',
          },
          {
            cmd: 'go test -coverprofile=/tmp/coverage.out ./... && go tool cover -func=/tmp/coverage.out',
            note: '내 맥에서 같은 커버리지를 계산해 본다. 커버리지 파일은 저장소에 남지 않도록 /tmp에 쓴다',
            output: 'ok  \thello-api\t0.004s\tcoverage: 76.2% of statements\nhello-api/hello.go:10:\tnewMux\t\t100.0%\nhello-api/hello.go:20:\twithRequestID\t100.0%\nhello-api/hello.go:31:\tgreeting\t100.0%\nhello-api/hello.go:38:\thelloHandler\t100.0%\nhello-api/main.go:12:\tmain\t\t0.0%\ntotal:\t\t\t(statements)\t76.2%',
          },
        ],
        check: 'build가 두 test 잡보다 늦게 시작하고 ARTIFACTS에 세 개가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '24s', from: 'ubuntu', to: 'actions', kind: 'response', label: 'ubuntu ✓', description: 'ubuntu 테스트가 먼저 끝난다. build는 아직 기다린다', apply: { nodes: { ubuntu: { status: 'stopped' } } } },
        { id: 'e2', time: '38s', from: 'macos', to: 'actions', kind: 'response', label: 'macos ✓', description: 'macOS 테스트까지 끝나 needs: test가 채워진다', apply: { nodes: { macos: { status: 'stopped' } } } },
        { id: 'e3', time: '40s', from: 'actions', to: 'build', kind: 'command', label: 'build 시작', description: '새 ubuntu 러너에서 리눅스 amd64 실행 파일을 만든다', apply: { nodes: { build: { status: 'running' } } } },
      ],
    },
    {
      id: 'artifact',
      title: '아티팩트 내려받기',
      detail: [
        'upload-artifact는 잡이 만든 파일을 실행에 붙여 GitHub에 보관한다. 러너가 사라져도 남는다. 기본 보관 기간은 90일이고, 실행 파일은 retention-days: 7로 짧게 잡았다.',
        '매트릭스 잡마다 이름이 같으면 충돌하므로 coverage-${{ matrix.os }}처럼 이름에 매트릭스 값을 넣는다.',
        'gh run download로 내 맥에 받는다. 받은 파일은 리눅스 x86-64용이라 맥에서 바로 실행되지는 않는다. file 명령으로 형식만 확인한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'mkdir -p ~/cicd-lab/artifacts && cd ~/cicd-lab/artifacts\ngh run download --repo <your-github-id>/hello-api -n hello-api-linux-amd64',
            note: '최근 실행의 실행 파일 아티팩트를 받는다. <your-github-id>를 자기 계정으로 바꾼다',
          },
          {
            cmd: 'file hello-api',
            note: '받은 파일의 형식을 본다. BuildID 값은 빌드마다 다르다',
            output: 'hello-api: ELF 64-bit LSB executable, x86-64, version 1 (SYSV), statically linked, Go BuildID=BL0CHEklxxdaKRUn8Xjv/P6EXBBg6Uap6Sxy2NzE7/IFM-AS5IswYTF7oWvV_E/Mnfp5YB3vSXruHOQ83pm, BuildID[sha1]=42972f847e1a35eec7f58a0cda7ba96cb7d0cd4b, stripped',
          },
          { cmd: 'ls -lh hello-api | awk \'{print $5}\'', note: '크기를 본다', output: '6.3M' },
        ],
        check: 'ELF 64-bit, x86-64, statically linked가 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '55s',
          from: 'build',
          to: 'artifacts',
          kind: 'data',
          label: 'upload',
          description: '실행 파일을 hello-api-linux-amd64로 올린다. 7일 뒤 지워진다',
          apply: {
            nodes: {
              build: { status: 'stopped' },
              artifacts: {
                items: [
                  { id: 'cu', label: 'coverage-ubuntu-latest' },
                  { id: 'cm', label: 'coverage-macos-latest' },
                  { id: 'bin', label: 'hello-api-linux-amd64', tone: 'new' },
                ],
              },
            },
          },
        },
        { id: 'e2', time: '+5m', from: 'artifacts', to: 'dev', kind: 'data', label: 'gh run download', description: '내 맥으로 아티팩트를 받는다', apply: { nodes: { dev: { status: 'active' } } } },
        { id: 'e3', time: '+5m', from: 'dev', to: 'dev', kind: 'control', label: 'file', description: '리눅스 x86-64용 정적 실행 파일임을 확인한다', apply: { nodes: { dev: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'strategy.matrix는 같은 잡을 값별로 여러 벌 만들어 동시에 돌린다. go.mod보다 낮은 Go 버전 매트릭스는 툴체인 자동 전환 때문에 의미가 없다.',
      'needs는 잡 사이 순서를 정한다. 매트릭스 잡이 모두 성공해야 다음 잡이 돈다.',
      'setup-go는 go.sum 해시를 키로 모듈과 빌드 캐시를 OS별로 저장하고 되살린다.',
      '아티팩트는 실행에 붙어 보관되는 파일이다. 기본 90일이고 retention-days로 줄인다.',
      'gh run download로 아티팩트를, gh cache list로 캐시를 터미널에서 본다.',
    ],
    commands: ['gh run view', 'gh cache list', 'gh run download -n hello-api-linux-amd64', 'go tool cover -func=/tmp/coverage.out'],
  },
}

export default lesson
