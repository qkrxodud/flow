import type { Lesson, NodeItem } from '../types'

const rev = (...rs: [string, NodeItem['tone']?][]): NodeItem[] => rs.map(([label, tone], i) => ({ id: `r${i + 1}`, label, tone }))

const lesson: Lesson = {
  id: 'lab-18-helm',
  category: 'lab',
  order: 18,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: 'Helm',
  subtitle: '차트를 만들고 values로 바꿔 설치한 뒤, 업그레이드와 롤백을 릴리스 기록으로 다룬다',
  related: ['k8s-deployment-selfheal', 'k8s-rolling-update', 'cicd-gitops', 'cicd-deploy-strategies'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'Helm v4.3.3 (brew install helm)',
      '실습 폴더 ~/k8s-lab/18-helm',
    ],
    cleanup: ['helm uninstall web -n helm-lab', 'kubectl delete namespace helm-lab'],
  },
  intro: {
    problem: '앱 하나에도 Deployment, Service, ServiceAccount 같은 매니페스트가 여럿이다. 환경마다 이미지 태그나 레플리카 수만 다른 복사본을 따로 관리하면 금방 어긋나고, 무엇을 언제 배포했는지 되돌릴 기록도 없다.',
    why: [
      'Helm은 매니페스트 묶음을 템플릿으로 만든 차트(chart)와, 환경마다 바꿀 값을 담은 values로 나눈다. helm install은 템플릿에 값을 채워 클러스터에 적용하고, 그 결과를 릴리스(release)라는 이름으로 기록한다.',
      '릴리스는 설치·업그레이드·롤백 때마다 리비전이 하나씩 쌓인다. 기록은 그 네임스페이스의 Secret에 저장되므로, helm history로 언제 무엇이 바뀌었는지 보고 helm rollback으로 이전 리비전을 다시 적용한다.',
      '이 장은 Helm v4.3.3과 Kubernetes v1.37.0(kind v0.33.0)으로 실습한다. Helm 4는 새로 설치하는 릴리스에 서버 사이드 적용(server-side apply)을 기본으로 쓰고, --atomic은 --rollback-on-failure로 이름이 바뀌었다(옛 이름은 경고와 함께 동작한다). 차트 형식(apiVersion v2)은 Helm 3와 같다.',
    ],
    goals: [
      'helm create로 차트 뼈대를 만들고 구조를 본다',
      'helm template으로 values가 채워진 매니페스트를 미리 본다',
      'helm install로 릴리스를 만들고 기록 Secret을 확인한다',
      'helm upgrade로 레플리카를 바꾸고 helm history로 리비전을 본다',
      'helm rollback으로 리비전 1을 다시 적용한다',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드', kind: 'node', x: 600, y: 460, w: 760, h: 240, sublabel: 'ns helm-lab' },
    { id: 'helm', label: 'helm', kind: 'client', x: 110, y: 90, sublabel: 'v4.3.3' },
    { id: 'chart', label: 'web 차트', kind: 'file', x: 110, y: 260, w: 180, sublabel: 'templates/ · 0.1.0', status: 'hidden' },
    { id: 'values', label: 'my-values', kind: 'config', x: 110, y: 450, w: 180, sublabel: 'tag 1.30-alpine', status: 'hidden' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 380, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'release', label: '릴리스 기록', kind: 'config', x: 640, y: 90, w: 220, sublabel: 'Secret · helm-lab', items: [] },
    { id: 'deploy', label: 'Deployment web', kind: 'workload', x: 880, y: 90, w: 200, sublabel: 'replicas 1', status: 'hidden' },
    { id: 'p1', label: '파드 web-1', kind: 'pod', x: 370, y: 480, w: 180, sublabel: 'nginx:1.30-alpine', status: 'hidden' },
    { id: 'p2', label: '파드 web-2', kind: 'pod', x: 600, y: 480, w: 180, sublabel: 'nginx:1.30-alpine', status: 'hidden' },
    { id: 'p3', label: '파드 web-3', kind: 'pod', x: 830, y: 480, w: 180, sublabel: 'nginx:1.30-alpine', status: 'hidden' },
  ],
  edges: [
    { id: 'chart-helm', from: 'chart', to: 'helm', dashed: true },
    { id: 'values-helm', from: 'values', to: 'helm', dashed: true },
    { id: 'helm-api', from: 'helm', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-release', from: 'apiserver', to: 'release' },
    { id: 'api-deploy', from: 'apiserver', to: 'deploy' },
    { id: 'deploy-worker', from: 'deploy', to: 'worker', dashed: true },
  ],
  steps: [
    {
      id: 'create',
      title: '차트 뼈대 만들기',
      detail: [
        'helm create는 nginx를 띄우는 예제 차트를 만든다. Chart.yaml에는 차트 이름과 버전(version 0.1.0), 앱 버전(appVersion "1.16.0")이 있다. values.yaml에는 바꿀 수 있는 값의 기본값이 있고, templates/에는 그 값을 {{ .Values.replicaCount }}처럼 끼워 넣는 매니페스트 템플릿이 있다.',
        'image.tag를 비워 두면 템플릿이 appVersion을 태그로 쓴다. 기본값 nginx:1.16.0은 오래된 이미지라 다음 단계에서 values로 태그를 바꾼다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/18-helm && cd ~/k8s-lab/18-helm', note: '실습 폴더로 이동한다' },
          { cmd: 'helm version --short', note: 'v4.3.3 뒤에 커밋 해시가 붙어 나온다' },
          { cmd: 'helm create web', output: 'Creating web' },
          {
            cmd: 'find web -type f | sort',
            output:
              'web/.helmignore\nweb/Chart.yaml\nweb/templates/NOTES.txt\nweb/templates/_helpers.tpl\nweb/templates/deployment.yaml\nweb/templates/hpa.yaml\nweb/templates/httproute.yaml\nweb/templates/ingress.yaml\nweb/templates/service.yaml\nweb/templates/serviceaccount.yaml\nweb/templates/tests/test-connection.yaml\nweb/values.yaml',
          },
          { cmd: 'grep -E "^(version|appVersion)" web/Chart.yaml', output: 'version: 0.1.0\nappVersion: "1.16.0"' },
        ],
        check: 'web/ 아래에 Chart.yaml, values.yaml, templates/가 생기면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'helm', to: 'chart', kind: 'data', label: 'helm create', description: '내 맥에 차트 폴더 web을 만든다. 클러스터에는 아무 일도 없다', apply: { nodes: { chart: { status: 'idle' } } } },
      ],
    },
    {
      id: 'template',
      title: 'values로 바꾸고 미리 렌더링하기',
      detail: [
        '차트 안의 values.yaml을 고치지 않고, 바꿀 값만 담은 my-values.yaml을 따로 둔다. -f로 넘긴 파일과 --set 값은 차트 기본값 위에 덮어쓴다. 같은 차트를 dev용, prod용 values로 다르게 설치할 수 있다.',
        'helm template은 클러스터에 보내지 않고 렌더링 결과만 출력한다. helm lint는 차트 문법을 검사한다. 설치 전에 이 둘로 결과를 확인하는 습관을 들인다.',
      ],
      lab: {
        files: [{ path: 'my-values.yaml', lang: 'yaml', content: 'image:\n  tag: "1.30-alpine"\nservice:\n  port: 80\n' }],
        commands: [
          { cmd: 'helm lint ./web -f my-values.yaml', output: '==> Linting ./web\n[INFO] Chart.yaml: icon is recommended\n\n1 chart(s) linted, 0 chart(s) failed' },
          { cmd: 'helm template web ./web -f my-values.yaml | grep -E "kind:|image:|replicas:"', output: 'kind: ServiceAccount\nkind: Service\nkind: Deployment\n  replicas: 1\n          image: "nginx:1.30-alpine"\nkind: Pod\n      image: busybox' },
        ],
        check: '렌더링 결과의 image가 nginx:1.30-alpine이면 된다. 마지막 Pod는 helm test용 훅이라 설치 때 만들어지지 않는다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'values', to: 'helm', kind: 'data', label: 'my-values', description: 'image.tag 1.30-alpine을 기본값 위에 덮어쓴다', apply: { nodes: { values: { status: 'idle' } } } },
        { id: 'e2', time: '0.01s', from: 'chart', to: 'helm', kind: 'data', label: 'templates', description: '템플릿에 값을 채워 매니페스트를 만든다' },
        { id: 'e3', time: '0.02s', from: 'helm', to: 'helm', kind: 'control', label: 'helm template', description: '렌더링 결과를 화면에만 출력한다. 클러스터에는 보내지 않는다' },
      ],
    },
    {
      id: 'install',
      title: '설치하면 릴리스가 생긴다',
      detail: [
        'helm install은 렌더링한 매니페스트를 API 서버에 적용하고, 릴리스 web의 리비전 1을 만든다. Helm 4는 새 릴리스에 서버 사이드 적용을 쓴다.',
        '릴리스 기록은 helm-lab 네임스페이스의 Secret sh.helm.release.v1.web.v1에 저장된다. 그 안에 차트, 적용한 values, 렌더링된 매니페스트가 들어 있어 나중에 그대로 다시 적용할 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'helm install web ./web -n helm-lab --create-namespace -f my-values.yaml',
            note: '출력 끝의 NOTES는 차트의 templates/NOTES.txt를 렌더링한 안내문이다',
            output: 'NAME: web\nLAST DEPLOYED: Fri Dec 18 10:00:00 2026\nNAMESPACE: helm-lab\nSTATUS: deployed\nREVISION: 1\nDESCRIPTION: Install complete\nTEST SUITE: None\nNOTES:\n1. Get the application URL by running these commands:',
          },
          { cmd: 'helm list -n helm-lab', output: 'NAME	NAMESPACE	REVISION	UPDATED                             	STATUS  	CHART    	APP VERSION\nweb 	helm-lab 	1       	2026-12-18 10:00:00.123456 +0900 KST	deployed	web-0.1.0	1.16.0' },
          { cmd: 'kubectl get secret -n helm-lab -l owner=helm', output: 'NAME                        TYPE                 DATA   AGE\nsh.helm.release.v1.web.v1   helm.sh/release.v1   1      20s' },
          { cmd: 'kubectl get pods -n helm-lab', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-7c6d9f8b5c-x2k4p   1/1     Running   0          25s' },
        ],
        check: 'STATUS가 deployed이고 Secret sh.helm.release.v1.web.v1이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'helm', to: 'apiserver', kind: 'request', label: 'apply (SSA)', description: 'ServiceAccount, Service, Deployment를 서버 사이드 적용으로 보낸다' },
        { id: 'e2', time: '0.10s', from: 'apiserver', to: 'release', kind: 'data', label: 'v1 기록', description: '릴리스 web 리비전 1을 Secret에 저장한다', apply: { nodes: { release: { items: rev(['v1 deployed', 'new']) } } } },
        { id: 'e3', time: '0.20s', from: 'apiserver', to: 'deploy', kind: 'control', label: 'Deployment', description: 'Deployment web이 replicas 1로 만들어진다', apply: { nodes: { deploy: { status: 'idle' } } } },
        { id: 'e4', time: '3.0s', from: 'deploy', to: 'p1', kind: 'control', label: '파드 생성', description: 'ReplicaSet이 파드 하나를 만들고 nginx:1.30-alpine으로 뜬다', apply: { nodes: { p1: { status: 'running' } } } },
      ],
    },
    {
      id: 'upgrade',
      title: '업그레이드하고 기록 보기',
      detail: [
        'helm upgrade는 차트와 values를 다시 렌더링해 바뀐 부분만 적용하고 리비전 2를 만든다. --set replicaCount=3은 이번 업그레이드에만 더하는 값이다. 다음 업그레이드에서 다시 주지 않으면 기본값으로 돌아간다.',
        'helm history는 리비전마다 상태와 설명을 보여 준다. 새 리비전이 deployed가 되면 이전 리비전은 superseded가 된다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'helm upgrade web ./web -n helm-lab -f my-values.yaml --set replicaCount=3',
            output: 'Release "web" has been upgraded. Happy Helming!\nNAME: web\nLAST DEPLOYED: Fri Dec 18 10:05:00 2026\nNAMESPACE: helm-lab\nSTATUS: deployed\nREVISION: 2\nDESCRIPTION: Upgrade complete',
          },
          { cmd: 'kubectl get pods -n helm-lab', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-7c6d9f8b5c-x2k4p   1/1     Running   0          5m\nweb-7c6d9f8b5c-b8n2q   1/1     Running   0          10s\nweb-7c6d9f8b5c-r5t7w   1/1     Running   0          10s' },
          { cmd: 'helm history web -n helm-lab', output: 'REVISION	UPDATED                 	STATUS    	CHART    	APP VERSION	DESCRIPTION\n1       	Fri Dec 18 10:00:00 2026	superseded	web-0.1.0	1.16.0     	Install complete\n2       	Fri Dec 18 10:05:00 2026	deployed  	web-0.1.0	1.16.0     	Upgrade complete' },
        ],
        check: '파드가 3개가 되고 history에 리비전 2 deployed가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'helm', to: 'apiserver', kind: 'request', label: 'replicas 3', description: '다시 렌더링한 매니페스트에서 바뀐 replicas만 적용된다' },
        { id: 'e2', time: '0.10s', from: 'apiserver', to: 'release', kind: 'data', label: 'v2 기록', description: '리비전 2가 deployed, 리비전 1은 superseded가 된다', apply: { nodes: { release: { items: rev(['v1 superseded'], ['v2 deployed', 'new']) } } } },
        { id: 'e3', time: '0.20s', from: 'apiserver', to: 'deploy', kind: 'control', label: 'replicas 3', description: 'Deployment의 replicas가 3이 된다', apply: { nodes: { deploy: { sublabel: 'replicas 3' } } } },
        { id: 'e4', time: '3.0s', from: 'deploy', to: 'worker', kind: 'control', label: '파드 +2', description: 'ReplicaSet이 파드 두 개를 더 만든다', apply: { nodes: { p2: { status: 'running' }, p3: { status: 'running' } } } },
      ],
    },
    {
      id: 'rollback',
      title: '롤백과 삭제',
      detail: [
        'helm rollback web 1은 리비전 1에 저장된 매니페스트를 다시 적용한다. 기록을 지우고 되돌아가는 것이 아니라, 리비전 1과 같은 내용으로 새 리비전 3을 만든다. 그래서 롤백도 history에 남는다.',
        'helm uninstall은 릴리스가 만든 오브젝트와 기록 Secret을 함께 지운다. --create-namespace로 만든 네임스페이스는 Helm이 지우지 않으므로 따로 지운다.',
      ],
      note: 'Helm 4에서 업그레이드와 롤백은 그 릴리스가 처음 쓴 적용 방식(서버 사이드 또는 클라이언트 사이드)을 따른다. Helm 3로 만든 릴리스는 Helm 4에서도 클라이언트 사이드 적용으로 계속된다.',
      lab: {
        commands: [
          { cmd: 'helm rollback web 1 -n helm-lab', output: 'Rollback was a success! Happy Helming!' },
          { cmd: 'helm history web -n helm-lab', output: 'REVISION	UPDATED                 	STATUS    	CHART    	APP VERSION	DESCRIPTION\n1       	Fri Dec 18 10:00:00 2026	superseded	web-0.1.0	1.16.0     	Install complete\n2       	Fri Dec 18 10:05:00 2026	superseded	web-0.1.0	1.16.0     	Upgrade complete\n3       	Fri Dec 18 10:08:00 2026	deployed  	web-0.1.0	1.16.0     	Rollback to 1' },
          { cmd: 'kubectl get deploy web -n helm-lab', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    1/1     1            1           8m' },
          { cmd: 'helm uninstall web -n helm-lab', output: 'release "web" uninstalled' },
          { cmd: 'helm list -A', note: '남은 릴리스가 없으면 헤더만 나온다' },
        ],
        check: '롤백 뒤 READY가 1/1이고, uninstall 뒤 helm list -n helm-lab에 web이 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'helm', to: 'release', kind: 'request', label: 'v1 읽기', description: '리비전 1에 저장된 매니페스트를 읽는다' },
        { id: 'e2', time: '0.05s', from: 'helm', to: 'apiserver', kind: 'request', label: 'v1 재적용', description: '리비전 1의 내용(replicas 1)을 다시 적용한다', apply: { nodes: { deploy: { sublabel: 'replicas 1' } } } },
        { id: 'e3', time: '0.10s', from: 'apiserver', to: 'release', kind: 'data', label: 'v3 기록', description: 'Rollback to 1이라는 설명으로 리비전 3이 생긴다', apply: { nodes: { release: { items: rev(['v1 superseded'], ['v2 superseded'], ['v3 deployed', 'new']) } } } },
        { id: 'e4', time: '2.0s', from: 'deploy', to: 'worker', kind: 'control', label: '파드 −2', description: '파드가 하나로 줄어든다', apply: { nodes: { p2: { status: 'removed' }, p3: { status: 'removed' } } } },
        { id: 'e5', time: '30s', from: 'helm', to: 'apiserver', kind: 'request', label: 'uninstall', description: '릴리스가 만든 오브젝트와 기록 Secret을 모두 지운다', apply: { nodes: { deploy: { status: 'hidden' }, p1: { status: 'hidden' }, p2: { status: 'hidden' }, p3: { status: 'hidden' }, release: { items: [] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '차트는 Chart.yaml, values.yaml, templates/로 이루어진 매니페스트 템플릿 묶음이다.',
      'values 파일(-f)과 --set은 차트 기본값 위에 덮어쓴다. helm template과 helm lint로 설치 전에 결과를 본다.',
      'helm install은 릴리스를 만들고, 리비전 기록을 그 네임스페이스의 Secret에 저장한다.',
      'helm upgrade와 helm rollback은 매번 새 리비전을 만든다. 롤백도 history에 남는다.',
      'Helm 4는 새 릴리스에 서버 사이드 적용을 기본으로 쓰고, --atomic은 --rollback-on-failure로 바뀌었다.',
    ],
    commands: ['helm create <차트>', 'helm template <릴리스> <차트> -f values.yaml', 'helm upgrade --install <릴리스> <차트> -n <ns> -f values.yaml', 'helm history <릴리스> -n <ns>', 'helm rollback <릴리스> <리비전> -n <ns>'],
  },
}

export default lesson
