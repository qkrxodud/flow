import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-16-resources',
  category: 'lab',
  order: 16,
  section: 'Part2. 서비스 관리 패턴',
  title: 'Resource requests·limits',
  subtitle: 'requests로 자리를 잡고 limits로 상한을 건다. 메모리를 넘으면 OOMKilled, CPU를 넘으면 스로틀링이 일어나는 것을 직접 본다',
  related: ['k8s-scheduling', 'k8s-hpa', 'docker-resource-limits', 'k8s-deployment-selfheal'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'kubectl 1.36 이상',
      '실습 폴더 ~/k8s-lab/16-resources',
    ],
    cleanup: ['kubectl delete namespace res'],
  },
  intro: {
    problem: '자원을 적지 않은 파드는 노드에 얼마가 필요한지 스케줄러가 알 수 없다. 한 파드가 메모리를 다 먹으면 같은 노드의 다른 파드까지 함께 쓰러진다.',
    why: [
      'requests는 "이만큼은 보장해 달라"는 값이다. 스케줄러는 노드의 할당 가능량에서 이미 배정된 파드들의 requests 합을 뺀 여유만 보고 파드를 놓는다. 실제 사용량은 보지 않는다.',
      'limits는 상한이다. kubelet과 컨테이너 런타임이 cgroup으로 건다. 메모리는 줄일 수 없는 자원이라 넘으면 커널이 프로세스를 죽이고(OOMKilled), CPU는 나눠 쓸 수 있는 자원이라 넘으면 죽이지 않고 늦춘다(스로틀링).',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0, cgroup v2)과 nginx:1.30-alpine, python:3.13-alpine, busybox:1.38 이미지로 실습한다. kubectl top은 19장에서 metrics-server를 설치한 뒤에 쓴다.',
    ],
    goals: [
      'requests가 노드의 할당량에 더해지는 것을 kubectl describe node로 본다',
      '어느 노드에도 들어가지 않는 requests는 Pending이 된다',
      '메모리 limit을 넘으면 OOMKilled(exit code 137)로 죽는다',
      'CPU limit을 넘으면 죽지 않고 nr_throttled가 늘어난다',
      'requests와 limits 조합으로 QoS 클래스가 정해진다',
    ],
  },
  nodes: [
    { id: 'worker', label: 'lab-worker', kind: 'node', x: 560, y: 445, w: 840, h: 270, sublabel: '할당 가능 CPU·메모리' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 360, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'scheduler', label: '스케줄러', kind: 'scheduler', x: 620, y: 90, w: 200, sublabel: 'requests 합으로 판단', items: [] },
    { id: 'big', label: '파드 big', kind: 'pod', x: 880, y: 90, w: 180, sublabel: 'cpu 100', status: 'hidden' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 290, y: 400, w: 180, sublabel: 'cgroup v2' },
    { id: 'req', label: '파드 req-demo', kind: 'pod', x: 560, y: 400, w: 200, sublabel: 'req 250m · 64Mi', status: 'hidden', items: [] },
    { id: 'mem', label: '파드 mem-demo', kind: 'pod', x: 820, y: 400, w: 180, sublabel: 'limit 100Mi', status: 'hidden', items: [] },
    { id: 'cpu', label: '파드 cpu-demo', kind: 'pod', x: 560, y: 515, w: 200, sublabel: 'limit 200m', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'sched-api', from: 'scheduler', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'kubelet-api', from: 'kubelet', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'kubelet-req', from: 'kubelet', to: 'req', dashed: true, hidden: true },
    { id: 'kubelet-mem', from: 'kubelet', to: 'mem', dashed: true, hidden: true },
    { id: 'kubelet-cpu', from: 'kubelet', to: 'cpu', dashed: true, hidden: true },
  ],
  steps: [
    {
      id: 'requests',
      title: 'requests는 스케줄링 기준이다',
      detail: [
        '먼저 워커 노드가 이미 얼마를 배정했는지 본다. kubectl describe node의 Allocated resources에는 그 노드에 놓인 파드들의 requests와 limits 합이 나온다. kind 워커에는 kindnet 같은 시스템 파드가 이미 있다. 괄호 안 퍼센트는 노드의 CPU·메모리 크기에 대한 비율이라, Docker Desktop에 배정한 CPU 수와 메모리에 따라 숫자가 다르다.',
        'req-demo는 CPU 250m(0.25코어), 메모리 64Mi를 요청한다. 스케줄러는 노드마다 "할당 가능량 − requests 합"이 이 값보다 큰지만 따진다. 파드가 실제로 CPU를 거의 쓰지 않아도 250m은 그 노드에서 예약된 것으로 친다.',
      ],
      lab: {
        files: [
          { path: 'namespace.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: res\n' },
          {
            path: 'req-demo.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  name: req-demo\n  namespace: res\nspec:\n  containers:\n  - name: web\n    image: nginx:1.30-alpine\n    resources:\n      requests:\n        cpu: 250m\n        memory: 64Mi\n      limits:\n        cpu: 500m\n        memory: 128Mi\n',
          },
        ],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/16-resources && cd ~/k8s-lab/16-resources', note: '실습 폴더로 이동한다. 위 파일을 이 폴더에 만든다' },
          { cmd: 'kubectl apply -f namespace.yaml -f req-demo.yaml', output: 'namespace/res created\npod/req-demo created' },
          { cmd: 'kubectl get pod req-demo -n res -o wide', note: 'NODE 열에서 어느 워커에 놓였는지 본다', output: 'NAME       READY   STATUS    RESTARTS   AGE   IP           NODE         NOMINATED NODE   READINESS GATES\nreq-demo   1/1     Running   0          15s   10.244.1.7   lab-worker   <none>           <none>' },
          {
            cmd: 'kubectl describe node lab-worker | grep -A 6 "Allocated resources"',
            note: '위에서 나온 노드 이름을 쓴다. 퍼센트는 Docker Desktop에 준 CPU·메모리에 따라 다르다',
            output: 'Allocated resources:\n  (Total limits may be over 100 percent, i.e., overcommitted.)\n  Resource           Requests     Limits\n  --------           --------     ------\n  cpu                350m (4%)    600m (7%)\n  memory             114Mi (1%)   178Mi (2%)\n  ephemeral-storage  0 (0%)       0 (0%)',
          },
        ],
        check: 'Allocated resources의 cpu Requests에 req-demo의 250m이 더해져 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST pod', description: 'requests cpu 250m, memory 64Mi를 적은 파드를 만든다' },
        { id: 'e2', time: '0.05s', from: 'scheduler', to: 'scheduler', kind: 'control', label: '여유 계산', description: '노드마다 할당 가능량에서 requests 합을 뺀 여유를 계산한다. 실제 사용량은 보지 않는다', apply: { nodes: { scheduler: { items: [{ id: 'w', label: 'lab-worker 여유 ✓' }] } } } },
        { id: 'e3', time: '0.06s', from: 'scheduler', to: 'apiserver', kind: 'control', label: 'bind', description: '여유가 있는 lab-worker에 바인딩한다' },
        { id: 'e4', time: '1.5s', from: 'kubelet', to: 'req', kind: 'control', label: 'cgroup 설정', description: 'kubelet이 requests와 limits를 cgroup 값으로 바꿔 컨테이너를 띄운다', apply: { nodes: { req: { status: 'running', items: [{ id: 'q', label: 'Burstable' }] }, worker: { sublabel: 'requests +250m' } }, edges: { 'kubelet-req': { hidden: false } } } },
      ],
    },
    {
      id: 'pending',
      title: '들어갈 노드가 없으면 Pending',
      detail: [
        'big은 CPU를 100코어 요청한다. 어느 노드의 할당 가능량도 이보다 작으므로 스케줄러는 놓을 곳을 찾지 못한다. 파드는 노드가 정해지지 않은 채 Pending에 머문다.',
        '이유는 파드 이벤트 FailedScheduling에 남는다. 워커 둘은 Insufficient cpu로, control-plane은 taint 때문에 빠진다. requests를 실제 필요보다 크게 잡으면 클러스터에 자원이 남아도 파드가 뜨지 않는다.',
      ],
      lab: {
        files: [
          { path: 'big.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: big\n  namespace: res\nspec:\n  containers:\n  - name: web\n    image: nginx:1.30-alpine\n    resources:\n      requests:\n        cpu: "100"\n' },
        ],
        commands: [
          { cmd: 'kubectl apply -f big.yaml', output: 'pod/big created' },
          { cmd: 'kubectl get pod big -n res', output: 'NAME   READY   STATUS    RESTARTS   AGE\nbig    0/1     Pending   0          10s' },
          { cmd: 'kubectl describe pod big -n res | grep -A 4 Events', note: 'Events 표의 Message 열에 이유가 나온다' },
          { cmd: 'kubectl delete pod big -n res', output: 'pod "big" deleted from res namespace' },
        ],
        check: 'Events에 FailedScheduling과 Insufficient cpu가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST big', description: 'CPU 100코어를 요청하는 파드를 만든다', apply: { nodes: { big: { status: 'idle', sublabel: 'cpu 100 · Pending' } } } },
        { id: 'e2', time: '0.05s', from: 'scheduler', to: 'scheduler', kind: 'control', label: '필터', description: '워커 둘은 여유 CPU가 모자라고 control-plane은 taint로 빠진다', apply: { nodes: { scheduler: { items: [{ id: 'w', label: 'worker ×2 cpu 부족', tone: 'warn' }, { id: 'c', label: 'cp taint' }] } } } },
        { id: 'e3', time: '0.06s', from: 'scheduler', to: 'big', kind: 'error', label: 'FailedScheduling', description: '0/3 nodes are available. 놓을 노드가 없어 Pending에 머문다' },
        { id: 'e4', time: '30s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'DELETE big', description: '확인했으면 big을 지운다', apply: { nodes: { big: { status: 'hidden' }, scheduler: { items: [] } } } },
      ],
    },
    {
      id: 'oom',
      title: '메모리 limit을 넘으면 OOMKilled',
      detail: [
        'mem-demo는 메모리 limit 100Mi인 컨테이너에서 300MiB짜리 바이트열을 만든다. 메모리는 빼앗아 돌려줄 수 없는 자원이라, cgroup 한도를 넘는 순간 커널 OOM killer가 그 프로세스를 SIGKILL로 죽인다.',
        '컨테이너는 종료 코드 137(128 + SIGKILL 9)과 이유 OOMKilled로 끝난다. restartPolicy 기본값 Always 때문에 kubelet이 다시 띄우고, 같은 일이 반복되면 재시작 간격이 늘어나며 CrashLoopBackOff가 된다.',
      ],
      lab: {
        files: [
          {
            path: 'mem-demo.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  name: mem-demo\n  namespace: res\nspec:\n  containers:\n  - name: hog\n    image: python:3.13-alpine\n    command: ["python", "-c"]\n    args:\n    - |\n      import time\n      data = b"x" * (300 * 1024 * 1024)\n      print("allocated", len(data), flush=True)\n      time.sleep(3600)\n    resources:\n      requests:\n        memory: 50Mi\n      limits:\n        memory: 100Mi\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f mem-demo.yaml', output: 'pod/mem-demo created' },
          { cmd: 'kubectl get pod mem-demo -n res -w', note: '상태가 바뀌는 것을 지켜본다. Ctrl+C로 멈춘다', output: 'NAME       READY   STATUS              RESTARTS   AGE\nmem-demo   0/1     ContainerCreating   0          2s\nmem-demo   0/1     OOMKilled           0          6s\nmem-demo   0/1     OOMKilled           1 (2s ago)   9s\nmem-demo   0/1     CrashLoopBackOff    1 (13s ago)   21s' },
          {
            cmd: "kubectl get pod mem-demo -n res -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason} {.status.containerStatuses[0].lastState.terminated.exitCode}{\"\\n\"}'",
            output: 'OOMKilled 137',
          },
        ],
        check: '마지막 종료 이유가 OOMKilled, 종료 코드가 137이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST mem-demo', description: '메모리 limit 100Mi인 파드를 만든다' },
        { id: 'e2', time: '2.0s', from: 'kubelet', to: 'mem', kind: 'control', label: 'memory.max 100Mi', description: 'kubelet이 컨테이너 cgroup의 memory.max를 100Mi로 걸고 띄운다', apply: { nodes: { mem: { status: 'running', items: [{ id: 'm', label: '메모리 증가 중' }] } }, edges: { 'kubelet-mem': { hidden: false } } } },
        { id: 'e3', time: '4.0s', from: 'mem', to: 'mem', kind: 'error', label: 'OOM kill', description: '300MiB를 쓰려다 한도를 넘어 커널이 SIGKILL로 죽인다', apply: { nodes: { mem: { status: 'error', items: [{ id: 'm', label: 'OOMKilled 137', tone: 'warn' }] } } } },
        { id: 'e4', time: '5.0s', from: 'kubelet', to: 'mem', kind: 'control', label: '재시작', description: 'restartPolicy Always라 다시 띄우지만 또 죽는다. 간격이 늘며 CrashLoopBackOff가 된다', apply: { nodes: { mem: { sublabel: 'CrashLoopBackOff' } } } },
      ],
    },
    {
      id: 'throttle',
      title: 'CPU limit은 죽이지 않고 늦춘다',
      detail: [
        'cpu-demo는 CPU를 한없이 쓰는 루프를 돌린다. limits.cpu 200m은 cgroup v2의 cpu.max로 바뀌어 "100ms마다 20ms까지만 쓴다"는 뜻이 된다.',
        '할당량을 다 쓴 컨테이너는 그 주기의 남은 시간 동안 멈춰 기다린다. 이것이 스로틀링이다. 프로세스는 죽지 않으므로 STATUS는 Running 그대로다. 대신 cpu.stat의 nr_throttled(멈춘 주기 수)와 throttled_usec(멈춘 시간)가 계속 늘어난다. 응답 지연이 이유 없이 길면 이 값을 본다.',
      ],
      lab: {
        files: [
          {
            path: 'cpu-demo.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  name: cpu-demo\n  namespace: res\nspec:\n  containers:\n  - name: burn\n    image: python:3.13-alpine\n    command: ["python", "-c", "while True: pass"]\n    resources:\n      requests:\n        cpu: 100m\n      limits:\n        cpu: 200m\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f cpu-demo.yaml', output: 'pod/cpu-demo created' },
          { cmd: 'kubectl get pod cpu-demo -n res', output: 'NAME       READY   STATUS    RESTARTS   AGE\ncpu-demo   1/1     Running   0          20s' },
          { cmd: 'kubectl exec cpu-demo -n res -- cat /sys/fs/cgroup/cpu.max', note: '할당량(마이크로초)과 주기', output: '20000 100000' },
          {
            cmd: 'kubectl exec cpu-demo -n res -- cat /sys/fs/cgroup/cpu.stat',
            note: '10초쯤 뒤 한 번 더 실행해 값이 느는지 본다',
            output: 'usage_usec 4012345\nuser_usec 4001200\nsystem_usec 11145\nnr_periods 201\nnr_throttled 199\nthrottled_usec 15923456\nnr_bursts 0\nburst_usec 0',
          },
        ],
        check: 'STATUS는 Running인데 nr_throttled와 throttled_usec가 다시 볼 때마다 늘어나면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST cpu-demo', description: 'CPU limit 200m인 파드를 만든다' },
        { id: 'e2', time: '2.0s', from: 'kubelet', to: 'cpu', kind: 'control', label: 'cpu.max 20000', description: 'kubelet이 cpu.max를 100ms 주기에 20ms로 건다', apply: { nodes: { cpu: { status: 'running', items: [{ id: 't', label: 'nr_throttled 0' }] } }, edges: { 'kubelet-cpu': { hidden: false } } } },
        { id: 'e3', time: '2.1s', from: 'cpu', to: 'cpu', kind: 'control', label: '20ms 소진', description: '주기마다 20ms를 다 쓰면 남은 80ms 동안 멈춘다', apply: { nodes: { cpu: { items: [{ id: 't', label: 'nr_throttled 1', tone: 'warn' }] } } } },
        { id: 'e4', time: '22s', from: 'cpu', to: 'cpu', kind: 'control', label: '스로틀링 누적', description: '프로세스는 살아 있고 멈춘 주기 수만 계속 는다', apply: { nodes: { cpu: { items: [{ id: 't', label: 'nr_throttled 199', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'qos',
      title: 'QoS 클래스',
      detail: [
        '쿠버네티스는 requests와 limits 조합으로 파드마다 QoS 클래스를 붙인다. 모든 컨테이너가 CPU와 메모리 모두 requests = limits면 Guaranteed, requests나 limits가 하나라도 있으면 Burstable, 아무것도 없으면 BestEffort다.',
        '노드 메모리가 모자라 kubelet이 파드를 내보낼(eviction) 때는 BestEffort가 먼저, requests보다 많이 쓰는 Burstable이 그다음이다. Guaranteed는 가장 늦게 쫓겨난다. 중요한 파드일수록 requests와 limits를 같게 맞춘다.',
      ],
      lab: {
        files: [
          {
            path: 'qos.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  name: qos-guaranteed\n  namespace: res\nspec:\n  containers:\n  - name: web\n    image: nginx:1.30-alpine\n    resources:\n      requests:\n        cpu: 100m\n        memory: 64Mi\n      limits:\n        cpu: 100m\n        memory: 64Mi\n---\napiVersion: v1\nkind: Pod\nmetadata:\n  name: qos-besteffort\n  namespace: res\nspec:\n  containers:\n  - name: sleep\n    image: busybox:1.38\n    command: ["sleep", "3600"]\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f qos.yaml', output: 'pod/qos-guaranteed created\npod/qos-besteffort created' },
          {
            cmd: "kubectl get pods -n res -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass",
            output: 'NAME             QOS\ncpu-demo         Burstable\nmem-demo         Burstable\nqos-besteffort   BestEffort\nqos-guaranteed   Guaranteed\nreq-demo         Burstable',
          },
          { cmd: "kubectl get pod qos-guaranteed -n res -o jsonpath='{.status.qosClass}{\"\\n\"}'", output: 'Guaranteed' },
        ],
        check: 'qos-guaranteed는 Guaranteed, qos-besteffort는 BestEffort, 나머지는 Burstable이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST ×2', description: 'requests = limits인 파드와 아무 값도 없는 파드를 만든다' },
        { id: 'e2', time: '0.01s', from: 'apiserver', to: 'apiserver', kind: 'control', label: 'qosClass', description: 'API 서버가 파드를 만들 때 status.qosClass를 정해 둔다', apply: { nodes: { req: { items: [{ id: 'q', label: 'Burstable' }] }, mem: { items: [{ id: 'q', label: 'Burstable' }] }, cpu: { items: [{ id: 'q', label: 'Burstable' }] } } } },
        { id: 'e3', time: '2.0s', from: 'kubelet', to: 'kubelet', kind: 'control', label: '퇴출 순서', description: '메모리가 모자라면 BestEffort, requests를 넘긴 Burstable, Guaranteed 순으로 내보낸다', apply: { nodes: { kubelet: { sublabel: 'BE → Bu → Gu 순 퇴출' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'requests는 스케줄링 기준이다. 스케줄러는 노드의 할당 가능량에서 requests 합을 뺀 여유만 본다.',
      '어느 노드에도 들어가지 않는 requests는 Pending과 FailedScheduling(Insufficient cpu)으로 드러난다.',
      '메모리 limit을 넘으면 커널이 프로세스를 죽인다. 종료 이유 OOMKilled, 종료 코드 137이다.',
      'CPU limit은 cgroup cpu.max로 걸려 넘으면 스로틀링된다. 죽지 않고 nr_throttled가 는다.',
      'QoS 클래스(Guaranteed, Burstable, BestEffort)는 requests·limits 조합으로 정해지고 퇴출 순서를 가른다.',
    ],
    commands: [
      'kubectl describe node <노드> | grep -A 6 "Allocated resources"',
      "kubectl get pod <파드> -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'",
      'kubectl exec <파드> -- cat /sys/fs/cgroup/cpu.stat',
      'kubectl get pods -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass',
    ],
  },
}

export default lesson
