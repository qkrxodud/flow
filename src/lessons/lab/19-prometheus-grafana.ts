import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-19-prometheus-grafana',
  category: 'lab',
  order: 19,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: 'Prometheus·Grafana',
  subtitle: 'metrics-server로 kubectl top을 켜고, kube-prometheus-stack으로 Prometheus와 Grafana를 올려 클러스터 메트릭을 조회한다',
  related: ['k8s-hpa', 'k8s-probes', 'docker-resource-limits'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      '18장에서 설치한 Helm v4.3.3',
      '노드 3대에 Prometheus와 Grafana를 올릴 여유 메모리(Docker Desktop 메모리 6GB 이상 권장)',
      '실습 폴더 ~/k8s-lab/19-prometheus-grafana',
    ],
    cleanup: ['helm uninstall kps -n monitoring', 'kubectl delete namespace monitoring', 'helm uninstall metrics-server -n kube-system'],
  },
  intro: {
    problem: '파드가 느리거나 재시작될 때 CPU와 메모리를 얼마나 쓰는지 모르면, 원인을 추측으로만 찾게 된다. kubectl get은 지금 상태만 보여 주고 지난 1시간의 추이는 보여 주지 않는다.',
    why: [
      'metrics-server는 각 노드 kubelet에서 지금 이 순간의 CPU·메모리 사용량을 모아 Metrics API로 내놓는다. kubectl top과 HPA가 이 값을 읽는다. 저장은 하지 않는다.',
      'Prometheus는 대상들을 주기적으로 긁어(scrape) 시계열로 저장하고 PromQL로 조회하게 한다. Grafana는 그 값을 대시보드로 그린다. kube-prometheus-stack 차트는 Prometheus Operator, Prometheus, Alertmanager, Grafana, node-exporter, kube-state-metrics와 기본 대시보드를 한 번에 올린다.',
      '이 장의 버전: metrics-server 차트 3.14.0(metrics-server v0.9.0), kube-prometheus-stack 차트 96.7.0(Prometheus Operator v0.95.2, Prometheus v3.17.0), Grafana 서브차트 15.4.0(Grafana 13.4.0), Helm v4.3.3.',
    ],
    goals: [
      'metrics-server를 Helm으로 설치하고 kubectl top을 본다',
      'kubectl top이 API 서버를 거쳐 Metrics API로 가는 길',
      'kube-prometheus-stack을 OCI 차트로 설치한다',
      'Prometheus에서 PromQL로 타깃과 CPU 사용량을 조회한다',
      'Grafana 기본 대시보드로 네임스페이스별 자원을 본다',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드들', kind: 'node', x: 500, y: 455, w: 920, h: 250, sublabel: 'lab 클러스터 노드 3대' },
    { id: 'kubectl', label: 'kubectl · helm', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 370, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'metrics', label: 'metrics-server', kind: 'monitor', x: 630, y: 90, w: 200, sublabel: 'Metrics API', status: 'hidden' },
    { id: 'browser', label: '브라우저', kind: 'client', x: 880, y: 90, w: 180, sublabel: 'port-forward' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 170, y: 480, w: 180, sublabel: 'cAdvisor · /metrics' },
    { id: 'operator', label: 'Operator', kind: 'controller', x: 420, y: 400, w: 180, sublabel: 'Prometheus Operator', status: 'hidden' },
    { id: 'prometheus', label: 'Prometheus', kind: 'monitor', x: 420, y: 510, w: 200, sublabel: 'v3.17.0 · 시계열', status: 'hidden', items: [] },
    { id: 'grafana', label: 'Grafana', kind: 'monitor', x: 690, y: 510, w: 200, sublabel: 'svc kps-grafana', status: 'hidden' },
    { id: 'exporters', label: 'exporter들', kind: 'daemon', x: 860, y: 400, w: 180, sublabel: 'node · kube-state', status: 'hidden' },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-metrics', from: 'apiserver', to: 'metrics', label: 'aggregation', dashed: true, hidden: true },
    { id: 'metrics-kubelet', from: 'metrics', to: 'kubelet', label: 'scrape', dashed: true, hidden: true },
    { id: 'op-prom', from: 'operator', to: 'prometheus', dashed: true, hidden: true },
    { id: 'prom-kubelet', from: 'prometheus', to: 'kubelet', label: 'scrape', dashed: true, hidden: true },
    { id: 'prom-exp', from: 'prometheus', to: 'exporters', label: 'scrape', dashed: true, hidden: true },
    { id: 'grafana-prom', from: 'grafana', to: 'prometheus', label: 'PromQL', hidden: true },
    { id: 'browser-prom', from: 'browser', to: 'prometheus', label: ':9090', hidden: true },
    { id: 'browser-grafana', from: 'browser', to: 'grafana', label: ':3000', hidden: true },
  ],
  steps: [
    {
      id: 'metrics-server',
      title: 'metrics-server 설치',
      detail: [
        'metrics-server는 Helm 차트로 kube-system에 올린다. 차트는 APIService v1beta1.metrics.k8s.io도 함께 만들어, API 서버가 /apis/metrics.k8s.io 요청을 metrics-server로 넘기게(aggregation) 한다.',
        'metrics-server는 기본 15초마다(--metric-resolution=15s) 각 노드 kubelet의 리소스 메트릭 엔드포인트를 HTTPS로 긁는다. kind의 kubelet 인증서는 자체 서명이라 검증에 실패하므로, 실습에서는 차트 값 args에 --kubelet-insecure-tls를 더한다. 운영 클러스터에서는 쓰지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/19-prometheus-grafana && cd ~/k8s-lab/19-prometheus-grafana', note: '실습 폴더로 이동한다' },
          { cmd: 'helm repo add metrics-server https://kubernetes-sigs.github.io/metrics-server/\nhelm repo update', note: '차트 저장소를 등록한다' },
          {
            cmd: "helm install metrics-server metrics-server/metrics-server --version 3.14.0 -n kube-system --set 'args={--kubelet-insecure-tls}'",
            note: 'kind용으로 kubelet 인증서 검증을 끈다. 따옴표는 zsh가 중괄호를 해석하지 않게 한다',
          },
          { cmd: 'kubectl -n kube-system rollout status deployment/metrics-server', output: 'deployment "metrics-server" successfully rolled out' },
          { cmd: 'kubectl get apiservice v1beta1.metrics.k8s.io', output: 'NAME                     SERVICE                      AVAILABLE   AGE\nv1beta1.metrics.k8s.io   kube-system/metrics-server   True        40s' },
        ],
        check: 'APIService의 AVAILABLE이 True면 된다. False면 1분쯤 기다렸다 다시 본다',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'helm install', description: 'Helm이 metrics-server Deployment, Service, APIService를 API 서버에 만든다', apply: { nodes: { metrics: { status: 'active' } }, edges: { 'api-metrics': { hidden: false } } } },
        { id: 'e2', time: '20s', from: 'metrics', to: 'kubelet', kind: 'request', label: 'GET /metrics/resource', description: 'metrics-server가 각 노드 kubelet에서 CPU·메모리 사용량을 긁는다', apply: { edges: { 'metrics-kubelet': { hidden: false } } } },
        { id: 'e3', time: '20s', from: 'kubelet', to: 'metrics', kind: 'response', label: 'CPU · 메모리', description: 'kubelet이 cAdvisor로 잰 컨테이너 사용량을 돌려준다. 메모리에만 들고 저장하지 않는다', apply: { nodes: { metrics: { status: 'running' } } } },
        { id: 'e4', time: '35s', from: 'metrics', to: 'kubelet', kind: 'request', label: '15초 뒤', description: '--metric-resolution=15s 주기로 다시 긁는다' },
      ],
    },
    {
      id: 'top',
      title: 'kubectl top으로 지금 사용량 보기',
      detail: [
        'kubectl top은 API 서버의 /apis/metrics.k8s.io를 부른다. API 서버는 이 경로를 직접 처리하지 않고 APIService에 등록된 metrics-server로 넘긴다.',
        '이 값은 최근 한 번 긁은 순간값이다. 지난 시간의 추이나 알림은 metrics-server로는 볼 수 없다. 그래서 다음 단계에서 Prometheus를 올린다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl top nodes',
            output: 'NAME                CPU(cores)   CPU(%)   MEMORY(bytes)   MEMORY(%)\nlab-control-plane   190m         2%       780Mi           10%\nlab-worker          45m          0%       310Mi           4%\nlab-worker2         40m          0%       295Mi           3%',
          },
          {
            cmd: 'kubectl top pods -n kube-system --sort-by=cpu',
            output: 'NAME                                        CPU(cores)   MEMORY(bytes)\nkube-apiserver-lab-control-plane            60m          290Mi\netcd-lab-control-plane                      25m          45Mi\nkube-controller-manager-lab-control-plane   15m          55Mi\n...',
          },
        ],
        check: '노드 3대와 kube-system 파드의 CPU·메모리 값이 나오면 된다. 값은 PC마다 다르다',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'GET metrics.k8s.io', description: 'kubectl top nodes가 Metrics API를 요청한다' },
        { id: 'e2', time: '0.01s', from: 'apiserver', to: 'metrics', kind: 'request', label: 'aggregation', description: 'API 서버가 APIService를 보고 요청을 metrics-server로 넘긴다' },
        { id: 'e3', time: '0.02s', from: 'metrics', to: 'apiserver', kind: 'response', label: 'NodeMetrics', description: '마지막으로 긁은 노드별 사용량을 돌려준다' },
        { id: 'e4', time: '0.03s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'CPU · MEMORY', description: 'kubectl이 표로 그린다' },
      ],
    },
    {
      id: 'stack',
      title: 'kube-prometheus-stack 설치',
      detail: [
        'kube-prometheus-stack은 OCI 레지스트리(ghcr.io)에 있는 차트를 바로 설치한다. helm repo add 없이 oci:// 주소와 --version으로 고정한다.',
        '차트가 먼저 Prometheus Operator를 올리고, Operator가 Prometheus와 Alertmanager 커스텀 리소스를 보고 StatefulSet을 만든다. 무엇을 긁을지는 ServiceMonitor·PodMonitor 리소스로 적고, Operator가 이를 Prometheus 설정으로 바꾼다.',
        'node-exporter는 DaemonSet으로 노드마다 하나씩 떠서 노드의 CPU·디스크·네트워크를, kube-state-metrics는 Deployment·파드 같은 오브젝트의 상태를 메트릭으로 내놓는다.',
      ],
      lab: {
        commands: [
          { cmd: 'helm install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack --version 96.7.0 -n monitoring --create-namespace', note: '이미지를 받느라 몇 분 걸린다' },
          {
            cmd: 'kubectl get pods -n monitoring',
            output:
              'NAME                                                    READY   STATUS    RESTARTS   AGE\nalertmanager-kps-kube-prometheus-stack-alertmanager-0   2/2     Running   0          2m\nkps-grafana-6c9d8f7b54-7lq2x                            3/3     Running   0          2m\nkps-kube-prometheus-stack-operator-5f8c9d7b6-x4mzn      1/1     Running   0          2m\nkps-kube-state-metrics-7d9c8b5f4-p2k8w                  1/1     Running   0          2m\nkps-prometheus-node-exporter-4hx9t                      1/1     Running   0          2m\nkps-prometheus-node-exporter-8qz2m                      1/1     Running   0          2m\nkps-prometheus-node-exporter-lm7vd                      1/1     Running   0          2m\nprometheus-kps-kube-prometheus-stack-prometheus-0       2/2     Running   0          2m',
          },
          { cmd: 'kubectl get servicemonitors -n monitoring', note: '차트가 미리 만들어 둔 긁을 대상 목록' },
        ],
        check: 'monitoring의 파드가 모두 Running이고 node-exporter가 노드 수만큼(3개) 떠 있으면 된다. 파드 이름은 버전에 따라 조금 다를 수 있다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'helm install kps', description: 'CRD, Operator, Grafana, exporter, Prometheus 커스텀 리소스를 만든다', apply: { nodes: { operator: { status: 'running' }, grafana: { status: 'active' }, exporters: { status: 'running' } } } },
        { id: 'e2', time: '30s', from: 'operator', to: 'prometheus', kind: 'control', label: 'StatefulSet', description: 'Operator가 Prometheus 리소스를 보고 StatefulSet과 설정을 만든다', apply: { nodes: { prometheus: { status: 'active' } }, edges: { 'op-prom': { hidden: false } } } },
        { id: 'e3', time: '60s', from: 'prometheus', to: 'kubelet', kind: 'request', label: 'scrape', description: 'kubelet의 /metrics/cadvisor에서 컨테이너 사용량을 긁는다', apply: { nodes: { prometheus: { status: 'running', items: [{ id: 'c', label: 'container_*', tone: 'new' }] } }, edges: { 'prom-kubelet': { hidden: false } } } },
        { id: 'e4', time: '60s', from: 'prometheus', to: 'exporters', kind: 'request', label: 'scrape', description: 'node-exporter와 kube-state-metrics도 긁어 시계열로 저장한다', apply: { nodes: { prometheus: { items: [{ id: 'c', label: 'container_*' }, { id: 'n', label: 'node_*', tone: 'new' }, { id: 'k', label: 'kube_*', tone: 'new' }] }, grafana: { status: 'running' } }, edges: { 'prom-exp': { hidden: false } } } },
      ],
    },
    {
      id: 'promql',
      title: 'Prometheus에서 PromQL 조회',
      detail: [
        'Prometheus Service를 내 PC로 포트 포워딩해 웹 UI를 연다. prometheus-operated는 Operator가 만드는 Service로, 이름이 릴리스 이름과 상관없이 같다.',
        'up은 긁기에 성공한 대상은 1, 실패한 대상은 0이다. kind(kubeadm) 기본 설정에서는 kube-controller-manager, kube-scheduler, etcd, kube-proxy가 메트릭 포트를 127.0.0.1에만 열어 두어, 노드 IP로 긁는 Prometheus에는 0으로 보일 수 있다. 실습에는 문제가 없다.',
        'rate()는 카운터가 초당 얼마나 늘었는지 계산한다. container_cpu_usage_seconds_total을 rate로 보면 파드가 쓰는 CPU 코어 수가 된다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl port-forward -n monitoring svc/prometheus-operated 9090:9090', note: '이 터미널은 열어 둔다. 브라우저로 http://localhost:9090 을 연다', output: 'Forwarding from 127.0.0.1:9090 -> 9090\nForwarding from [::1]:9090 -> 9090' },
          { cmd: 'up', note: 'Prometheus 화면의 Query 칸에 붙여 넣고 Execute를 누른다(셸 명령이 아니다)' },
          { cmd: 'sum by (pod) (rate(container_cpu_usage_seconds_total{namespace="monitoring", container!=""}[5m]))', note: 'monitoring 네임스페이스 파드별 CPU 코어 사용량' },
        ],
        check: 'up 결과에 job별 값이 나오고, 두 번째 쿼리에 파드 이름별 값이 나오면 된다. Status > Target health에서 대상 목록을 볼 수 있다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'prometheus', kind: 'request', label: 'localhost:9090', description: 'port-forward가 내 PC 9090 포트를 Prometheus 파드로 잇는다', apply: { edges: { 'browser-prom': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'browser', to: 'prometheus', kind: 'request', label: 'up', description: '대상별 긁기 성공 여부를 묻는다' },
        { id: 'e3', time: '5s', from: 'prometheus', to: 'browser', kind: 'response', label: '1 · 0', description: '대부분 1이고, 127.0.0.1에만 열린 컨트롤 플레인 대상은 0일 수 있다' },
        { id: 'e4', time: '20s', from: 'browser', to: 'prometheus', kind: 'request', label: 'rate(...[5m])', description: '최근 5분 CPU 카운터의 증가율로 파드별 CPU 사용량을 구한다' },
      ],
    },
    {
      id: 'grafana',
      title: 'Grafana 대시보드',
      detail: [
        '차트 값에서 Grafana adminPassword가 주석 처리되어 있어, Grafana 차트가 무작위 비밀번호를 만들어 Secret kps-grafana의 admin-password에 넣는다. 사용자 이름은 admin이다.',
        'Grafana에는 Prometheus 데이터 소스와 기본 대시보드가 이미 들어 있다. Dashboards에서 Kubernetes / Compute Resources / Namespace (Pods)를 열면 Grafana가 Prometheus에 PromQL을 보내 네임스페이스별 CPU·메모리를 그린다.',
      ],
      note: 'metrics-server는 지금 값만, Prometheus는 시간에 따른 값을 저장한다. HPA는 metrics-server를, 대시보드와 알림은 Prometheus를 쓴다.',
      lab: {
        commands: [
          { cmd: 'kubectl get secret -n monitoring kps-grafana -o jsonpath="{.data.admin-password}" | base64 -d; echo', note: 'Grafana admin 비밀번호를 읽는다' },
          { cmd: 'kubectl port-forward -n monitoring svc/kps-grafana 3000:80', note: '새 터미널에서 실행한다. 브라우저로 http://localhost:3000 을 열고 admin과 위 비밀번호로 로그인한다', output: 'Forwarding from 127.0.0.1:3000 -> 3000\nForwarding from [::1]:3000 -> 3000' },
        ],
        check: 'Dashboards > Kubernetes / Compute Resources / Namespace (Pods)에서 namespace를 monitoring으로 골랐을 때 그래프가 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get secret', description: 'Secret kps-grafana의 admin-password를 읽어 base64를 푼다' },
        { id: 'e2', time: '10s', from: 'browser', to: 'grafana', kind: 'request', label: 'localhost:3000', description: '포트 포워딩으로 Grafana에 접속해 admin으로 로그인한다', apply: { edges: { 'browser-grafana': { hidden: false } } } },
        { id: 'e3', time: '20s', from: 'grafana', to: 'prometheus', kind: 'request', label: 'PromQL', description: '대시보드의 패널마다 Prometheus에 쿼리를 보낸다', apply: { edges: { 'grafana-prom': { hidden: false } } } },
        { id: 'e4', time: '20s', from: 'prometheus', to: 'grafana', kind: 'response', label: '시계열', description: '시간에 따른 값을 돌려주고 Grafana가 그래프로 그린다' },
      ],
    },
  ],
  summary: {
    points: [
      'metrics-server는 kubelet에서 순간 사용량을 모아 Metrics API로 내놓고, kubectl top과 HPA가 이를 읽는다.',
      'kind에서는 kubelet 인증서가 자체 서명이라 metrics-server에 --kubelet-insecure-tls가 필요하다.',
      'kube-prometheus-stack은 Operator, Prometheus, Grafana, exporter, 기본 대시보드를 한 번에 올리고, 긁을 대상은 ServiceMonitor로 적는다.',
      'Prometheus는 시계열을 저장하고 PromQL(up, rate 등)로 조회한다.',
      'Grafana는 Prometheus를 데이터 소스로 대시보드를 그린다.',
    ],
    commands: [
      'kubectl top nodes',
      'kubectl top pods -A --sort-by=memory',
      'kubectl port-forward -n monitoring svc/prometheus-operated 9090:9090',
      'kubectl port-forward -n monitoring svc/kps-grafana 3000:80',
    ],
  },
}

export default lesson
