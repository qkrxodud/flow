import type { Lesson } from '../types'

const CI_YML = `name: ci

on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: go.mod
      - run: go vet ./...
      - run: go test -v ./...
`

const FAIL_OUT = `    hello_test.go:14: greeting("") = "hi, world", want "hello, world"
    hello_test.go:14: greeting("flow") = "hi, flow", want "hello, flow"
--- FAIL: TestGreeting (0.00s)
    hello_test.go:26: body = {"message":"hi, flow","version":"dev"}
--- FAIL: TestHelloHandler (0.00s)
FAIL
FAIL	hello-api	0.002s
FAIL`

const steps = (done: number, fail = false) =>
  ['checkout', 'setup-go', 'go vet', 'go test'].map((label, i) => ({
    id: `s${i}`,
    label,
    tone: i < done ? ('committed' as const) : fail && i === done ? ('warn' as const) : undefined,
  }))

const lesson: Lesson = {
  id: 'cicd-lab-02-first-workflow',
  category: 'cicd-lab',
  order: 2,
  section: 'Part1. CI',
  title: 'GitHub Actions 첫 워크플로',
  subtitle: 'push와 PR마다 GitHub의 러너가 hello-api를 받아 vet과 test를 돌리는 워크플로를 만들고, 실패한 PR까지 확인하는 실습',
  related: ['cicd-ci-pipeline', 'cicd-why'],
  lab: {
    prerequisites: ['01장의 ~/cicd-lab/hello-api 저장소와 GitHub 저장소 <your-github-id>/hello-api', 'gh auth login을 마친 GitHub CLI'],
    cleanup: ['gh pr close break-greeting --delete-branch   # 실패 확인용 PR을 닫는다. main과 워크플로는 남긴다'],
  },
  intro: {
    problem: '01장에서는 내 맥에서 go test를 직접 쳤다. 사람이 잊으면 테스트를 건너뛴 코드가 main에 들어가고, 내 맥에서만 되는 코드인지도 알 수 없다.',
    why: [
      'GitHub Actions는 저장소에 일어난 이벤트(push, pull request 등)마다 워크플로 파일에 적힌 잡을 GitHub가 준비한 깨끗한 가상 머신(러너)에서 실행한다. 공개 저장소의 표준 러너는 무료다.',
      '워크플로는 저장소 안의 .github/workflows/*.yml 파일이다. 코드와 함께 버전 관리되므로 누가 언제 CI를 바꿨는지도 남는다.',
      '이 장은 actions/checkout v7.0.1과 actions/setup-go v7.1.0을 쓴다. setup-go는 go.mod의 go 1.27을 읽어 1.27의 최신 패치를 설치한다.',
    ],
    goals: [
      '워크플로 파일의 on, jobs, runs-on, steps 구조를 익힌다',
      'push 한 번에 러너가 잡을 실행하는 흐름을 본다',
      'gh로 실행 목록과 결과를 본다',
      '테스트가 깨진 PR에 실패 체크가 붙는 것을 본다',
    ],
  },
  nodes: [
    { id: 'dev', label: '내 맥', kind: 'client', x: 120, y: 110, w: 200, sublabel: 'git push · gh' },
    { id: 'repo', label: '로컬 저장소', kind: 'git', x: 120, y: 330, w: 200, h: 110, sublabel: '~/cicd-lab/hello-api', items: [] },
    { id: 'github', label: 'GitHub 저장소', kind: 'git', x: 430, y: 110, w: 220, sublabel: 'main' },
    { id: 'actions', label: 'GitHub Actions', kind: 'pipeline', x: 430, y: 330, w: 220, sublabel: '이벤트 → 워크플로' },
    { id: 'runner', label: '러너', kind: 'host', x: 780, y: 330, w: 260, h: 170, sublabel: 'ubuntu-latest', status: 'removed', items: steps(0) },
    { id: 'checks', label: '실행 결과', kind: 'pipeline', x: 780, y: 110, w: 260, sublabel: 'Actions 탭 · PR 체크' },
  ],
  edges: [
    { id: 'dev-repo', from: 'dev', to: 'repo' },
    { id: 'repo-github', from: 'repo', to: 'github', label: 'push' },
    { id: 'github-actions', from: 'github', to: 'actions' },
    { id: 'actions-runner', from: 'actions', to: 'runner' },
    { id: 'runner-checks', from: 'runner', to: 'checks' },
  ],
  steps: [
    {
      id: 'workflow',
      title: '워크플로 파일 만들기',
      detail: [
        'name은 Actions 탭에 보일 이름이다. on은 언제 실행할지다. main에 push할 때와 pull request가 열리거나 갱신될 때 실행한다.',
        'jobs 아래 잡 test는 runs-on: ubuntu-latest 러너에서 돈다. steps는 위에서부터 차례로 실행된다. uses는 남이 만든 액션을, run은 셸 명령을 실행한다.',
        'checkout이 저장소 코드를 러너에 받고, setup-go가 Go를 설치한다. go-version-file로 go.mod의 버전을 따르게 하면 로컬과 CI의 Go 버전이 어긋나지 않는다. setup-go는 모듈 캐시도 기본으로 켠다.',
      ],
      lab: {
        files: [{ path: '.github/workflows/ci.yml', lang: 'yaml', content: CI_YML }],
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api && mkdir -p .github/workflows', note: '워크플로 폴더를 만들고 위 파일을 ci.yml로 저장한다' },
          {
            cmd: 'git add .github/workflows/ci.yml\ngit commit -m "ci: 첫 워크플로"',
            note: '워크플로를 커밋한다. 해시는 매번 다르다',
            output: '[main 9c2d4e1] ci: 첫 워크플로\n 1 file changed, 18 insertions(+)\n create mode 100644 .github/workflows/ci.yml',
          },
        ],
        check: 'git log --oneline 맨 위에 ci: 첫 워크플로가 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'dev',
          to: 'repo',
          kind: 'data',
          label: 'ci.yml',
          description: '.github/workflows/ci.yml을 만들어 커밋한다',
          apply: { nodes: { repo: { status: 'active', items: [{ id: 'wf', label: 'ci.yml', tone: 'new' }] } } },
        },
        { id: 'e2', time: '1s', from: 'repo', to: 'repo', kind: 'control', label: 'commit', description: '워크플로도 코드와 같이 버전 관리된다', apply: { nodes: { repo: { status: 'idle' } } } },
      ],
    },
    {
      id: 'push',
      title: 'push하면 러너가 돈다',
      detail: [
        'main에 push하면 GitHub가 push 이벤트를 만든다. Actions는 이 이벤트에 맞는 워크플로를 찾아 실행 하나(run)를 만들고, 잡마다 새 러너를 하나씩 배정한다.',
        '러너는 잡이 끝나면 버려지는 깨끗한 가상 머신이다. 그래서 내 맥에만 있던 파일이나 설정에 기대는 코드는 여기서 드러난다.',
        'gh run watch는 진행 중인 실행을 터미널에서 따라간다. 브라우저의 Actions 탭에서도 같은 내용을 본다.',
      ],
      lab: {
        commands: [
          { cmd: 'git push', note: 'main을 push해 워크플로를 실행시킨다', output: 'To https://github.com/<your-github-id>/hello-api.git\n   4b7e1d2..9c2d4e1  main -> main' },
          {
            cmd: 'gh run list --limit 1',
            note: '가장 최근 실행을 본다. ID와 시간은 매번 다르다',
            output: 'STATUS  TITLE           WORKFLOW  BRANCH  EVENT  ID           ELAPSED  AGE\n*       ci: 첫 워크플로  ci        main    push   20431877512  10s      less than a minute ago',
          },
          {
            cmd: 'gh run watch',
            note: '진행 중인 실행을 골라 끝날 때까지 지켜본다. 화면이 계속 갱신되다가 끝나면 아래 요약이 남는다. ID와 시간은 매번 다르다',
            output: "✓ main ci · 20431877512\nTriggered via push about 1 minute ago\n\nJOBS\n✓ test in 31s (ID 58614290377)\n  ✓ Set up job\n  ✓ Run actions/checkout@v7\n  ✓ Run actions/setup-go@v7\n  ✓ Run go vet ./...\n  ✓ Run go test -v ./...\n  ✓ Post Run actions/setup-go@v7\n  ✓ Post Run actions/checkout@v7\n  ✓ Complete job\n\n✓ Run ci (20431877512) completed with 'success'",
          },
        ],
        check: '실행이 끝난 뒤 gh run list의 STATUS가 ✓면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'github', kind: 'data', label: 'git push', description: '커밋이 GitHub의 main에 올라간다', apply: { nodes: { github: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'github', to: 'actions', kind: 'control', label: 'push 이벤트', description: 'on.push.branches에 main이 있어 워크플로 ci가 실행된다', apply: { nodes: { github: { status: 'idle' }, actions: { status: 'active' } } } },
        {
          id: 'e3',
          time: '5s',
          from: 'actions',
          to: 'runner',
          kind: 'command',
          label: '잡 test 배정',
          description: '새 ubuntu-latest 러너가 잡 test를 받는다',
          apply: { nodes: { actions: { status: 'idle' }, runner: { status: 'running', items: steps(0) } } },
        },
        {
          id: 'e4',
          time: '15s',
          from: 'runner',
          to: 'runner',
          kind: 'command',
          label: 'checkout · setup-go',
          description: '코드를 받고 go.mod의 1.27에 맞는 Go를 설치한다',
          apply: { nodes: { runner: { items: steps(2) } } },
        },
        {
          id: 'e5',
          time: '30s',
          from: 'runner',
          to: 'checks',
          kind: 'response',
          label: '✓ 성공',
          description: 'vet과 test가 종료 코드 0으로 끝나 실행이 성공한다',
          apply: { nodes: { runner: { status: 'idle', items: steps(4) }, checks: { status: 'active', sublabel: '✓ ci · main' } } },
        },
      ],
    },
    {
      id: 'result',
      title: '결과와 로그 보기',
      detail: [
        'gh run view는 실행의 잡과 결과를 요약한다. --log를 붙이면 단계별 로그 전체가 나온다. 줄마다 잡 이름, 단계 이름, 시각이 탭으로 구분되어 앞에 붙는다.',
        '터미널에서 그냥 치면 gh가 실행 목록을 보여 주고 고르게 한다. 출력을 grep으로 넘기면 고를 화면을 띄울 수 없어 run ID가 필요하다는 오류로 끝난다. 그래서 gh run list --json으로 최근 실행의 ID를 얻어 넘긴다.',
        '로그에서 go test -v의 PASS 줄을 찾으면, 내 맥에서 본 것과 같은 테스트가 러너에서도 돌았음을 확인할 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'gh run view',
            note: '최근 실행을 골라 요약을 본다. ID와 시간은 매번 다르다',
            output: '✓ main ci · 20431877512\nTriggered via push about 1 minute ago\n\nJOBS\n✓ test in 31s (ID 58614290377)\n\nFor more information about the job, try: gh run view --job=58614290377\nView this run on GitHub: https://github.com/<your-github-id>/hello-api/actions/runs/20431877512',
          },
          {
            cmd: "RUN_ID=$(gh run list --branch main --limit 1 --json databaseId -q '.[0].databaseId')\ngh run view $RUN_ID --log | grep -E -- '--- PASS|ok[[:space:]]+hello-api'",
            note: '최근 main 실행의 ID를 얻어 넘기고, 로그에서 테스트 결과 줄만 고른다. 시각은 매번 다르다',
            output: 'test\tRun go test -v ./...\t2026-12-18T10:43:05.2147731Z --- PASS: TestGreeting (0.00s)\ntest\tRun go test -v ./...\t2026-12-18T10:43:05.2148512Z --- PASS: TestHelloHandler (0.00s)\ntest\tRun go test -v ./...\t2026-12-18T10:43:05.2149027Z --- PASS: TestHealthz (0.00s)\ntest\tRun go test -v ./...\t2026-12-18T10:43:05.2153390Z ok  \thello-api\t0.004s',
          },
        ],
        check: '잡 test 앞에 ✓가 있고 로그에 --- PASS 세 줄과 ok hello-api 한 줄이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'checks', kind: 'request', label: 'gh run view', description: 'GitHub API로 실행과 잡의 결과를 읽는다', apply: { nodes: { dev: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'checks', to: 'dev', kind: 'response', label: '로그', description: '단계별 로그와 PASS 줄이 돌아온다', apply: { nodes: { dev: { status: 'idle' } } } },
      ],
    },
    {
      id: 'fail',
      title: '깨진 PR에 붙는 실패 체크',
      detail: [
        'CI가 쓸모 있는 순간은 실패할 때다. 브랜치에서 인사말을 hi로 바꾸고 PR을 연다. pull_request 이벤트로 같은 워크플로가 PR의 코드로 실행된다.',
        '테스트가 실패하면 go test가 종료 코드 1을 내고, 그 단계와 잡과 실행이 모두 실패가 된다. PR 화면에는 빨간 체크가 붙어 리뷰어가 머지 전에 알아챈다.',
      ],
      note: '저장소 Settings > Rules에서 이 체크를 필수로 걸면 실패한 PR은 머지 버튼이 막힌다.',
      lab: {
        commands: [
          {
            cmd: 'git switch -c break-greeting\nsed -i \'\' \'s/"hello, " + name/"hi, " + name/\' hello.go\ngit commit -am "인사말을 hi로"\ngit push -u origin break-greeting',
            note: '브랜치를 만들어 테스트를 깨는 변경을 push한다',
          },
          { cmd: 'gh pr create --fill', note: 'PR을 연다. 커밋 메시지가 제목이 된다', output: 'https://github.com/<your-github-id>/hello-api/pull/1' },
          {
            cmd: 'gh pr checks --watch',
            note: '체크가 끝날 때까지 지켜본다. 표 모양은 gh 버전에 따라 조금 다르다',
            output: 'Some checks were not successful\n0 cancelled, 1 failing, 0 successful, 0 skipped, and 0 pending checks\n\n   NAME             DESCRIPTION  ELAPSED  URL\nX  ci/test (pull_request)        29s      https://github.com/<your-github-id>/hello-api/actions/runs/20432011845/job/58614731102',
          },
          {
            cmd: "FAIL_ID=$(gh run list --branch break-greeting --limit 1 --json databaseId -q '.[0].databaseId')\ngh run view $FAIL_ID --log-failed | grep -E 'hello_test.go|FAIL'",
            note: 'break-greeting 브랜치의 최근 실행 ID를 넘겨, 실패한 단계의 로그에서 오류 줄과 FAIL 줄을 고른다. go test -v는 오류 줄을 --- FAIL 줄보다 먼저 찍는다. 테스트 표(map)를 도는 순서가 매번 달라 greeting 줄 두 개의 순서는 바뀔 수 있다. 로그 줄 앞의 잡·단계·시각은 생략했다',
            output: FAIL_OUT,
          },
          { cmd: 'git switch main', note: '실습용 브랜치에서 main으로 돌아온다. PR은 정리 명령으로 닫는다' },
        ],
        check: 'gh pr checks에 1 failing이 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'github', kind: 'data', label: 'PR #1', description: '깨진 브랜치를 push하고 PR을 연다', apply: { nodes: { github: { status: 'active', sublabel: 'PR #1' } } } },
        {
          id: 'e2',
          time: '1s',
          from: 'github',
          to: 'actions',
          kind: 'control',
          label: 'pull_request',
          description: 'PR 이벤트로 같은 워크플로가 PR의 코드로 실행된다',
          apply: { nodes: { github: { status: 'idle' }, actions: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '20s',
          from: 'actions',
          to: 'runner',
          kind: 'command',
          label: '잡 test',
          description: '새 러너에서 checkout, setup-go, vet까지는 통과한다',
          apply: { nodes: { actions: { status: 'idle' }, runner: { status: 'running', items: steps(3) } } },
        },
        {
          id: 'e4',
          time: '29s',
          from: 'runner',
          to: 'runner',
          kind: 'error',
          label: 'FAIL',
          description: 'go test가 종료 코드 1로 끝나 잡이 실패한다',
          apply: { nodes: { runner: { status: 'error', items: steps(3, true) } } },
        },
        {
          id: 'e5',
          time: '30s',
          from: 'runner',
          to: 'checks',
          kind: 'error',
          label: 'X 실패 체크',
          description: 'PR에 빨간 체크가 붙어 머지 전에 알 수 있다',
          apply: { nodes: { checks: { status: 'error', sublabel: 'X ci/test · PR #1' } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      '워크플로는 .github/workflows/*.yml이고, on이 실행 시점을, jobs와 steps가 할 일을 정한다.',
      '잡마다 새 러너가 배정되고, 끝나면 버려진다. 그래서 CI는 내 맥에만 기대는 코드를 드러낸다.',
      'setup-go는 go-version-file: go.mod로 로컬과 같은 Go 버전을 쓰고 모듈 캐시를 기본으로 켠다.',
      '명령이 0이 아닌 종료 코드를 내면 단계, 잡, 실행이 실패하고 PR에 실패 체크가 붙는다.',
      'gh run list, gh run view, gh pr checks로 브라우저 없이 결과를 본다.',
    ],
    commands: ['gh run list --limit 5', 'gh run watch', 'gh run view --log-failed', 'gh pr checks --watch'],
  },
}

export default lesson
