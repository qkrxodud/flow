import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-07-yaml-basics',
  category: 'lab',
  order: 7,
  section: 'Part1. 핵심 오브젝트',
  title: 'YAML 기본 문법',
  subtitle: '매니페스트의 들여쓰기, 목록, 따옴표, 여러 줄 문자열을 직접 써 보고 kubectl이 어떻게 읽는지 보는 과정',
  related: ['k8s-apply-to-pod', 'k8s-configmap-secret'],
  lab: {
    prerequisites: ['05장에서 켠 docker-desktop 클러스터', 'kubectl config current-context가 docker-desktop', '텍스트 편집기(VS Code 등). 탭 대신 공백 2칸으로 설정'],
    cleanup: ['kubectl delete -f ~/k8s-lab/07-yaml-basics/all.yaml --ignore-not-found'],
  },
  intro: {
    problem: '쿠버네티스 오브젝트는 거의 다 YAML로 쓴다. 공백 하나, 따옴표 하나 때문에 apply가 실패하거나, 더 나쁘게는 엉뚱한 값으로 성공한다.',
    why: [
      'YAML은 들여쓰기로 구조를 나타내는 데이터 형식이다. kubectl은 YAML을 JSON으로 바꿔 API 서버에 보내고, API 서버는 오브젝트 스키마로 검사한 뒤 etcd에 저장한다.',
      '이 장은 docker-desktop 클러스터와 kubectl 1.36에서 실습한다. 모든 매니페스트에 공통인 apiVersion, kind, metadata, spec 네 키와 kubectl explain, --dry-run, diff를 쓴다.',
    ],
    goals: [
      'kubectl로 매니페스트 뼈대를 만든다',
      '매핑, 목록, 들여쓰기 규칙과 탭 오류를 본다',
      '따옴표가 필요한 값과 여러 줄 문자열을 쓴다',
      '---로 여러 오브젝트를 한 파일에 담아 apply한다',
      'explain과 diff로 필드와 변경 내용을 확인한다',
    ],
  },
  nodes: [
    {
      id: 'file',
      label: 'pod.yaml',
      kind: 'file',
      x: 160,
      y: 150,
      w: 240,
      h: 140,
      sublabel: '07-yaml-basics 폴더',
      items: [
        { id: 'av', label: 'apiVersion' },
        { id: 'kind', label: 'kind' },
        { id: 'md', label: 'metadata' },
        { id: 'spec', label: 'spec' },
      ],
    },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 460, y: 150, w: 200, sublabel: 'YAML → JSON' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 780, y: 150, w: 220, sublabel: '스키마 검사' },
    { id: 'schema', label: 'OpenAPI 스키마', kind: 'file', x: 460, y: 420, w: 220, sublabel: '필드 설명의 출처' },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 780, y: 420, w: 220, sublabel: '오브젝트 저장' },
    { id: 'objects', label: '만든 오브젝트', kind: 'pod', x: 160, y: 430, w: 240, h: 120, sublabel: 'default 네임스페이스', items: [] },
  ],
  edges: [
    { id: 'file-kubectl', from: 'file', to: 'kubectl' },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'api-schema', from: 'apiserver', to: 'schema', dashed: true },
    { id: 'etcd-objects', from: 'etcd', to: 'objects', dashed: true },
  ],
  steps: [
    {
      id: 'skeleton',
      title: '뼈대를 kubectl로 만들기',
      detail: [
        '매니페스트를 처음부터 손으로 쓸 필요는 없다. kubectl run에 --dry-run=client -o yaml을 붙이면 오브젝트를 만들지 않고 YAML만 찍는다. 이것을 파일로 받아 고친다.',
        '모든 오브젝트에는 네 키가 있다. apiVersion은 API 그룹과 버전, kind는 종류, metadata는 이름과 라벨, spec은 원하는 상태다. status는 클러스터가 채우는 칸이라 직접 쓰지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/07-yaml-basics && cd ~/k8s-lab/07-yaml-basics', note: '이 장의 실습 폴더를 만든다' },
          { cmd: 'kubectl run web --image=nginx:1.30 --dry-run=client -o yaml > generated.yaml', note: '파드를 만들지 않고 YAML만 파일로 받는다' },
          {
            cmd: 'cat generated.yaml',
            note: '버전에 따라 metadata에 creationTimestamp: null 줄이 함께 나올 수 있다',
            output:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  labels:\n    run: web\n  name: web\nspec:\n  containers:\n  - image: nginx:1.30\n    name: web\n    resources: {}\n  dnsPolicy: ClusterFirst\n  restartPolicy: Always\nstatus: {}',
          },
        ],
        check: 'apiVersion, kind, metadata, spec이 맨 왼쪽에 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'kubectl', kind: 'control', label: '--dry-run=client', description: 'kubectl이 Pod 오브젝트를 메모리에서만 만든다' },
        {
          id: 'e2',
          time: '2ms',
          from: 'kubectl',
          to: 'file',
          kind: 'data',
          label: 'YAML 출력',
          description: '서버에 보내지 않고 YAML로 바꿔 파일에 쓴다',
          apply: { nodes: { file: { label: 'generated.yaml' } } },
        },
      ],
    },
    {
      id: 'indent',
      title: '매핑, 목록, 들여쓰기',
      detail: [
        '키: 값 한 줄이 매핑이다. 아래 줄을 더 들여 쓰면 그 키의 값이 된다. 들여쓰기는 공백만 쓴다. 탭은 YAML에서 허용되지 않는다.',
        '- 로 시작하는 줄은 목록의 한 항목이다. containers는 목록이라 컨테이너를 여러 개 담을 수 있다. 같은 항목의 키들은 - 뒤의 첫 키와 같은 칸에 맞춘다.',
        '#부터 줄 끝까지는 주석이다. --dry-run=client로 apply하면 서버에 저장하지 않고 kubectl이 읽을 수 있는지만 본다.',
      ],
      lab: {
        files: [
          {
            path: 'pod.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1          # 코어 API 그룹은 그룹 이름 없이 v1\nkind: Pod\nmetadata:\n  name: web\n  labels:               # 매핑 안의 매핑\n    app: web\nspec:\n  containers:           # 목록\n    - name: web         # 첫 항목\n      image: nginx:1.30\n      ports:\n        - containerPort: 80\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f pod.yaml --dry-run=client', note: '저장하지 않고 읽기만 해 본다', output: 'pod/web created (dry run)' },
          {
            cmd: "printf 'apiVersion: v1\\nkind: Pod\\nmetadata:\\n\\tname: bad\\n' > tab.yaml\nkubectl apply -f tab.yaml --dry-run=client",
            note: '들여쓰기에 탭을 넣으면 어떻게 되는지 본다',
            output: 'error: error parsing tab.yaml: error converting YAML to JSON: yaml: line 4: found character that cannot start any token',
          },
        ],
        check: 'pod.yaml은 created (dry run), tab.yaml은 found character that cannot start any token 오류가 나면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0ms',
          from: 'file',
          to: 'kubectl',
          kind: 'data',
          label: 'pod.yaml',
          description: 'kubectl이 파일을 읽어 들여쓰기로 구조를 해석한다',
          apply: { nodes: { file: { label: 'pod.yaml' } } },
        },
        { id: 'e2', time: '1ms', from: 'kubectl', to: 'kubectl', kind: 'control', label: 'YAML → JSON', description: '해석한 구조를 JSON으로 바꾼다. 여기까지만 하고 서버에는 저장하지 않는다' },
        { id: 'e3', time: '2ms', from: 'file', to: 'kubectl', kind: 'error', label: 'tab.yaml', description: '탭으로 들여 쓴 줄에서 YAML 해석이 실패한다' },
      ],
    },
    {
      id: 'strings',
      title: '따옴표와 여러 줄 문자열',
      detail: [
        'YAML은 따옴표가 없는 값의 타입을 추측한다. true는 불리언, 80은 숫자가 된다. 0으로 시작하는 080처럼 앞자리 0을 지켜야 하는 값도 문자열로 남기려면 따옴표로 감싼다.',
        'ConfigMap의 data 값은 모두 문자열이어야 한다. 따옴표 없는 true를 넣으면 API 서버가 타입 오류로 거절한다. --dry-run=server는 저장하지 않고 이 검사까지 받아 본다.',
        '| 는 줄바꿈을 그대로 지키고, > 는 줄바꿈을 공백으로 접는다. 설정 파일이나 스크립트를 통째로 넣을 때 쓴다.',
      ],
      lab: {
        files: [
          {
            path: 'configmap.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: web-config\ndata:\n  ENABLED: "true"        # 따옴표가 없으면 불리언\n  ZIP_CODE: "080"        # 앞자리 0을 지킨다\n  nginx.conf: |          # 줄바꿈을 그대로 둔다\n    server {\n      listen 80;\n    }\n  description: >         # 줄바꿈을 공백으로 접는다\n    실습용 설정이다.\n    한 줄로 합쳐진다.\n',
          },
        ],
        commands: [
          {
            cmd: 'kubectl apply -f configmap.yaml --dry-run=client -o yaml',
            note: 'kubectl이 해석한 결과를 다시 YAML로 본다. 실제 출력에는 last-applied annotation도 함께 나온다',
            output:
              'apiVersion: v1\ndata:\n  ENABLED: "true"\n  ZIP_CODE: "080"\n  description: |\n    실습용 설정이다. 한 줄로 합쳐진다.\n  nginx.conf: |\n    server {\n      listen 80;\n    }\nkind: ConfigMap\nmetadata:\n  name: web-config',
          },
          {
            cmd: "sed 's/\"true\"/true/' configmap.yaml | kubectl apply --dry-run=server -f -",
            note: 'ENABLED의 따옴표를 빼면 어떻게 되는지 본다',
            output: 'Error from server (BadRequest): error when creating "STDIN": ConfigMap in version "v1" cannot be handled as a ConfigMap: json: cannot unmarshal bool into Go struct field ConfigMap.data of type string',
          },
        ],
        check: 'description이 한 줄로 합쳐지고, 따옴표를 뺀 true는 cannot unmarshal bool 오류가 나면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0ms',
          from: 'file',
          to: 'kubectl',
          kind: 'data',
          label: 'configmap.yaml',
          description: '"true"와 "080"은 문자열로, | 블록은 줄바꿈을 지킨 채 읽힌다',
          apply: {
            nodes: {
              file: {
                label: 'configmap.yaml',
                items: [
                  { id: 'av', label: 'ENABLED: "true"' },
                  { id: 'kind', label: 'ZIP_CODE: "080"' },
                  { id: 'md', label: 'nginx.conf: |' },
                  { id: 'spec', label: 'description: >' },
                ],
              },
            },
          },
        },
        { id: 'e2', time: '2ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'dry-run=server', description: '--dry-run=server로 보낸 오브젝트를 API 서버가 ConfigMap 스키마로 읽는다' },
        { id: 'e3', time: '3ms', from: 'apiserver', to: 'kubectl', kind: 'error', label: 'bool → string', description: '따옴표가 빠진 true는 불리언이라 ConfigMap.data에 넣을 수 없다' },
      ],
    },
    {
      id: 'multi-doc',
      title: '---로 여러 오브젝트 담기',
      detail: [
        '--- 한 줄은 YAML 문서를 나눈다. 파드와 ConfigMap처럼 함께 쓰는 오브젝트를 한 파일에 담을 수 있다.',
        'kubectl apply는 문서를 하나씩 API 서버에 보낸다. API 서버는 kind에 맞는 스키마로 검사한 뒤 etcd에 저장한다. 이번에는 --dry-run 없이 실제로 만든다.',
      ],
      lab: {
        commands: [
          { cmd: "{ cat configmap.yaml; echo '---'; cat pod.yaml; } > all.yaml", note: '두 파일을 --- 로 이어 붙인다' },
          { cmd: 'kubectl apply -f all.yaml', output: 'configmap/web-config created\npod/web created' },
          {
            cmd: 'kubectl get configmap,pod',
            output:
              'NAME                         DATA   AGE\nconfigmap/kube-root-ca.crt   1      30m\nconfigmap/web-config         4      8s\n\nNAME      READY   STATUS    RESTARTS   AGE\npod/web   1/1     Running   0          8s',
          },
        ],
        check: 'web-config의 DATA가 4이고 pod/web이 Running이면 성공',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'ConfigMap', description: '첫 문서를 API 서버에 보낸다' },
        { id: 'e2', time: '3ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Pod', description: '--- 다음 문서를 이어서 보낸다' },
        { id: 'e3', time: '5ms', from: 'apiserver', to: 'schema', kind: 'control', label: '스키마 검사', description: 'kind별 스키마로 필드와 타입을 검사한다' },
        {
          id: 'e4',
          time: '8ms',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '저장',
          description: '두 오브젝트가 etcd에 저장된다',
          apply: { nodes: { etcd: { status: 'active' } } },
        },
        {
          id: 'e5',
          time: '4s',
          from: 'etcd',
          to: 'objects',
          kind: 'data',
          label: '생성됨',
          description: '스케줄러와 kubelet을 거쳐 파드가 Running이 된다',
          apply: {
            nodes: {
              etcd: { status: 'idle' },
              objects: {
                items: [
                  { id: 'cm', label: 'configmap/web-config', tone: 'new' },
                  { id: 'pod', label: 'pod/web', tone: 'new' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'explain',
      title: 'explain으로 필드 찾기',
      detail: [
        '어떤 키를 쓸 수 있는지 모를 때는 kubectl explain을 쓴다. API 서버가 내주는 OpenAPI 스키마에서 필드 설명과 타입을 가져온다.',
        '점으로 경로를 이어 내려간다. <[]ContainerPort>처럼 []가 붙은 타입은 목록이라 - 로 쓴다. -required-가 붙은 필드는 꼭 써야 한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl explain pod.spec.containers.ports',
            output:
              'KIND:       Pod\nVERSION:    v1\n\nFIELD: ports <[]ContainerPort>\n\nDESCRIPTION:\n    List of ports to expose from the container. ...\n\nFIELDS:\n  containerPort\t<integer> -required-\n    Number of port to expose on the pod\'s IP address. This must be a valid port\n    number, 0 < x < 65536.\n\n  hostIP\t<string>\n  ...\n  protocol\t<string>\n  enum: SCTP, TCP, UDP\n  ...',
          },
          { cmd: 'kubectl explain pod.spec --recursive | head -n 20', note: '하위 필드 이름만 트리로 훑는다' },
        ],
        check: 'containerPort가 <integer> -required-로 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'GET /openapi/v3', description: 'kubectl이 API 서버에 Pod 스키마를 묻는다' },
        { id: 'e2', time: '3ms', from: 'apiserver', to: 'schema', kind: 'request', label: 'core/v1', description: 'API 서버가 core/v1 그룹의 OpenAPI 문서를 꺼낸다' },
        { id: 'e3', time: '6ms', from: 'schema', to: 'kubectl', kind: 'response', label: 'ContainerPort', description: '필드 설명과 타입이 돌아와 표로 찍힌다' },
      ],
    },
    {
      id: 'diff',
      title: 'diff로 바뀔 내용 미리 보기',
      detail: [
        'kubectl diff는 파일을 지금 클러스터에 있는 오브젝트와 비교한다. 서버 쪽 dry-run으로 적용 결과를 만든 뒤, 현재 상태와의 차이를 diff -u 형식으로 보여 준다.',
        '차이가 있으면 종료 코드가 1이다. 리뷰나 CI에서 apply 전에 무엇이 바뀔지 확인하는 데 쓴다.',
      ],
      lab: {
        commands: [
          {
            cmd: "sed -i '' 's/^    app: web$/    app: web\\\n    tier: front/' pod.yaml\ngrep -A2 'labels:' pod.yaml",
            note: 'pod.yaml의 라벨에 tier: front 한 줄을 더한다. 편집기로 고쳐도 된다',
            output: '  labels:               # 매핑 안의 매핑\n    app: web\n    tier: front',
          },
          {
            cmd: 'kubectl diff -f pod.yaml',
            output:
              'diff -u -N /tmp/LIVE-1234567890/v1.Pod.default.web /tmp/MERGED-0987654321/v1.Pod.default.web\n--- /tmp/LIVE-1234567890/v1.Pod.default.web\n+++ /tmp/MERGED-0987654321/v1.Pod.default.web\n@@ -6,6 +6,7 @@\n   creationTimestamp: "2026-12-18T05:12:40Z"\n   labels:\n     app: web\n+    tier: front\n   name: web\n   namespace: default',
          },
          { cmd: 'kubectl apply -f pod.yaml', output: 'pod/web configured' },
        ],
        check: '+    tier: front 줄이 보이고 apply 뒤 pod/web configured가 나오면 성공',
      },
      events: [
        {
          id: 'e1',
          time: '0ms',
          from: 'file',
          to: 'kubectl',
          kind: 'data',
          label: 'pod.yaml',
          description: '라벨을 더한 파일을 읽는다',
          apply: {
            nodes: {
              file: {
                label: 'pod.yaml',
                items: [
                  { id: 'av', label: 'apiVersion' },
                  { id: 'kind', label: 'kind' },
                  { id: 'md', label: 'metadata +tier', tone: 'new' },
                  { id: 'spec', label: 'spec' },
                ],
              },
            },
          },
        },
        { id: 'e2', time: '2ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'dry-run=server', description: '서버 쪽 dry-run으로 적용 결과를 받아 온다. 저장하지 않는다' },
        { id: 'e3', time: '5ms', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'MERGED', description: '현재 오브젝트와 적용 결과를 비교해 diff -u로 찍는다' },
        { id: 'e4', time: '1s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply', description: '확인한 뒤 실제로 적용해 라벨이 바뀐다' },
      ],
    },
  ],
  summary: {
    points: [
      '모든 매니페스트는 apiVersion, kind, metadata, spec 네 키로 시작한다. status는 클러스터가 채운다.',
      '들여쓰기는 공백만 쓴다. 탭은 found character that cannot start any token 오류를 낸다.',
      '- 는 목록 항목이고, 같은 항목의 키는 같은 칸에 맞춘다.',
      'true, 080 같은 값을 문자열로 두려면 따옴표로 감싼다. | 는 줄바꿈을 지키고 > 는 접는다.',
      '---로 여러 오브젝트를 한 파일에 담고, explain으로 필드를, diff로 바뀔 내용을 확인한다.',
    ],
    commands: [
      'kubectl run web --image=nginx:1.30 --dry-run=client -o yaml',
      'kubectl apply -f pod.yaml --dry-run=client',
      'kubectl explain pod.spec.containers',
      'kubectl diff -f pod.yaml',
      'kubectl delete -f all.yaml',
    ],
  },
}

export default lesson
