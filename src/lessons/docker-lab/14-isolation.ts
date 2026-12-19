import type { Lesson } from '../types'

const VM = 'docker run --rm --privileged --pid=host alpine:3.25 nsenter -t 1 -m -u -n -i sh -c'

const lesson: Lesson = {
  id: 'docker-lab-14-isolation',
  category: 'docker-lab',
  order: 14,
  section: 'Part4. 운영',
  title: '격리 원리 들여다보기',
  subtitle: '컨테이너가 가상 머신이 아니라 namespace와 cgroup으로 가려 둔 보통의 리눅스 프로세스라는 것을 Docker Desktop VM 안에서 직접 확인하는 실습',
  related: ['docker-isolation', 'docker-resource-limits', 'docker-why'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중 (01장)', '12장에서 본 cgroup 한도 개념'],
    cleanup: ['docker rm -f iso'],
  },
  intro: {
    problem: '컨테이너 안에서 ps를 치면 프로세스가 몇 개뿐이고 호스트 이름도 다르다. 그래서 컨테이너를 작은 가상 머신으로 오해하기 쉽다. 그러면 성능, 보안, 장애를 엉뚱하게 해석한다.',
    why: [
      '컨테이너는 커널을 나눠 쓰는 보통의 프로세스다. 리눅스 커널의 namespace가 보이는 것(PID, 네트워크, 호스트 이름, 마운트)을 가리고, cgroup이 쓸 수 있는 양을 묶는다.',
      '맥에는 리눅스 커널이 없다. Docker Desktop은 작은 리눅스 VM을 띄우고 그 안에서 dockerd, containerd, 컨테이너를 돌린다. 그래서 VM 안으로 들어가야 컨테이너 프로세스의 실체가 보인다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2, containerd v2.4.3, runc 1.5.3)과 nginx:1.30-alpine, alpine:3.25, busybox:1.38로 실습한다.',
    ],
    goals: [
      '컨테이너 안과 밖의 호스트 이름, PID 1, 네트워크를 비교한다',
      'docker top과 .State.Pid로 VM에서의 실제 PID를 찾는다',
      'nsenter로 Docker Desktop VM에 들어가 namespace 번호를 비교한다',
      '컨테이너의 부모가 containerd-shim이라는 것을 본다',
      'VM 안의 cgroup 디렉터리에서 메모리 한도를 찾는다',
    ],
  },
  nodes: [
    { id: 'mac', label: '맥 (macOS)', kind: 'host', x: 120, y: 100, w: 200, sublabel: '리눅스 커널 없음' },
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 300, w: 200, sublabel: 'docker.sock' },
    { id: 'vm', label: 'Docker VM', kind: 'host', x: 420, y: 100, w: 240, sublabel: '6.10.14-linuxkit' },
    { id: 'shim', label: 'shim', kind: 'daemon', x: 420, y: 300, w: 240, sublabel: 'containerd-shim' },
    { id: 'ns', label: 'namespace', kind: 'network', x: 420, y: 500, w: 240, h: 110, sublabel: '보이는 것을 가림', items: [] },
    { id: 'proc', label: 'nginx 프로세스', kind: 'container', x: 790, y: 200, w: 260, h: 130, sublabel: 'VM PID 79073', items: [] },
    { id: 'cgroup', label: 'cgroup', kind: 'file', x: 790, y: 470, w: 260, h: 110, sublabel: 'docker/<컨테이너 ID>', items: [] },
  ],
  edges: [
    { id: 'mac-vm', from: 'mac', to: 'vm' },
    { id: 'cli-vm', from: 'cli', to: 'vm', dashed: true },
    { id: 'vm-shim', from: 'vm', to: 'shim' },
    { id: 'shim-proc', from: 'shim', to: 'proc' },
    { id: 'ns-proc', from: 'ns', to: 'proc', dashed: true },
    { id: 'cgroup-proc', from: 'cgroup', to: 'proc', dashed: true },
  ],
  steps: [
    {
      id: 'inside',
      title: '안에서 본 컨테이너',
      detail: [
        '컨테이너 안에서는 호스트 이름이 컨테이너 ID 앞 12자리이고, nginx master가 PID 1이다. 다른 프로세스는 보이지 않는다. 네트워크도 자기 eth0(172.17.0.x)과 lo뿐이다.',
        'UTS namespace가 호스트 이름을, PID namespace가 프로세스 번호를, network namespace가 인터페이스와 라우팅 표를 따로 준다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/14-isolation && cd ~/docker-lab/14-isolation', note: '이 장의 실습 폴더를 만든다' },
          { cmd: 'docker run -d --name iso --memory 64m nginx:1.30-alpine', note: '메모리 한도를 건 nginx를 띄운다' },
          { cmd: 'hostname\ndocker exec iso hostname', note: '맥과 컨테이너의 호스트 이름을 비교한다. 첫 줄은 맥 이름이다', output: 'my-MacBook-Pro.local\n84029b64e3d9' },
          {
            cmd: 'docker exec iso ps',
            note: '컨테이너 안의 프로세스 목록이다. 워커 수는 VM의 CPU 수만큼이다',
            output: 'PID   USER     TIME  COMMAND\n    1 root      0:00 nginx: master process nginx -g daemon off;\n   30 nginx     0:00 nginx: worker process\n   31 nginx     0:00 nginx: worker process\n  ...\n   46 root      0:00 ps',
          },
          { cmd: "docker exec iso ip addr show eth0 | grep 'inet '", note: '컨테이너만의 IP를 본다', output: '    inet 172.17.0.5/16 brd 172.17.255.255 scope global eth0' },
        ],
        check: '컨테이너 안에서 nginx master가 PID 1이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'vm', kind: 'command', label: 'run iso', description: 'docker CLI가 VM 안의 dockerd에 요청을 보낸다', apply: { nodes: { vm: { status: 'active' } } } },
        { id: 'e2', time: '0.2s', from: 'shim', to: 'proc', kind: 'command', label: 'nginx 시작', description: 'runc가 새 namespace를 만들고 그 안에서 nginx를 띄운다', apply: { nodes: { vm: { status: 'idle' }, proc: { status: 'running', items: [{ id: 'p', label: '안에서는 PID 1' }, { id: 'h', label: 'hostname 84029b64e3d9' }] } } } },
        { id: 'e3', time: '1s', from: 'ns', to: 'proc', kind: 'control', label: 'pid·uts·net', description: '프로세스가 볼 수 있는 번호, 이름, 네트워크를 가린다', apply: { nodes: { ns: { status: 'active', items: [{ id: 'pid', label: 'pid' }, { id: 'uts', label: 'uts' }, { id: 'net', label: 'net' }] } } } },
      ],
    },
    {
      id: 'real-pid',
      title: '밖에서 본 실제 PID',
      detail: [
        'docker top은 VM 쪽 PID로 프로세스를 보여 준다. 컨테이너 안의 PID 1이 VM에서는 79073 같은 보통 번호다. .State.Pid도 같은 값이다.',
        'USER 열이 statd로 보이는 것은 nginx 워커의 UID 101이 VM의 /etc/passwd에서 statd라는 이름이기 때문이다. UID 숫자는 같고 이름표만 다르다. 사용자 namespace를 따로 쓰지 않기 때문이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker top iso | head -3',
            note: 'VM 기준 PID와 부모 PID를 본다. 번호는 매번 다르다',
            output:
              'UID                 PID                 PPID                C                   STIME               TTY                 TIME                CMD\nroot                79073               79050               0                   10:46               ?                   00:00:00            nginx: master process nginx -g daemon off;\nstatd               79152               79073               0                   10:46               ?                   00:00:00            nginx: worker process',
          },
          { cmd: "docker inspect --format '{{.State.Pid}}' iso", note: 'dockerd가 기록한 주 프로세스 PID다', output: '79073' },
        ],
        check: 'docker top의 첫 PID와 .State.Pid가 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'vm', kind: 'request', label: 'docker top', description: 'VM의 PID namespace 기준으로 프로세스를 묻는다' },
        { id: 'e2', time: '0s', from: 'proc', to: 'cli', kind: 'response', label: 'PID 79073', description: '안에서 1번인 프로세스가 밖에서는 79073번이다', apply: { nodes: { proc: { items: [{ id: 'p', label: '안 1 · 밖 79073', tone: 'new' }, { id: 'h', label: 'hostname 84029b64e3d9' }] } } } },
      ],
    },
    {
      id: 'nsenter',
      title: 'VM에 들어가 namespace 비교',
      detail: [
        '--privileged --pid=host 컨테이너에서 nsenter -t 1로 VM의 PID 1(init)의 namespace에 들어가면 사실상 VM 셸이 된다. 읽기만 하고 아무것도 바꾸지 않는다.',
        '/proc/<PID>/ns의 링크 번호가 namespace의 정체다. nginx와 VM init을 비교하면 pid, net, uts, mnt, ipc, cgroup 번호는 다르고 user와 time은 같다. 컨테이너가 따로 받은 것과 함께 쓰는 것이 이렇게 갈린다.',
      ],
      note: '--privileged 컨테이너는 VM 전체를 건드릴 수 있다. 이 명령은 들여다보는 데만 쓰고 평소에는 쓰지 않는다.',
      lab: {
        commands: [
          {
            cmd: `PID=$(docker inspect --format '{{.State.Pid}}' iso)\n${VM} "uname -r; ls -l /proc/$PID/ns | awk '{print \\$9, \\$11}'"`,
            note: 'VM 안에서 nginx 프로세스의 namespace를 본다. 번호는 매번 다르다',
            output: '6.10.14-linuxkit\n\ncgroup cgroup:[4026534321]\nipc ipc:[4026534319]\nmnt mnt:[4026534317]\nnet net:[4026534322]\npid pid:[4026534320]\npid_for_children pid:[4026534320]\ntime time:[4026531834]\ntime_for_children time:[4026531834]\nuser user:[4026531837]\nuts uts:[4026534318]',
          },
          {
            cmd: `${VM} "ls -l /proc/1/ns | awk '{print \\$9, \\$11}'"`,
            note: '비교할 VM init(PID 1)의 namespace다',
            output: '\ncgroup cgroup:[4026531835]\nipc ipc:[4026531839]\nmnt mnt:[4026531841]\nnet net:[4026531840]\npid pid:[4026531836]\npid_for_children pid:[4026531836]\ntime time:[4026531834]\ntime_for_children time:[4026531834]\nuser user:[4026531837]\nuts uts:[4026531838]',
          },
        ],
        check: 'pid, net, uts 번호는 서로 다르고 user, time 번호는 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'vm', kind: 'command', label: 'nsenter -t 1', description: '특권 컨테이너로 VM init의 namespace에 들어간다', apply: { nodes: { vm: { status: 'active' } } } },
        { id: 'e2', time: '0.5s', from: 'vm', to: 'proc', kind: 'request', label: '/proc/79073/ns', description: 'nginx 프로세스가 속한 namespace 번호를 읽는다' },
        {
          id: 'e3',
          time: '0.5s',
          from: 'ns',
          to: 'vm',
          kind: 'data',
          label: '6개 다름',
          description: 'pid, net, uts, mnt, ipc, cgroup은 따로이고 user와 time은 VM과 같다',
          apply: {
            nodes: {
              vm: { status: 'idle' },
              ns: {
                status: 'idle',
                items: [
                  { id: 'pid', label: 'pid 따로' },
                  { id: 'uts', label: 'uts 따로' },
                  { id: 'net', label: 'net 따로' },
                  { id: 'user', label: 'user 공유', tone: 'warn' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'shim',
      title: '부모는 containerd-shim',
      detail: [
        '/proc/<PID>/status의 NSpid 줄에는 두 번호가 있다. 79073은 VM에서, 1은 컨테이너 안에서의 번호다. 같은 프로세스가 두 PID namespace에서 다른 번호를 갖는다.',
        '부모 프로세스는 containerd-shim-runc-v2다. runc는 컨테이너를 만든 뒤 바로 끝나고, shim이 남아 주 프로세스를 지켜보며 종료 코드를 containerd에 알린다. 그래서 dockerd나 containerd를 재시작해도 컨테이너는 살아 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: `PID=$(docker inspect --format '{{.State.Pid}}' iso)\n${VM} "grep -E '^(Name|PPid|NSpid)' /proc/$PID/status; PP=\\$(awk '/^PPid/{print \\$2}' /proc/$PID/status); tr '\\\\0' ' ' < /proc/\\$PP/cmdline; echo"`,
            note: '두 PID namespace의 번호와 부모 프로세스의 명령줄을 본다',
            output:
              'Name:\tnginx\nPPid:\t79050\nNSpid:\t79073\t1\n/usr/bin/containerd-shim-runc-v2 -namespace moby -id 84029b64e3d91de2c096eaeffa4a5fbfdcd93decc5fe4e8c0d9fe785d9d9b077 -address /run/containerd/containerd.sock',
          },
        ],
        check: 'NSpid에 두 번호가 있고 부모가 containerd-shim-runc-v2면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'vm', to: 'proc', kind: 'request', label: 'NSpid', description: '한 프로세스가 VM에서 79073, 컨테이너 안에서 1이다' },
        { id: 'e2', time: '0.1s', from: 'shim', to: 'proc', kind: 'control', label: 'PPid 79050', description: 'shim이 주 프로세스의 부모로 남아 종료를 지켜본다', apply: { nodes: { shim: { status: 'active' } } } },
        { id: 'e3', time: '0.2s', from: 'shim', to: 'vm', kind: 'data', label: '-namespace moby', description: 'Docker가 쓰는 containerd 네임스페이스 이름은 moby다', apply: { nodes: { shim: { status: 'idle' } } } },
      ],
    },
    {
      id: 'cgroup',
      title: 'VM 안의 cgroup 디렉터리',
      detail: [
        'Docker는 컨테이너마다 /sys/fs/cgroup/docker/<컨테이너 ID> 디렉터리를 만든다. 그 안의 memory.max가 --memory 64m 한도(67108864바이트)이고, cgroup.procs에 그 cgroup에 묶인 프로세스 PID가 있다.',
        '컨테이너 안에서 /sys/fs/cgroup을 보면 이 디렉터리가 루트처럼 보인다. cgroup namespace가 위쪽 경로를 가리기 때문이다. 그래서 12장에서 컨테이너 안에서 본 memory.max와 같은 파일이다.',
      ],
      lab: {
        commands: [
          {
            cmd: `CID=$(docker inspect --format '{{.Id}}' iso)\n${VM} "d=/sys/fs/cgroup/docker/$CID; echo \\$d; cat \\$d/memory.max \\$d/memory.current; head -3 \\$d/cgroup.procs"`,
            note: 'VM에서 컨테이너의 cgroup 디렉터리와 한도, 사용량, PID를 본다',
            output: '/sys/fs/cgroup/docker/84029b64e3d91de2c096eaeffa4a5fbfdcd93decc5fe4e8c0d9fe785d9d9b077\n67108864\n9240576\n79073\n79152\n79153',
          },
          { cmd: 'docker exec iso cat /proc/self/cgroup /sys/fs/cgroup/memory.max', note: '컨테이너 안에서는 경로가 / 로 보이고 한도는 같다', output: '0::/\n67108864' },
        ],
        check: 'VM 쪽과 컨테이너 쪽 memory.max가 모두 67108864면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'vm', to: 'cgroup', kind: 'request', label: 'docker/<ID>', description: '컨테이너 ID 이름의 cgroup 디렉터리를 연다', apply: { nodes: { cgroup: { status: 'active', items: [{ id: 'm', label: 'memory.max 64MiB' }, { id: 'p', label: 'procs 79073 …' }] } } } },
        { id: 'e2', time: '0.1s', from: 'cgroup', to: 'proc', kind: 'control', label: '64MiB', description: '이 디렉터리의 한도가 nginx 프로세스 전체에 걸린다' },
        { id: 'e3', time: '0.2s', from: 'ns', to: 'proc', kind: 'control', label: 'cgroup ns', description: '컨테이너 안에서는 이 경로가 / 로 보인다', apply: { nodes: { cgroup: { status: 'idle' } } } },
      ],
    },
    {
      id: 'host-pid',
      title: '--pid=host로 가림막 걷기',
      detail: [
        '새 컨테이너는 PID namespace가 따로라 자기 자신만 보인다. --pid=host를 주면 VM의 PID namespace를 함께 써서 VM의 /init과 커널 스레드까지 보인다.',
        '격리는 namespace를 따로 주느냐 함께 쓰느냐의 문제일 뿐이다. --network host, --ipc host처럼 다른 namespace도 같은 식으로 걷을 수 있다. 걷을수록 컨테이너는 호스트 프로세스에 가까워진다.',
      ],
      lab: {
        commands: [
          { cmd: "docker run --rm busybox:1.38 sh -c 'hostname; ps'", note: '보통 컨테이너는 자기만 보인다. 호스트 이름은 매번 다르다', output: '58b8d41e5955\nPID   USER     TIME  COMMAND\n    1 root      0:00 ps' },
          { cmd: "docker run --rm --pid=host busybox:1.38 sh -c 'ps | head -4'", note: 'VM의 PID namespace를 함께 쓰면 VM 프로세스가 보인다', output: 'PID   USER     TIME  COMMAND\n    1 root      5:16 /init\n    2 root      0:07 [kthreadd]\n    3 root      0:00 [pool_workqueue_]' },
        ],
        check: '--pid=host 쪽에서 PID 1이 /init이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'proc', kind: 'command', label: 'ps', description: '따로 받은 PID namespace에서는 자기 프로세스만 보인다' },
        { id: 'e2', time: '1s', from: 'cli', to: 'vm', kind: 'command', label: '--pid=host', description: 'VM의 PID namespace를 함께 쓰면 VM의 /init이 PID 1로 보인다', apply: { nodes: { vm: { status: 'active' }, ns: { items: [{ id: 'pid', label: 'pid 공유', tone: 'warn' }] } } } },
        { id: 'e3', time: '2s', from: 'vm', to: 'vm', kind: 'control', label: '격리 해제', description: 'namespace를 함께 쓸수록 호스트 프로세스와 다를 게 없어진다', apply: { nodes: { vm: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '컨테이너는 VM이 아니라 namespace로 가리고 cgroup으로 묶은 리눅스 프로세스다.',
      '맥의 Docker Desktop은 리눅스 VM 안에서 컨테이너를 돌린다. 실제 PID와 cgroup은 VM 안에 있다.',
      '같은 프로세스가 컨테이너 안에서는 PID 1, VM에서는 79073 같은 번호를 갖는다.',
      '주 프로세스의 부모는 containerd-shim-runc-v2이고, Docker의 containerd 네임스페이스는 moby다.',
      '컨테이너의 cgroup은 /sys/fs/cgroup/docker/<ID>이고 memory.max가 --memory 한도다.',
    ],
    commands: ['docker top NAME', "docker inspect --format '{{.State.Pid}}' NAME", `${VM} '...'`, 'docker run --rm --pid=host busybox:1.38 ps'],
  },
}

export default lesson
