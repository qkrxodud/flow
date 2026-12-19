import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-02-first-container',
  category: 'docker-lab',
  order: 2,
  section: 'Part1. 시작',
  title: '첫 컨테이너',
  subtitle: 'nginx 컨테이너 하나로 run, ps, logs, exec, stop, start, rm까지 컨테이너의 한살이를 직접 따라가는 실습',
  related: ['docker-image-container', 'docker-why', 'docker-restart-healthcheck'],
  lab: {
    prerequisites: ['01장에서 확인한 Docker Desktop (컨텍스트 desktop-linux)', '맥의 8080 포트가 비어 있을 것 (다른 개발 서버가 127.0.0.1:8080을 쓰면 오류 없이 떠도 요청이 엇갈린다. 그때는 -p 18080:80처럼 바꾼다)'],
    cleanup: ['docker rm -f web sleeper 2>/dev/null'],
  },
  intro: {
    problem: '컨테이너를 띄웠는데 접속이 안 되거나, 지웠다고 생각했는데 docker ps -a에 수십 개가 쌓여 있다. 컨테이너가 언제 만들어지고, 멈추고, 사라지는지 모르면 상태가 꼬인다.',
    why: [
      '컨테이너는 이미지로 만든 격리된 프로세스다. 만들기(create), 시작(start), 멈추기(stop), 지우기(rm)가 따로 있다. docker run은 앞의 두 단계를 한 번에 한다.',
      '멈춘 컨테이너는 지우기 전까지 남아 있다. 다시 시작할 수도 있고 로그도 볼 수 있다. docker stop은 SIGTERM을 보내고, 10초 안에 끝나지 않으면 SIGKILL로 끝낸다.',
      '이 장은 Docker Engine 29.10.2와 nginx:1.30(nginx 1.30.9, Debian 13 trixie 기반), busybox:1.38 이미지로 실습한다.',
    ],
    goals: [
      'docker run -d -p로 nginx를 띄우고 맥에서 접속한다',
      'ps, logs, exec로 실행 중인 컨테이너를 들여다본다',
      'stop이 SIGTERM과 10초 뒤 SIGKILL로 끝내는 과정을 본다',
      'start, rm, --rm으로 컨테이너의 한살이를 마무리한다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 130, y: 120, w: 220, sublabel: '내 터미널' },
    { id: 'browser', label: 'localhost:8080', kind: 'host', x: 130, y: 330, w: 220, sublabel: '맥 브라우저·curl' },
    { id: 'image', label: 'nginx:1.30', kind: 'image', x: 130, y: 520, w: 220, sublabel: 'linux/arm64' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 450, y: 120, w: 220, sublabel: 'Engine 29.10.2' },
    { id: 'containerd', label: 'containerd', kind: 'daemon', x: 450, y: 330, w: 220, sublabel: 'runc로 프로세스' },
    { id: 'web', label: 'web', kind: 'container', x: 790, y: 230, w: 260, h: 130, sublabel: '80/tcp', status: 'removed', items: [] },
    { id: 'logs', label: '로그', kind: 'file', x: 790, y: 470, w: 260, sublabel: 'stdout · stderr', items: [] },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd', label: 'API' },
    { id: 'dockerd-containerd', from: 'dockerd', to: 'containerd' },
    { id: 'containerd-web', from: 'containerd', to: 'web' },
    { id: 'browser-web', from: 'browser', to: 'web', label: '8080→80', dashed: true },
    { id: 'image-containerd', from: 'image', to: 'containerd', dashed: true },
    { id: 'web-logs', from: 'web', to: 'logs', dashed: true },
  ],
  steps: [
    {
      id: 'run',
      title: 'docker run -d -p',
      detail: [
        'docker run은 이미지로 컨테이너를 만들고 바로 시작한다. -d는 백그라운드로 돌리고 컨테이너 ID만 찍는다. --name을 주지 않으면 엔진이 아무 이름이나 붙인다.',
        '-p 8080:80은 맥의 8080 포트를 컨테이너의 80 포트로 잇는다. 컨테이너는 가상 머신 안의 격리된 네트워크에 있으므로 이 매핑이 없으면 맥에서 닿지 않는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker run -d --name web -p 8080:80 nginx:1.30',
            note: '이미지가 없으면 먼저 받는다. 마지막 줄의 긴 값이 컨테이너 ID다',
            output: "Unable to find image 'nginx:1.30' locally\n1.30: Pulling from library/nginx\n...\nStatus: Downloaded newer image for nginx:1.30\nb364d3391049643b007e533b2247363e17b84f8d4f7de7eb1a611d540b604588",
          },
          {
            cmd: 'curl -sI localhost:8080 | head -n 2',
            note: '맥에서 매핑한 포트로 접속한다',
            output: 'HTTP/1.1 200 OK\nServer: nginx/1.30.9',
          },
        ],
        check: '200 OK와 Server: nginx가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'run -d -p', description: 'CLI가 컨테이너 생성과 시작, 포트 매핑을 요청한다', apply: { nodes: { cli: { status: 'active' }, dockerd: { status: 'active' } } } },
        { id: 'e2', time: '3s', from: 'image', to: 'containerd', kind: 'data', label: '레이어', description: '받은 nginx:1.30 레이어 위에 쓰기 가능한 층을 하나 얹어 파일 시스템을 만든다' },
        { id: 'e3', time: '3.2s', from: 'containerd', to: 'web', kind: 'command', label: 'runc start', description: 'runc가 네임스페이스로 격리된 nginx 프로세스를 띄운다', apply: { nodes: { web: { status: 'running', items: [{ id: 'pid', label: 'PID 1 nginx', tone: 'new' }] } } } },
        { id: 'e4', time: '5s', from: 'browser', to: 'web', kind: 'request', label: 'HEAD /', description: '맥의 8080으로 온 요청이 컨테이너의 80으로 전달된다', apply: { nodes: { cli: { status: 'idle' }, dockerd: { status: 'idle' } } } },
        { id: 'e5', time: '5s', from: 'web', to: 'browser', kind: 'response', label: '200 OK', description: 'nginx가 응답한다' },
      ],
    },
    {
      id: 'ps',
      title: 'docker ps로 상태 보기',
      detail: [
        'docker ps는 실행 중인 컨테이너만 보여 준다. STATUS의 Up은 실행 중이라는 뜻이고, PORTS에 포트 매핑이 보인다.',
        '-a를 붙이면 멈춘 컨테이너까지 모두 보인다. --filter와 --format으로 원하는 것만 골라 볼 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker ps',
            note: '실행 중인 컨테이너 목록을 본다. ID와 시간은 다르다',
            output:
              'CONTAINER ID   IMAGE        COMMAND                  CREATED         STATUS         PORTS                                     NAMES\nb364d3391049   nginx:1.30   "/docker-entrypoint.…"   3 seconds ago   Up 2 seconds   0.0.0.0:8080->80/tcp, [::]:8080->80/tcp   web',
          },
        ],
        check: 'NAMES가 web이고 STATUS가 Up으로 시작하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'GET /containers', description: '엔진에 실행 중인 컨테이너 목록을 묻는다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'dockerd', to: 'cli', kind: 'response', label: 'Up · 8080->80', description: '상태와 포트 매핑이 돌아온다', apply: { nodes: { cli: { status: 'idle' } } } },
      ],
    },
    {
      id: 'logs',
      title: 'logs와 exec로 들여다보기',
      detail: [
        '컨테이너 안 프로세스가 표준 출력과 표준 에러로 쓴 내용은 엔진이 모아 둔다. docker logs가 그것을 보여 주고, -f는 계속 따라간다. 공식 nginx 이미지는 접근 로그를 표준 출력으로 보낸다.',
        'docker exec는 실행 중인 컨테이너 안에서 새 프로세스를 하나 더 띄운다. -it를 붙이면 셸을 열고 직접 명령을 칠 수 있다. 나올 때는 exit다. 컨테이너의 PID 1인 nginx는 그대로 돈다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker logs --tail 2 web',
            note: '마지막 두 줄을 본다. 방금 curl의 요청이 접근 로그로 남아 있다',
            output: '2026/12/18 10:44:07 [notice] 1#1: start worker process 38\n192.168.65.1 - - [18/Dec/2026:10:44:09 +0000] "HEAD / HTTP/1.1" 200 0 "-" "curl/8.7.1" "-"',
          },
          { cmd: 'docker logs -f web', note: '로그를 계속 따라간다. 다른 터미널에서 curl localhost:8080을 치면 한 줄씩 늘어난다. Ctrl+C로 빠져나온다' },
          {
            cmd: 'docker exec web sh -c \'hostname; head -n 1 /etc/os-release; ls /usr/share/nginx/html\'',
            note: '컨테이너 안에서 명령 하나를 실행한다. hostname은 컨테이너 ID 앞 12자리다',
            output: 'b364d3391049\nPRETTY_NAME="Debian GNU/Linux 13 (trixie)"\n50x.html\nindex.html',
          },
          { cmd: 'docker exec -it web sh', note: '셸에 들어간다. ps가 없는 이미지라 ls /proc로 프로세스 번호를 볼 수 있다. exit로 나온다' },
        ],
        check: '접근 로그 한 줄과 Debian GNU/Linux 13이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'web', to: 'logs', kind: 'data', label: 'stdout', description: 'nginx의 접근 로그가 표준 출력으로 나가 엔진의 로그 파일에 쌓인다', apply: { nodes: { logs: { items: [{ id: 'l1', label: '"HEAD / HTTP/1.1" 200', tone: 'new' }] } } } },
        { id: 'e2', time: '1s', from: 'cli', to: 'dockerd', kind: 'request', label: 'logs', description: 'docker logs가 엔진에 모아 둔 로그를 요청한다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e3', time: '2s', from: 'dockerd', to: 'containerd', kind: 'command', label: 'exec sh', description: 'docker exec가 같은 네임스페이스 안에 새 프로세스를 띄운다' },
        {
          id: 'e4',
          time: '2s',
          from: 'containerd',
          to: 'web',
          kind: 'command',
          label: '새 프로세스',
          description: 'PID 1인 nginx 옆에서 sh가 돌고, 끝나면 사라진다',
          apply: { nodes: { cli: { status: 'idle' }, web: { items: [{ id: 'pid', label: 'PID 1 nginx' }, { id: 'sh', label: 'sh (exec)', tone: 'new' }] } } },
        },
      ],
    },
    {
      id: 'stop',
      title: 'stop: SIGTERM, 그리고 10초 뒤 SIGKILL',
      detail: [
        'docker stop은 PID 1에 이미지의 STOPSIGNAL을 보낸다. nginx 이미지는 SIGQUIT으로 정해 두어 하던 요청을 마치고 바로 끝난다. 종료 코드는 0이다.',
        '신호를 처리하지 않는 프로세스는 기다려도 끝나지 않는다. busybox의 sleep은 PID 1로 돌 때 SIGTERM을 무시하므로, 엔진이 10초를 기다린 뒤 SIGKILL로 끝낸다. 종료 코드는 128+9인 137이다.',
        '멈춘 컨테이너는 지워지지 않는다. docker start로 같은 컨테이너를 다시 시작할 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'time docker stop web', note: 'nginx는 금방 끝난다', output: 'web\ndocker stop web  0.01s user 0.01s system 4% cpu 0.404 total' },
          {
            cmd: 'docker run -d --name sleeper busybox:1.38 sleep 3600\ntime docker stop sleeper',
            note: 'SIGTERM을 무시하는 프로세스는 10초 뒤에 강제로 끝난다',
            output: '…컨테이너 ID…\nsleeper\ndocker stop sleeper  0.01s user 0.01s system 0% cpu 10.170 total',
          },
          {
            cmd: "docker ps -a --filter name=web --filter name=sleeper --format 'table {{.Names}}\\t{{.Status}}'",
            note: '멈춘 컨테이너의 종료 코드를 본다',
            output: 'NAMES     STATUS\nsleeper   Exited (137) 5 seconds ago\nweb       Exited (0) 20 seconds ago',
          },
        ],
        check: 'web은 Exited (0), sleeper는 Exited (137)이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dockerd', to: 'web', kind: 'control', label: 'SIGQUIT', description: '엔진이 nginx 이미지의 STOPSIGNAL인 SIGQUIT을 보내고, nginx가 바로 끝난다', apply: { nodes: { web: { status: 'stopped', sublabel: 'Exited (0)', items: [] } } } },
        { id: 'e2', time: '1s', from: 'cli', to: 'dockerd', kind: 'command', label: 'stop sleeper', description: 'sleeper에는 SIGTERM을 보낸다. sleep은 이 신호를 처리하지 않는다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e3', time: '11s', from: 'dockerd', to: 'dockerd', kind: 'control', label: 'SIGKILL', description: '10초가 지나도 끝나지 않아 SIGKILL로 강제 종료한다. 종료 코드는 137이다', apply: { nodes: { dockerd: { status: 'idle' } } } },
      ],
    },
    {
      id: 'start-rm',
      title: 'start, rm, 그리고 --rm',
      detail: [
        'docker start는 멈춘 컨테이너를 같은 설정으로 다시 띄운다. 컨테이너 안에 쓴 파일도 그대로 남아 있다. 쓰기 가능한 층은 컨테이너를 지울 때 사라진다.',
        '실행 중인 컨테이너는 docker rm으로 바로 지울 수 없다. 멈추고 지우거나 rm -f로 강제로 지운다.',
        '한 번 쓰고 버릴 컨테이너는 docker run --rm으로 띄운다. 끝나면 엔진이 알아서 지운다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker start web', note: '멈춘 web을 다시 시작한다', output: 'web' },
          {
            cmd: 'docker rm web',
            note: '실행 중이라 거절된다',
            output: 'Error response from daemon: cannot remove container "web": container is running: stop the container before removing or force remove',
          },
          { cmd: 'docker rm -f web sleeper', note: '강제로 지운다', output: 'web\nsleeper' },
          { cmd: "docker run --rm busybox:1.38 sh -c 'echo hi from $(hostname)'", note: '끝나면 바로 지워지는 컨테이너다. hostname은 매번 다르다', output: 'hi from 971bdec76620' },
        ],
        check: 'docker ps -a에 web과 sleeper가 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'containerd', to: 'web', kind: 'command', label: 'start', description: '같은 컨테이너가 같은 설정과 쓰기 층으로 다시 뜬다', apply: { nodes: { web: { status: 'running', sublabel: '80/tcp', items: [{ id: 'pid', label: 'PID 1 nginx' }] } } } },
        { id: 'e2', time: '2s', from: 'cli', to: 'dockerd', kind: 'command', label: 'rm -f', description: '실행 중인 컨테이너를 강제로 멈추고 지운다', apply: { nodes: { cli: { status: 'active' } } } },
        {
          id: 'e3',
          time: '2.5s',
          from: 'dockerd',
          to: 'web',
          kind: 'control',
          label: '삭제',
          description: '쓰기 가능한 층과 로그가 함께 사라진다. 이미지는 남는다',
          apply: { nodes: { cli: { status: 'idle' }, web: { status: 'removed', items: [] }, logs: { items: [] } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'docker run은 create와 start를 한 번에 한다. -d는 백그라운드, -p 맥포트:컨테이너포트는 포트 매핑이다.',
      'docker ps는 실행 중인 것만, ps -a는 멈춘 것까지 보여 준다.',
      'logs는 표준 출력과 에러를 보여 주고, exec는 실행 중인 컨테이너 안에 새 프로세스를 띄운다.',
      'stop은 STOPSIGNAL(기본 SIGTERM)을 보내고 10초 뒤 SIGKILL로 끝낸다. 종료 코드 137은 SIGKILL이다.',
      '멈춘 컨테이너는 지우기 전까지 남는다. 한 번 쓸 컨테이너는 --rm으로 띄운다.',
    ],
    commands: ['docker run -d --name web -p 8080:80 nginx:1.30', 'docker ps -a', 'docker logs -f web', 'docker exec -it web sh', 'docker stop web', 'docker rm -f web'],
  },
}

export default lesson
