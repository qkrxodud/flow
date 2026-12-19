import type { Lesson } from '../types'

const DOCKERFILE = `FROM alpine:3.25
RUN addgroup -S app && adduser -S -G app -u 10001 app
USER app
CMD ["id"]
`

const TRIVY = 'docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache aquasec/trivy:0.77.0'

const lesson: Lesson = {
  id: 'docker-lab-15-security',
  category: 'docker-lab',
  order: 15,
  section: 'Part4. 운영',
  title: '보안 기본',
  subtitle: 'non-root 사용자, 읽기 전용 파일 시스템, capability 줄이기, 이미지 취약점 스캔으로 컨테이너가 뚫려도 피해를 좁히는 실습',
  related: ['docker-isolation', 'docker-multistage-build', 'docker-dockerfile-build'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중 (01장)', '14장에서 본 namespace와 커널 공유 개념', '스캔 DB를 받을 인터넷 연결 (약 150MB)'],
    cleanup: ['docker image rm nonroot:1', 'docker volume rm trivy-cache'],
  },
  intro: {
    problem: '컨테이너는 호스트와 커널을 함께 쓴다. 앱에 취약점이 있어 공격자가 컨테이너 안에서 명령을 실행하게 되면, root로 돌고 쓰기와 특권이 모두 열린 컨테이너는 호스트로 넘어갈 발판이 된다.',
    why: [
      '보안 기본은 뚫렸을 때 할 수 있는 일을 줄이는 것이다. root가 아닌 사용자로 돌리고, 파일 시스템을 읽기 전용으로 두고, 필요 없는 리눅스 capability를 빼고, 권한 상승을 막는다.',
      '이미지에 든 패키지의 알려진 취약점(CVE)은 스캐너로 찾는다. 이 장은 오픈 소스 스캐너 Trivy 0.77.0을 컨테이너로 돌린다. 패키지가 적은 distroless 이미지는 찾을 것 자체가 적다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2)과 alpine:3.25, nginx:1.30-alpine, gcr.io/distroless/static-debian13:nonroot, aquasec/trivy:0.77.0으로 실습한다.',
    ],
    goals: [
      '기본 root 사용자와 USER로 바꾼 사용자를 비교한다',
      '--read-only와 --tmpfs로 쓰기를 막는다',
      '--cap-drop ALL로 capability를 비우고 필요한 것만 더한다',
      'no-new-privileges로 권한 상승을 막는다',
      'Trivy로 이미지를 스캔하고 distroless와 비교한다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 110, w: 180, sublabel: '보안 옵션' },
    { id: 'image', label: '이미지', kind: 'image', x: 120, y: 330, w: 220, h: 110, sublabel: 'USER · 패키지', items: [] },
    { id: 'runc', label: 'runc', kind: 'daemon', x: 420, y: 110, w: 220, sublabel: '보안 설정 적용' },
    { id: 'kernel', label: '커널', kind: 'host', x: 420, y: 330, w: 220, h: 110, sublabel: 'capability · seccomp', items: [] },
    { id: 'app', label: '컨테이너', kind: 'container', x: 780, y: 210, w: 260, h: 140, sublabel: '공격받았다고 가정', items: [] },
    { id: 'trivy', label: 'Trivy', kind: 'pipeline', x: 420, y: 520, w: 220, sublabel: '0.77.0' },
    { id: 'db', label: '취약점 DB', kind: 'file', x: 780, y: 500, w: 260, sublabel: 'trivy-db 약 150MB' },
  ],
  edges: [
    { id: 'cli-runc', from: 'cli', to: 'runc' },
    { id: 'image-runc', from: 'image', to: 'runc', dashed: true },
    { id: 'runc-app', from: 'runc', to: 'app' },
    { id: 'kernel-app', from: 'kernel', to: 'app', dashed: true },
    { id: 'trivy-image', from: 'trivy', to: 'image' },
    { id: 'trivy-db', from: 'trivy', to: 'db' },
  ],
  steps: [
    {
      id: 'nonroot',
      title: 'root가 아닌 사용자로',
      detail: [
        'USER를 정하지 않은 이미지는 root(UID 0)로 돈다. 사용자 namespace를 따로 쓰지 않으므로 컨테이너 안의 UID 0은 VM에서도 UID 0이다.',
        'Dockerfile에서 사용자를 만들고 USER로 바꾸면 그 뒤 명령과 컨테이너 실행이 그 사용자로 된다. 이미지를 고칠 수 없으면 docker run --user로 덮어쓴다.',
        'root가 아니면 /etc 같은 시스템 경로를 고칠 수 없다. 1024 아래 포트를 열려면 따로 capability가 필요하므로 앱은 8080 같은 포트를 쓴다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE }],
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/15-security && cd ~/docker-lab/15-security', note: '이 장의 폴더를 만들고 위 Dockerfile을 저장한다' },
          { cmd: 'docker run --rm alpine:3.25 id', note: '기본 사용자를 본다', output: 'uid=0(root) gid=0(root) groups=0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)' },
          { cmd: 'docker build -t nonroot:1 .\ndocker run --rm nonroot:1', note: 'USER app으로 바꾼 이미지를 실행한다', output: 'uid=10001(app) gid=101(app) groups=101(app)' },
          { cmd: 'docker run --rm --user 1000:1000 alpine:3.25 touch /etc/x', note: '실행할 때 사용자를 바꾸면 시스템 경로에 쓸 수 없다', output: 'touch: /etc/x: Permission denied' },
        ],
        check: 'nonroot:1이 uid=10001(app)을 출력하고 /etc에 쓰기가 거절되면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'image', to: 'runc', kind: 'data', label: 'USER app', description: '이미지 설정의 USER가 실행 사용자를 정한다', apply: { nodes: { image: { items: [{ id: 'u', label: 'USER app (10001)', tone: 'new' }] } } } },
        { id: 'e2', time: '0.1s', from: 'runc', to: 'app', kind: 'command', label: 'setuid 10001', description: 'runc가 프로세스를 UID 10001로 시작한다', apply: { nodes: { app: { status: 'running', items: [{ id: 'u', label: 'uid 10001' }] } } } },
        { id: 'e3', time: '0.2s', from: 'app', to: 'kernel', kind: 'error', label: 'touch /etc', description: '파일 권한 검사에서 거절된다', apply: { nodes: { kernel: { status: 'active', items: [{ id: 'd', label: 'Permission denied' }] } } } },
        { id: 'e4', time: '0.3s', from: 'kernel', to: 'app', kind: 'response', label: 'EACCES', description: '공격자도 시스템 파일을 바꿀 수 없다', apply: { nodes: { kernel: { status: 'idle' } } } },
      ],
    },
    {
      id: 'readonly',
      title: '읽기 전용 파일 시스템',
      detail: [
        '--read-only는 컨테이너의 루트 파일 시스템을 읽기 전용으로 마운트한다. 공격자가 실행 파일을 바꾸거나 도구를 내려받아 둘 곳이 없어진다.',
        '앱이 임시 파일을 써야 하면 --tmpfs로 그 경로에만 메모리 기반 쓰기 공간을 준다. 데이터는 볼륨에 둔다. 나머지는 모두 읽기 전용으로 남는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run --rm --read-only alpine:3.25 touch /tmp/x', note: '루트 전체가 읽기 전용이라 /tmp에도 못 쓴다', output: 'touch: /tmp/x: Read-only file system' },
          {
            cmd: "docker run --rm --read-only --tmpfs /tmp alpine:3.25 sh -c 'touch /tmp/x && echo tmp-ok; touch /etc/x'",
            note: '/tmp만 쓰기를 허용한다',
            output: 'tmp-ok\ntouch: /etc/x: Read-only file system',
          },
        ],
        check: '/tmp는 tmp-ok, /etc는 Read-only file system이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'runc', kind: 'command', label: '--read-only', description: '루트 파일 시스템을 읽기 전용으로 마운트하게 한다', apply: { nodes: { runc: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'runc', to: 'app', kind: 'command', label: 'tmpfs /tmp', description: '/tmp에만 메모리 기반 쓰기 공간을 붙인다', apply: { nodes: { runc: { status: 'idle' }, app: { items: [{ id: 'u', label: 'uid 10001' }, { id: 'ro', label: 'rootfs 읽기 전용', tone: 'new' }, { id: 'tmp', label: '/tmp tmpfs' }] } } } },
        { id: 'e3', time: '0.2s', from: 'app', to: 'kernel', kind: 'error', label: 'touch /etc', description: '읽기 전용 마운트라 EROFS로 거절된다', apply: { nodes: { kernel: { items: [{ id: 'd', label: 'Read-only file system' }] } } } },
      ],
    },
    {
      id: 'caps',
      title: 'capability 줄이기',
      detail: [
        '리눅스는 root의 힘을 CHOWN, NET_BIND_SERVICE, NET_RAW 같은 capability 수십 개로 쪼갠다. Docker는 기본으로 그중 14개만 준다. CapEff의 a80425fb가 그 집합이다.',
        '--cap-drop ALL로 모두 빼면 root라도 chown 같은 특권 작업을 못 한다. 꼭 필요한 것만 --cap-add로 더한다. 80 포트를 열 웹 서버라면 NET_BIND_SERVICE(비트 10, 0x400) 하나면 된다.',
        '--security-opt no-new-privileges는 setuid 프로그램으로 권한을 올리는 길을 막는다. 프로세스의 NoNewPrivs가 1이 된다. Docker는 기본 seccomp 프로필로 위험한 시스템 콜도 막고 있다.',
      ],
      lab: {
        commands: [
          { cmd: "docker run --rm alpine:3.25 grep CapEff /proc/self/status", note: '기본으로 받는 capability 비트다', output: 'CapEff:\t00000000a80425fb' },
          { cmd: 'docker run --rm --cap-drop ALL alpine:3.25 chown 1:1 /tmp', note: 'root여도 CHOWN이 없으면 실패한다', output: 'chown: /tmp: Operation not permitted' },
          { cmd: "docker run --rm --cap-drop ALL --cap-add NET_BIND_SERVICE alpine:3.25 grep CapEff /proc/self/status", note: '하나만 더한 결과다', output: 'CapEff:\t0000000000000400' },
          { cmd: 'docker run --rm --security-opt no-new-privileges alpine:3.25 grep NoNewPrivs /proc/self/status', note: '권한 상승 차단이 켜졌는지 본다', output: 'NoNewPrivs:\t1' },
        ],
        check: 'chown이 거절되고 CapEff가 0000000000000400, NoNewPrivs가 1이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'runc', kind: 'command', label: '--cap-drop ALL', description: 'capability 집합을 비우고 NET_BIND_SERVICE만 남기게 한다', apply: { nodes: { runc: { status: 'active' } } } },
        {
          id: 'e2',
          time: '0.1s',
          from: 'runc',
          to: 'kernel',
          kind: 'control',
          label: 'CapEff 0x400',
          description: '커널에 프로세스의 capability와 NoNewPrivs를 설정한다',
          apply: { nodes: { runc: { status: 'idle' }, kernel: { items: [{ id: 'c', label: 'CapEff 0x400', tone: 'new' }, { id: 'n', label: 'NoNewPrivs 1' }] } } },
        },
        { id: 'e3', time: '0.2s', from: 'app', to: 'kernel', kind: 'error', label: 'chown', description: 'CHOWN capability가 없어 EPERM으로 거절된다', apply: { nodes: { app: { items: [{ id: 'u', label: 'uid 10001' }, { id: 'ro', label: 'rootfs 읽기 전용' }, { id: 'cap', label: 'cap NET_BIND만' }] } } } },
      ],
    },
    {
      id: 'scan',
      title: 'Trivy로 이미지 스캔',
      detail: [
        'Trivy는 이미지의 OS 패키지와 언어 패키지 목록을 뽑아 취약점 DB와 맞춰 본다. 처음 실행하면 DB(약 150MB)를 받는다. 볼륨 trivy-cache에 두면 다음부터는 바로 스캔한다.',
        'docker.sock을 마운트하면 Trivy가 로컬 이미지를 직접 읽는다. --severity로 HIGH와 CRITICAL만 본다. Status가 fixed인 항목은 Fixed Version으로 올리면 고쳐진다는 뜻이다.',
        'Docker Desktop에는 docker scout quickview라는 내장 스캐너도 있다. Docker 계정으로 로그인해야 쓸 수 있다.',
      ],
      note: '스캔 결과는 DB가 갱신될 때마다 달라진다. 같은 이미지도 다음 주에는 새 CVE가 나올 수 있으니 CI에서 주기적으로 돌린다.',
      lab: {
        commands: [
          {
            cmd: `${TRIVY} image --severity HIGH,CRITICAL --scanners vuln nginx:1.30-alpine`,
            note: 'nginx 알파인 이미지를 스캔한다. 숫자와 CVE는 스캔하는 날의 DB에 따라 다르다',
            output:
              'Report Summary\n\n┌───────────────────────────────────┬────────┬─────────────────┐\n│              Target               │  Type  │ Vulnerabilities │\n├───────────────────────────────────┼────────┼─────────────────┤\n│ nginx:1.30-alpine (alpine 3.24.4) │ alpine │        9        │\n└───────────────────────────────────┴────────┴─────────────────┘\n\nnginx:1.30-alpine (alpine 3.24.4)\n=================================\nTotal: 9 (HIGH: 9, CRITICAL: 0)\n\n┌───────────────┬─────────────────┬──────────┬────────┬───────────────────┬───────────────┐\n│    Library    │  Vulnerability  │ Severity │ Status │ Installed Version │ Fixed Version │\n├───────────────┼─────────────────┼──────────┼────────┼───────────────────┼───────────────┤\n│ busybox       │ CVE-2026-124747 │ HIGH     │ fixed  │ 1.37.0-r31        │ 1.37.0-r35    │',
          },
        ],
        check: 'Report Summary와 Total: 줄이 나오면 스캔이 끝난 것이다. 실제 출력에는 요약 뒤 Legend 세 줄과 상세 표의 Title 열이 더 있다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'trivy', to: 'db', kind: 'request', label: 'DB 받기', description: '처음 실행이면 취약점 DB를 받아 캐시 볼륨에 둔다', apply: { nodes: { trivy: { status: 'active' } } } },
        { id: 'e2', time: '20s', from: 'trivy', to: 'image', kind: 'request', label: '패키지 목록', description: 'docker.sock으로 이미지를 읽어 apk 패키지 71개를 뽑는다', apply: { nodes: { image: { sublabel: 'nginx:1.30-alpine', items: [{ id: 'p', label: 'apk 패키지 71개' }] } } } },
        {
          id: 'e3',
          time: '21s',
          from: 'db',
          to: 'trivy',
          kind: 'data',
          label: 'HIGH 9',
          description: 'DB와 맞춰 HIGH 9건을 찾는다. 모두 고친 버전이 있다',
          apply: { nodes: { trivy: { status: 'idle' }, image: { items: [{ id: 'p', label: 'apk 패키지 71개' }, { id: 'v', label: 'HIGH 9 · CRITICAL 0', tone: 'warn' }] } } },
        },
      ],
    },
    {
      id: 'distroless',
      title: 'distroless로 공격 면 줄이기',
      detail: [
        'gcr.io/distroless/static-debian13:nonroot는 셸도 패키지 관리자도 없이 CA 인증서, 시간대 데이터, nonroot 사용자 정도만 담은 6.65MB 이미지다. 정적으로 빌드한 Go 바이너리를 올리기 좋다.',
        '들어 있는 것이 적으니 스캔할 패키지도 적고, 공격자가 컨테이너에 들어와도 쓸 셸이 없다. CI/CD 실습의 hello-api가 이 이미지를 쓴다.',
        '지금까지의 옵션을 합치면 다음과 같다. non-root 이미지, --read-only, --cap-drop ALL, no-new-privileges. 각 옵션이 막는 길이 다르므로 함께 쓴다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${TRIVY} image --quiet --severity HIGH,CRITICAL --scanners vuln gcr.io/distroless/static-debian13:nonroot`,
            note: '같은 기준으로 distroless를 스캔한다',
            output:
              'Report Summary\n\n┌─────────────────────────────────────────────────────────┬────────┬─────────────────┐\n│                         Target                          │  Type  │ Vulnerabilities │\n├─────────────────────────────────────────────────────────┼────────┼─────────────────┤\n│ gcr.io/distroless/static-debian13:nonroot (debian 13.8) │ debian │        0        │\n└─────────────────────────────────────────────────────────┴────────┴─────────────────┘',
          },
          { cmd: "docker images gcr.io/distroless/static-debian13 --format '{{.Tag}} {{.Size}}'", note: '이미지 크기를 본다', output: 'nonroot 6.65MB' },
          {
            cmd: 'docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges nonroot:1',
            note: '앞에서 만든 non-root 이미지에 옵션을 모두 걸어 실행한다',
            output: 'uid=10001(app) gid=101(app) groups=101(app)',
          },
        ],
        check: 'distroless의 Vulnerabilities가 0이고 마지막 명령이 uid=10001을 출력하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'trivy', to: 'image', kind: 'request', label: 'distroless', description: '같은 기준으로 distroless 이미지를 스캔한다', apply: { nodes: { trivy: { status: 'active' }, image: { sublabel: 'distroless nonroot', items: [{ id: 'p', label: '셸 없음 · 6.65MB' }] } } } },
        { id: 'e2', time: '1s', from: 'db', to: 'trivy', kind: 'data', label: '0건', description: '담긴 것이 적어 찾은 취약점도 없다', apply: { nodes: { trivy: { status: 'idle' }, image: { items: [{ id: 'p', label: '셸 없음 · 6.65MB' }, { id: 'v', label: 'HIGH 0 · CRITICAL 0', tone: 'new' }] } } } },
        { id: 'e3', time: '2s', from: 'cli', to: 'runc', kind: 'command', label: '옵션 모두', description: 'non-root, 읽기 전용, capability 비움, 권한 상승 차단을 함께 건다', apply: { nodes: { app: { status: 'running', items: [{ id: 'u', label: 'uid 10001' }, { id: 'ro', label: 'rootfs 읽기 전용' }, { id: 'cap', label: 'cap 없음' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'USER가 없는 이미지는 root로 돈다. Dockerfile의 USER나 docker run --user로 바꾼다.',
      '--read-only로 루트 파일 시스템을 막고, 쓸 곳은 --tmpfs나 볼륨으로만 연다.',
      'Docker는 capability 14개를 기본으로 준다. --cap-drop ALL 뒤 필요한 것만 --cap-add 한다.',
      '--security-opt no-new-privileges는 setuid로 권한을 올리는 길을 막는다.',
      'Trivy로 이미지의 알려진 취약점을 찾고, distroless 같은 작은 이미지로 공격 면을 줄인다.',
    ],
    commands: [
      'docker run --user 1000:1000 IMAGE',
      'docker run --read-only --tmpfs /tmp IMAGE',
      'docker run --cap-drop ALL --cap-add NET_BIND_SERVICE IMAGE',
      'docker run --security-opt no-new-privileges IMAGE',
      `${TRIVY} image --severity HIGH,CRITICAL IMAGE`,
    ],
  },
}

export default lesson
