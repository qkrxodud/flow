import type { Lesson } from '../types'

const DOCKERFILE = `FROM nginx:1.30-alpine
HEALTHCHECK --interval=5s --timeout=2s --start-period=5s --retries=3 \\
  CMD wget -q --spider http://localhost/ || exit 1
`

const lesson: Lesson = {
  id: 'docker-lab-11-restart-healthcheck',
  category: 'docker-lab',
  order: 11,
  section: 'Part4. 운영',
  title: '재시작 정책과 헬스체크',
  subtitle: '죽은 컨테이너를 dockerd가 다시 띄우는 재시작 정책과, 살아 있지만 응답하지 않는 컨테이너를 찾아내는 헬스체크 실습',
  related: ['docker-restart-healthcheck', 'docker-image-container', 'docker-dockerfile-build'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중 (01장)', '10장까지 진행했다면 docker compose down으로 앱을 내려 두기'],
    cleanup: ['docker rm -f crash always web-hc web-hc2', 'docker image rm web-hc:1'],
  },
  intro: {
    problem: '컨테이너 안 프로세스는 언젠가 죽는다. 새벽에 앱이 죽으면 아침까지 서비스가 멈춘다. 프로세스는 살아 있는데 요청에 응답하지 못하는 상태라면 docker ps만 봐서는 알 수조차 없다.',
    why: [
      '재시작 정책(--restart)을 주면 컨테이너의 주 프로세스가 끝날 때 dockerd가 정책에 따라 다시 시작한다. 사람이 손대지 않아도 짧은 장애는 스스로 회복된다.',
      '헬스체크(HEALTHCHECK)는 dockerd가 주기적으로 컨테이너 안에서 검사 명령을 실행해 healthy와 unhealthy를 가린다. 프로세스가 살아 있어도 응답이 없으면 unhealthy가 된다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2)과 busybox:1.38, nginx:1.30-alpine 이미지로 실습한다.',
    ],
    goals: [
      'on-failure:3 정책이 세 번까지 다시 시작하는 것을 본다',
      'always와 unless-stopped의 차이를 안다',
      'Dockerfile의 HEALTHCHECK로 starting, healthy, unhealthy를 본다',
      'docker inspect로 검사 기록을 읽는다',
      'unhealthy여도 Docker는 컨테이너를 다시 띄우지 않는다는 것을 확인한다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 120, w: 180, sublabel: 'run --restart' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 400, y: 120, w: 220, sublabel: '재시작 감시자' },
    { id: 'containerd', label: 'containerd', kind: 'daemon', x: 400, y: 320, w: 220, sublabel: 'runc로 프로세스 실행' },
    { id: 'probe', label: '헬스체크', kind: 'pipeline', x: 400, y: 510, w: 220, sublabel: '5초마다 wget' },
    { id: 'app', label: '컨테이너', kind: 'container', x: 760, y: 220, w: 260, h: 120, sublabel: '주 프로세스 PID 1', items: [] },
    { id: 'state', label: 'State', kind: 'file', x: 760, y: 470, w: 260, h: 110, sublabel: 'docker inspect', items: [] },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd' },
    { id: 'dockerd-containerd', from: 'dockerd', to: 'containerd' },
    { id: 'containerd-app', from: 'containerd', to: 'app' },
    { id: 'probe-app', from: 'probe', to: 'app', dashed: true },
    { id: 'dockerd-state', from: 'dockerd', to: 'state', dashed: true },
  ],
  steps: [
    {
      id: 'on-failure',
      title: 'on-failure: 실패할 때만 다시',
      detail: [
        '--restart on-failure:3은 주 프로세스가 0이 아닌 코드로 끝날 때만 다시 시작한다. 숫자는 최대 재시작 횟수다. 세 번 다시 시작하고도 실패하면 그대로 멈춘다.',
        'dockerd는 재시작 사이에 기다리는 시간을 100ms에서 시작해 두 배씩 늘린다. 계속 죽는 컨테이너가 CPU를 태우지 않게 하려는 것이다.',
        '기본값은 no다. 정책을 주지 않은 컨테이너는 끝나면 Exited로 남을 뿐 다시 뜨지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/11-restart-healthcheck && cd ~/docker-lab/11-restart-healthcheck', note: '이 장의 실습 폴더를 만든다' },
          {
            cmd: "docker run -d --name crash --restart on-failure:3 busybox:1.38 sh -c 'echo start; sleep 1; exit 1'",
            note: '1초 뒤 코드 1로 끝나는 컨테이너를 띄운다. 출력은 컨테이너 ID다',
            output: '0bbc54007626b9b3d4e1f3bd994d7cc33e1de7011a19880621dae7a7a7b89491',
          },
          {
            cmd: "sleep 12; docker inspect --format '{{.RestartCount}} {{.State.Status}} {{.State.ExitCode}}' crash",
            note: '재시작 횟수, 상태, 마지막 종료 코드를 본다',
            output: '3 exited 1',
          },
          { cmd: 'docker logs crash', note: '처음 실행과 재시작 세 번의 로그가 쌓여 있다', output: 'start\nstart\nstart\nstart' },
        ],
        check: 'RestartCount가 3이고 start가 네 줄이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'on-failure:3', description: '재시작 정책을 담아 컨테이너를 만든다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'containerd', to: 'app', kind: 'command', label: 'sh 시작', description: 'containerd가 runc로 주 프로세스를 띄운다', apply: { nodes: { app: { status: 'running', items: [{ id: 'r', label: 'RestartCount 0' }] } } } },
        { id: 'e3', time: '1s', from: 'app', to: 'dockerd', kind: 'error', label: 'exit 1', description: '주 프로세스가 코드 1로 끝나 컨테이너가 멈춘다', apply: { nodes: { app: { status: 'stopped' } } } },
        {
          id: 'e4',
          time: '1.1s',
          from: 'dockerd',
          to: 'containerd',
          kind: 'control',
          label: '재시작',
          description: '정책에 따라 다시 시작한다. 대기 시간은 매번 두 배로 는다',
          apply: { nodes: { app: { status: 'running', items: [{ id: 'r', label: 'RestartCount 1', tone: 'new' }] } } },
        },
        {
          id: 'e5',
          time: '6s',
          from: 'dockerd',
          to: 'state',
          kind: 'data',
          label: '3회 초과',
          description: '세 번 다시 시작하고도 실패해 더는 시작하지 않는다',
          apply: {
            nodes: {
              dockerd: { status: 'idle' },
              app: { status: 'stopped', items: [{ id: 'r', label: 'RestartCount 3', tone: 'warn' }] },
              state: { items: [{ id: 's', label: 'exited · code 1' }] },
            },
          },
        },
      ],
    },
    {
      id: 'always',
      title: 'always와 unless-stopped',
      detail: [
        'always는 종료 코드와 상관없이 항상 다시 시작한다. 직접 docker stop으로 멈추면 그때는 다시 시작하지 않는다. 하지만 Docker Desktop이 재시작되면 멈춰 둔 컨테이너도 다시 뜬다.',
        'unless-stopped는 always와 같되, 직접 멈춘 컨테이너는 Docker가 재시작돼도 멈춘 채로 둔다. 서버에서 상시 도는 서비스에는 보통 unless-stopped를 쓴다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker run -d --name always --restart always busybox:1.38 sh -c 'sleep 2; exit 1'\nsleep 5; docker ps --filter name=always --format 'table {{.Names}}\\t{{.Status}}'",
            note: '2초마다 끝나는 컨테이너가 계속 다시 뜨는지 본다',
            output: 'NAMES    STATUS\nalways   Up Less than a second',
          },
          {
            cmd: "docker stop always\ndocker ps -a --filter name=always --format 'table {{.Names}}\\t{{.Status}}'",
            note: '직접 멈추면 다시 시작하지 않는다',
            output: 'always\nNAMES    STATUS\nalways   Exited (1) Less than a second ago',
          },
          { cmd: 'docker update --restart unless-stopped always', note: '이미 있는 컨테이너의 정책을 바꾼다', output: 'always' },
        ],
        check: 'stop 뒤 STATUS가 Exited로 남아 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'always', description: '항상 다시 시작하는 정책으로 띄운다', apply: { nodes: { app: { status: 'running', items: [{ id: 'r', label: 'policy always' }] } } } },
        { id: 'e2', time: '2s', from: 'app', to: 'dockerd', kind: 'error', label: 'exit 1', description: '프로세스가 끝나도 곧바로 다시 시작된다' },
        { id: 'e3', time: '5s', from: 'cli', to: 'dockerd', kind: 'command', label: 'docker stop', description: '직접 멈추면 dockerd가 그 사실을 기록하고 다시 시작하지 않는다', apply: { nodes: { app: { status: 'stopped' }, state: { items: [{ id: 's', label: '사용자가 멈춤' }] } } } },
      ],
    },
    {
      id: 'healthcheck',
      title: 'Dockerfile의 HEALTHCHECK',
      detail: [
        'HEALTHCHECK는 검사 명령과 주기를 이미지에 적어 둔다. dockerd가 interval마다 컨테이너 안에서 CMD를 실행하고, 종료 코드 0이면 성공, 1이면 실패로 센다.',
        'start-period 동안의 실패는 세지 않는다. 앱이 뜨는 동안 상태는 health: starting이다. 첫 성공이 나오면 healthy가 된다.',
        'nginx:1.30-alpine에는 curl이 없고 busybox의 wget이 있다. --spider는 본문을 받지 않고 응답 코드만 본다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE }],
        commands: [
          { cmd: 'docker build -t web-hc:1 .', note: '헬스체크가 들어간 이미지를 만든다' },
          {
            cmd: "docker run -d --name web-hc web-hc:1\ndocker ps --filter name=web-hc --format 'table {{.Names}}\\t{{.Status}}'",
            note: '띄운 직후 상태를 본다',
            output: 'NAMES    STATUS\nweb-hc   Up 1 second (health: starting)',
          },
          {
            cmd: "sleep 8; docker ps --filter name=web-hc --format 'table {{.Names}}\\t{{.Status}}'",
            note: '첫 검사가 성공하면 healthy가 된다',
            output: 'NAMES    STATUS\nweb-hc   Up 8 seconds (healthy)',
          },
        ],
        check: 'STATUS 끝이 (health: starting)에서 (healthy)로 바뀌면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'run web-hc', description: '이미지의 HEALTHCHECK 설정이 컨테이너에 따라 붙는다', apply: { nodes: { app: { status: 'running', sublabel: 'nginx:1.30-alpine', items: [{ id: 'h', label: 'health: starting', tone: 'new' }] } } } },
        { id: 'e2', time: '5s', from: 'probe', to: 'app', kind: 'request', label: 'wget --spider', description: 'dockerd가 컨테이너 안에서 검사 명령을 실행한다', apply: { nodes: { probe: { status: 'active' } } } },
        {
          id: 'e3',
          time: '5s',
          from: 'app',
          to: 'probe',
          kind: 'response',
          label: 'exit 0',
          description: 'nginx가 200으로 답해 검사가 성공한다',
          apply: { nodes: { probe: { status: 'idle' }, app: { items: [{ id: 'h', label: 'healthy' }] }, state: { items: [{ id: 's', label: 'Health: healthy' }] } } },
        },
      ],
    },
    {
      id: 'unhealthy',
      title: 'unhealthy가 되는 순간',
      detail: [
        '연속 실패가 retries(3번)에 닿으면 unhealthy가 된다. 여기서는 index.html을 지워 nginx가 403을 내게 만든다. 프로세스는 멀쩡히 살아 있다.',
        'docker inspect의 .State.Health에는 최근 검사 다섯 번의 시작 시각, 종료 코드, 출력이 남는다. 왜 실패했는지 여기서 바로 읽는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker exec web-hc rm /usr/share/nginx/html/index.html', note: '첫 페이지를 지워 응답을 망가뜨린다' },
          {
            cmd: "sleep 17; docker ps --filter name=web-hc --format 'table {{.Names}}\\t{{.Status}}'",
            note: '세 번 연속 실패를 기다린다',
            output: 'NAMES    STATUS\nweb-hc   Up 25 seconds (unhealthy)',
          },
          {
            cmd: "docker inspect --format '{{json .State.Health}}' web-hc | python3 -m json.tool | head -15",
            note: '검사 기록을 보기 좋게 출력한다. 시각은 매번 다르다',
            output:
              '{\n    "Status": "unhealthy",\n    "FailingStreak": 4,\n    "Log": [\n        {\n            "Start": "2026-12-18T10:44:38.737226089Z",\n            "End": "2026-12-18T10:44:38.779890797Z",\n            "ExitCode": 0,\n            "Output": ""\n        },\n        {\n            "Start": "2026-12-18T10:44:43.780420216Z",\n            "End": "2026-12-18T10:44:43.826514508Z",\n            "ExitCode": 1,\n            "Output": "wget: server returned error: HTTP/1.1 403 Forbidden\\n"',
          },
        ],
        check: 'STATUS가 (unhealthy)이고 Log의 Output에 403 Forbidden이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '10s', from: 'cli', to: 'app', kind: 'command', label: 'rm index.html', description: '응답을 망가뜨린다. nginx 프로세스는 그대로다' },
        { id: 'e2', time: '15s', from: 'probe', to: 'app', kind: 'request', label: 'wget', description: '다음 검사가 실행된다', apply: { nodes: { probe: { status: 'active' } } } },
        { id: 'e3', time: '15s', from: 'app', to: 'probe', kind: 'error', label: '403', description: '검사가 실패하고 FailingStreak가 1 오른다', apply: { nodes: { app: { items: [{ id: 'h', label: 'FailingStreak 1', tone: 'warn' }] } } } },
        {
          id: 'e4',
          time: '25s',
          from: 'dockerd',
          to: 'state',
          kind: 'data',
          label: 'unhealthy',
          description: '세 번 연속 실패해 상태가 unhealthy로 바뀐다',
          apply: { nodes: { probe: { status: 'idle' }, app: { status: 'error', items: [{ id: 'h', label: 'unhealthy', tone: 'warn' }] }, state: { items: [{ id: 's', label: 'Health: unhealthy', tone: 'warn' }] } } },
        },
      ],
    },
    {
      id: 'no-restart',
      title: 'unhealthy여도 다시 뜨지 않는다',
      detail: [
        'Docker 엔진은 unhealthy 컨테이너를 다시 시작하지 않는다. 재시작 정책은 프로세스가 끝났을 때만 동작하기 때문이다. RestartCount는 0 그대로다.',
        'unhealthy를 보고 컨테이너를 바꾸는 일은 오케스트레이터 몫이다. Compose는 depends_on의 service_healthy 조건에, Swarm과 쿠버네티스는 교체와 트래픽 제외에 이 상태를 쓴다.',
        '헬스체크는 docker run 옵션으로도 줄 수 있다. 이미지를 고치지 않고 검사만 바꿀 때 쓴다.',
      ],
      note: '쿠버네티스는 Dockerfile의 HEALTHCHECK를 쓰지 않는다. 대신 파드 스펙의 livenessProbe와 readinessProbe를 쓴다.',
      lab: {
        commands: [
          {
            cmd: "docker inspect --format '{{.State.Health.Status}} {{.State.Health.FailingStreak}} {{.RestartCount}}' web-hc",
            note: '상태, 연속 실패 수, 재시작 횟수를 함께 본다',
            output: 'unhealthy 4 0',
          },
          {
            cmd: "docker run -d --name web-hc2 --health-cmd 'wget -q --spider http://localhost/ || exit 1' --health-interval 5s --health-retries 3 nginx:1.30-alpine\nsleep 7; docker ps --filter name=web-hc2 --format 'table {{.Names}}\\t{{.Status}}'",
            note: 'Dockerfile 없이 run 옵션으로 헬스체크를 준다',
            output: 'NAMES     STATUS\nweb-hc2   Up 7 seconds (healthy)',
          },
        ],
        check: 'web-hc의 RestartCount가 0이고 web-hc2가 healthy면 된다',
      },
      events: [
        { id: 'e1', time: '30s', from: 'dockerd', to: 'state', kind: 'data', label: 'RestartCount 0', description: '프로세스가 살아 있어 재시작 정책은 동작하지 않는다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '31s', from: 'cli', to: 'dockerd', kind: 'command', label: '--health-cmd', description: 'run 옵션으로 검사 명령을 주어 새 컨테이너를 띄운다', apply: { nodes: { dockerd: { status: 'idle' }, app: { status: 'running', items: [{ id: 'h', label: 'web-hc2 healthy' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '--restart는 no(기본), on-failure[:N], always, unless-stopped 네 가지다.',
      '재시작 정책은 주 프로세스가 끝났을 때만 동작하고, 대기 시간은 두 배씩 늘어난다.',
      'HEALTHCHECK는 dockerd가 컨테이너 안에서 주기적으로 실행하는 검사다. starting, healthy, unhealthy 세 상태가 있다.',
      '검사 기록은 docker inspect의 .State.Health에 최근 다섯 번이 남는다.',
      'Docker 엔진은 unhealthy 컨테이너를 다시 시작하지 않는다. 교체는 Compose, Swarm, 쿠버네티스가 한다.',
    ],
    commands: [
      'docker run -d --restart unless-stopped IMAGE',
      'docker update --restart on-failure:3 NAME',
      "docker inspect --format '{{.RestartCount}}' NAME",
      "docker inspect --format '{{json .State.Health}}' NAME",
    ],
  },
}

export default lesson
