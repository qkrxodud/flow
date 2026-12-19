import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-12-resource-limits',
  category: 'docker-lab',
  order: 12,
  section: 'Part4. 운영',
  title: '리소스 제한과 docker stats',
  subtitle: '--memory, --cpus, --pids-limit로 컨테이너에 cgroup 한도를 걸고, 메모리를 넘긴 프로세스가 OOM으로 죽는 것을 보는 실습',
  related: ['docker-resource-limits', 'docker-isolation', 'docker-image-container'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중 (01장)', 'Settings > Resources에서 Docker에 준 메모리를 알고 있기'],
    cleanup: ['docker rm -f limited burn oom'],
  },
  intro: {
    problem: '한도가 없는 컨테이너 하나가 메모리 누수로 부풀면 같은 호스트의 다른 컨테이너까지 함께 느려지거나 죽는다. 무한 루프 하나가 CPU를 모두 차지하기도 한다.',
    why: [
      'docker run의 --memory, --cpus, --pids-limit는 리눅스 cgroup v2의 memory.max, cpu.max, pids.max 파일에 한도를 적는다. 커널이 이 한도를 지키게 한다.',
      '메모리 한도를 넘긴 프로세스는 커널의 OOM killer가 죽인다. CPU 한도를 넘기려는 프로세스는 죽지 않고 대기(throttle)한다. 둘의 반응이 다르다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2)과 nginx:1.30-alpine, busybox:1.38, python:3.14-alpine으로 실습한다.',
    ],
    goals: [
      '한도를 건 컨테이너를 docker stats로 지켜본다',
      '컨테이너 안에서 cgroup 파일로 한도를 직접 읽는다',
      'CPU 한도가 0.5코어에서 사용률을 묶는 것을 본다',
      '메모리를 넘긴 프로세스가 137로 죽고 OOMKilled가 true가 된다',
      'pids 한도가 fork 폭탄을 막는 것을 본다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 110, w: 180, sublabel: '--memory --cpus' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 400, y: 110, w: 220, sublabel: '한도를 runc에 전달' },
    { id: 'runc', label: 'runc', kind: 'daemon', x: 400, y: 300, w: 220, sublabel: 'cgroup 만들기' },
    { id: 'cgroup', label: 'cgroup v2', kind: 'host', x: 400, y: 500, w: 260, h: 120, sublabel: '/sys/fs/cgroup', items: [] },
    { id: 'app', label: '컨테이너', kind: 'container', x: 770, y: 200, w: 260, h: 120, sublabel: '제한된 프로세스', items: [] },
    { id: 'oom', label: 'OOM killer', kind: 'host', x: 770, y: 450, w: 220, sublabel: '커널' },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd' },
    { id: 'dockerd-runc', from: 'dockerd', to: 'runc' },
    { id: 'runc-cgroup', from: 'runc', to: 'cgroup' },
    { id: 'runc-app', from: 'runc', to: 'app' },
    { id: 'cgroup-app', from: 'cgroup', to: 'app', dashed: true },
    { id: 'oom-app', from: 'oom', to: 'app', dashed: true },
  ],
  steps: [
    {
      id: 'limits',
      title: '한도를 걸고 docker stats로 보기',
      detail: [
        '--memory 128m은 메모리 128MiB, --cpus 0.5는 CPU 반 코어, --pids-limit 50은 프로세스와 스레드 50개까지다.',
        'docker stats는 컨테이너마다 CPU, 메모리, 네트워크, 디스크 I/O, PID 수를 실시간으로 보여 준다. --no-stream은 한 번만 찍고 끝난다. LIMIT 열에 한도가 보인다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/12-resource-limits && cd ~/docker-lab/12-resource-limits', note: '이 장의 실습 폴더를 만든다' },
          { cmd: 'docker run -d --name limited --memory 128m --cpus 0.5 --pids-limit 50 nginx:1.30-alpine', note: '세 가지 한도를 건 nginx를 띄운다' },
          {
            cmd: 'docker stats --no-stream limited',
            note: '사용량과 한도를 본다. 숫자는 매번 조금씩 다르다',
            output:
              'CONTAINER ID   NAME      CPU %     MEM USAGE / LIMIT   MEM %     NET I/O       BLOCK I/O     PIDS\n3a9c2e248b61   limited   0.00%     8.727MiB / 128MiB   6.82%     956B / 126B   0B / 12.3kB   11',
          },
          {
            cmd: "docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}} {{.HostConfig.MemorySwap}}' limited",
            note: 'dockerd에 저장된 한도를 바이트와 나노코어 단위로 본다',
            output: '134217728 500000000 50 268435456',
          },
        ],
        check: 'MEM USAGE / LIMIT의 오른쪽이 128MiB이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'run --memory', description: '한도를 담아 컨테이너 생성을 요청한다', apply: { nodes: { dockerd: { status: 'active' } } } },
        {
          id: 'e2',
          time: '0.1s',
          from: 'runc',
          to: 'cgroup',
          kind: 'data',
          label: '한도 기록',
          description: 'runc가 컨테이너용 cgroup을 만들고 한도를 파일에 적는다',
          apply: { nodes: { runc: { status: 'active' }, cgroup: { items: [{ id: 'm', label: 'memory.max 128MiB', tone: 'new' }, { id: 'c', label: 'cpu.max 0.5', tone: 'new' }, { id: 'p', label: 'pids.max 50', tone: 'new' }] } } },
        },
        {
          id: 'e3',
          time: '0.2s',
          from: 'runc',
          to: 'app',
          kind: 'command',
          label: 'nginx 시작',
          description: '프로세스를 그 cgroup 안에서 시작한다',
          apply: { nodes: { dockerd: { status: 'idle' }, runc: { status: 'idle' }, app: { status: 'running', sublabel: 'limited', items: [{ id: 'u', label: '8.7MiB / 128MiB' }] } } },
        },
      ],
    },
    {
      id: 'cgroup-files',
      title: '컨테이너 안에서 cgroup 파일 읽기',
      detail: [
        '컨테이너 안의 /sys/fs/cgroup은 자기 cgroup을 가리킨다. memory.max에는 바이트 수, cpu.max에는 주기(100000µs)마다 쓸 수 있는 시간이, pids.max에는 개수가 적혀 있다.',
        'cpu.max의 50000 100000은 100ms마다 50ms만 쓴다는 뜻이다. 이것이 0.5코어다.',
        '--memory-swap을 주지 않으면 메모리와 스왑을 합친 한도가 메모리의 두 배가 된다. 그래서 memory.swap.max에 128MiB가 따로 잡힌다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker exec limited cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpu.max /sys/fs/cgroup/pids.max',
            note: '세 한도 파일을 차례로 읽는다',
            output: '134217728\n50000 100000\n50',
          },
          { cmd: 'docker exec limited cat /sys/fs/cgroup/memory.swap.max', note: '스왑 한도를 본다', output: '134217728' },
        ],
        check: '134217728, 50000 100000, 50이 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'app', kind: 'command', label: 'cat memory.max', description: '컨테이너 안에서 자기 cgroup 파일을 읽는다' },
        { id: 'e2', time: '0s', from: 'cgroup', to: 'app', kind: 'data', label: '한도 값', description: '커널이 적용 중인 한도가 그대로 보인다', apply: { nodes: { cgroup: { status: 'active' } } } },
        { id: 'e3', time: '0.1s', from: 'cgroup', to: 'cgroup', kind: 'control', label: 'swap 128MiB', description: '스왑 한도는 기본으로 메모리 한도만큼 더 잡힌다', apply: { nodes: { cgroup: { status: 'idle' } } } },
      ],
    },
    {
      id: 'cpu',
      title: 'CPU 한도는 죽이지 않고 늦춘다',
      detail: [
        '무한 루프를 0.5코어 한도로 돌리면 사용률이 50% 언저리에 묶인다. docker stats의 CPU %는 코어 하나를 100%로 본다.',
        'cpu.stat의 nr_throttled는 주기 중 한도에 걸려 기다린 횟수다. 거의 모든 주기에서 기다렸다는 것을 볼 수 있다. CPU가 모자란 앱은 죽지 않고 느려진다.',
      ],
      lab: {
        commands: [
          { cmd: "docker run -d --name burn --cpus 0.5 busybox:1.38 sh -c 'while :; do :; done'", note: 'CPU를 끝없이 쓰는 컨테이너를 반 코어로 묶는다' },
          {
            cmd: "sleep 4; docker stats --no-stream --format 'table {{.Name}}\\t{{.CPUPerc}}\\t{{.MemUsage}}' burn",
            note: 'CPU 사용률을 본다. 메모리 한도가 없으면 LIMIT은 Docker VM 전체 메모리다',
            output: 'NAME   CPU %     MEM USAGE / LIMIT\nburn   50.48%    632KiB / 15.6GiB',
          },
          {
            cmd: 'docker exec burn cat /sys/fs/cgroup/cpu.stat | head -6',
            note: '한도에 걸린 횟수와 시간을 본다',
            output: 'usage_usec 2917832\nuser_usec 2830357\nsystem_usec 87474\nnr_periods 58\nnr_throttled 57\nthrottled_usec 2788809',
          },
          { cmd: 'docker rm -f burn', note: '다 봤으면 지운다', output: 'burn' },
        ],
        check: 'CPU %가 50% 근처이고 nr_throttled가 nr_periods에 가까우면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'app', kind: 'command', label: 'while :', description: 'CPU를 쉬지 않고 쓰는 루프를 시작한다', apply: { nodes: { app: { status: 'active', sublabel: 'burn', items: [{ id: 'u', label: 'CPU 50.48%' }] } } } },
        { id: 'e2', time: '50ms', from: 'cgroup', to: 'app', kind: 'control', label: 'throttle', description: '100ms 주기에서 50ms를 다 쓰면 나머지 50ms는 기다린다', apply: { nodes: { cgroup: { status: 'active' } } } },
        { id: 'e3', time: '4s', from: 'cgroup', to: 'cgroup', kind: 'data', label: 'nr_throttled', description: '58번 주기 중 57번 한도에 걸렸다', apply: { nodes: { cgroup: { status: 'idle', items: [{ id: 't', label: 'nr_throttled 57' }] } } } },
      ],
    },
    {
      id: 'oom',
      title: '메모리를 넘기면 OOM으로 죽는다',
      detail: [
        '100MiB 한도인 컨테이너에서 300MiB를 잡으려 하면, 커널의 OOM killer가 그 cgroup 안의 프로세스를 SIGKILL로 죽인다. 종료 코드는 128+9인 137이다.',
        '--memory-swap을 --memory와 같게 주면 스왑을 쓰지 않는다. 그래서 한도에 닿는 즉시 죽는다.',
        'docker inspect의 .State.OOMKilled가 true면 메모리 때문에 죽은 것이다. 137만으로는 docker kill과 구별되지 않으니 이 값을 꼭 본다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker run --name oom --memory 100m --memory-swap 100m python:3.14-alpine python -c 'b = bytearray(300 * 1024 * 1024); print(\"allocated\")'\necho \"exit=$?\"",
            note: '한도의 세 배를 잡으려 한다. allocated는 찍히지 않는다',
            output: 'exit=137',
          },
          {
            cmd: "docker inspect --format '{{.State.OOMKilled}} {{.State.ExitCode}} {{.State.Status}}' oom",
            note: 'OOM으로 죽었는지 본다',
            output: 'true 137 exited',
          },
          {
            cmd: "docker ps -a --filter name=oom --format 'table {{.Names}}\\t{{.Status}}'",
            note: '목록에서도 137로 보인다',
            output: 'NAMES   STATUS\noom     Exited (137) Less than a second ago',
          },
        ],
        check: 'exit=137이고 OOMKilled가 true면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'app', kind: 'command', label: 'bytearray 300M', description: '파이썬이 300MiB를 한 번에 잡으려 한다', apply: { nodes: { app: { status: 'active', sublabel: 'oom', items: [{ id: 'u', label: '100MiB / 100MiB', tone: 'warn' }] } } } },
        { id: 'e2', time: '0.3s', from: 'cgroup', to: 'oom', kind: 'control', label: 'memory.max', description: 'cgroup 한도에 닿아 커널이 OOM killer를 부른다', apply: { nodes: { oom: { status: 'active' } } } },
        { id: 'e3', time: '0.3s', from: 'oom', to: 'app', kind: 'error', label: 'SIGKILL', description: 'OOM killer가 파이썬 프로세스를 죽인다', apply: { nodes: { oom: { status: 'idle' }, app: { status: 'error', items: [{ id: 'u', label: 'exit 137 · OOMKilled', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'pids',
      title: 'pids 한도로 fork 폭탄 막기',
      detail: [
        '--pids-limit은 컨테이너 안에서 만들 수 있는 프로세스와 스레드 수를 묶는다. 한도에 닿으면 새 fork가 실패할 뿐 이미 있는 프로세스는 계속 돈다.',
        '실수나 공격으로 프로세스가 끝없이 불어나도 호스트의 PID를 다 써 버리지 못한다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker run --rm --pids-limit 20 busybox:1.38 sh -c 'for i in $(seq 1 30); do sleep 30 & done; wait' 2>&1 | head -3",
            note: '20개 한도에서 sleep 30개를 띄우려 한다',
            output: "sh: line 0: can't fork: Resource temporarily unavailable",
          },
        ],
        check: "can't fork 메시지가 보이면 한도가 동작한 것이다",
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'app', kind: 'command', label: 'sleep ×30', description: '셸이 프로세스를 계속 만든다', apply: { nodes: { app: { status: 'active', sublabel: 'pids 20', items: [{ id: 'u', label: 'pids 20 / 20', tone: 'warn' }] } } } },
        { id: 'e2', time: '0.1s', from: 'cgroup', to: 'app', kind: 'error', label: 'EAGAIN', description: 'pids.max에 닿아 fork가 실패한다', apply: { nodes: { app: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '--memory, --cpus, --pids-limit는 cgroup v2의 memory.max, cpu.max, pids.max에 적힌다.',
      'docker stats --no-stream으로 사용량과 한도를 한 번에 본다.',
      'CPU 한도를 넘기면 대기(throttle)하고, 메모리 한도를 넘기면 OOM killer가 죽인다.',
      'OOM으로 죽으면 종료 코드 137과 .State.OOMKilled true가 남는다.',
      '--memory-swap을 주지 않으면 스왑까지 합친 한도가 메모리의 두 배다.',
    ],
    commands: [
      'docker run -d --memory 256m --cpus 1 --pids-limit 100 IMAGE',
      'docker stats --no-stream',
      "docker inspect --format '{{.State.OOMKilled}}' NAME",
      'docker update --memory 512m --memory-swap 512m NAME',
    ],
  },
}

export default lesson
