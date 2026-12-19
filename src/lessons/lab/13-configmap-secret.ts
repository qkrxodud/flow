import type { Lesson } from '../types'

const APP_YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: app
  template:
    metadata:
      labels:
        app: app
    spec:
      containers:
      - name: app
        image: busybox:1.38
        command: ["sh", "-c"]
        args:
        - while true; do echo "$(date +%T) mode=$APP_MODE greeting=$(cat /etc/app/greeting.txt)"; sleep 5; done
        envFrom:
        - configMapRef:
            name: app-config
        volumeMounts:
        - name: files
          mountPath: /etc/app
      volumes:
      - name: files
        configMap:
          name: app-files
`

const lesson: Lesson = {
  id: 'lab-13-configmap-secret',
  category: 'lab',
  order: 13,
  section: 'Part2. 서비스 관리 패턴',
  title: 'ConfigMap과 Secret',
  subtitle: '설정을 이미지 밖으로 빼서 환경 변수와 파일로 넣고, 값을 바꿨을 때 무엇이 언제 바뀌는지 확인한다',
  related: ['k8s-configmap-secret', 'k8s-rolling-update', 'k8s-apply-to-pod'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'kubectl 1.36 이상',
      '실습 폴더 ~/k8s-lab/13-configmap-secret',
    ],
    cleanup: [
      'kubectl delete deployment app --ignore-not-found',
      'kubectl delete configmap app-config app-files app-locked --ignore-not-found',
      'kubectl delete secret db-secret --ignore-not-found',
    ],
  },
  intro: {
    problem: '접속 주소나 로그 수준 같은 설정을 이미지에 구워 넣으면, 환경이 바뀔 때마다 이미지를 다시 빌드해야 한다. 비밀번호를 이미지나 Git에 넣으면 그대로 새어 나간다.',
    why: [
      'ConfigMap은 설정 값을, Secret은 비밀 값을 담는 오브젝트다. 파드는 이를 환경 변수나 볼륨의 파일로 받는다. 같은 이미지를 dev와 prod에서 설정만 바꿔 쓸 수 있다.',
      '받는 방식에 따라 값이 바뀌는 시점이 다르다. 볼륨의 파일은 kubelet이 잠시 뒤 갱신하지만, 환경 변수는 컨테이너가 시작할 때 한 번 정해진다.',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0)과 busybox:1.38 이미지로 실습한다.',
    ],
    goals: [
      '--from-literal과 --from-file로 ConfigMap을 만든다',
      'envFrom과 configMap 볼륨으로 파드에 넣는다',
      '값을 바꾸면 파일은 바뀌고 환경 변수는 재시작 뒤에 바뀐다',
      'Secret은 base64로 적혀 있을 뿐 암호화가 아니다',
      'immutable로 실수로 바꾸는 것을 막는다',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드', kind: 'node', x: 630, y: 430, w: 660, h: 280, sublabel: 'lab-worker' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 370, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 650, y: 90, w: 240, sublabel: '오브젝트 저장', items: [] },
    { id: 'cm', label: 'ConfigMap', kind: 'config', x: 140, y: 300, w: 200, sublabel: 'app-config', status: 'hidden', items: [] },
    { id: 'secret', label: 'Secret', kind: 'config', x: 140, y: 470, w: 200, sublabel: 'db-secret', status: 'hidden', items: [] },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 440, y: 400, w: 180, sublabel: 'lab-worker' },
    { id: 'pod', label: '파드 app', kind: 'pod', x: 760, y: 440, w: 260, sublabel: 'busybox:1.38', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'kubelet-api', from: 'kubelet', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'cm-kubelet', from: 'cm', to: 'kubelet', dashed: true, hidden: true },
    { id: 'secret-kubelet', from: 'secret', to: 'kubelet', dashed: true, hidden: true },
    { id: 'kubelet-pod', from: 'kubelet', to: 'pod', hidden: true },
  ],
  steps: [
    {
      id: 'create',
      title: 'ConfigMap 만들기',
      detail: [
        'ConfigMap은 키와 값의 묶음이다. --from-literal은 값을 명령줄에서 바로 넣고, --from-file은 파일 이름을 키로, 파일 내용을 값으로 넣는다.',
        '만든 ConfigMap은 API 서버를 거쳐 etcd에 저장된다. 아직 아무 파드도 쓰지 않는다. kube-root-ca.crt는 모든 네임스페이스에 자동으로 생기는 ConfigMap이다.',
      ],
      lab: {
        files: [{ path: 'greeting.txt', lang: 'text', content: 'hello\n' }],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/13-configmap-secret && cd ~/k8s-lab/13-configmap-secret', note: '실습 폴더로 이동하고 greeting.txt를 만든다' },
          { cmd: 'kubectl create configmap app-config --from-literal=APP_MODE=dev --from-literal=LOG_LEVEL=info --save-config', output: 'configmap/app-config created' },
          { cmd: 'kubectl create configmap app-files --from-file=greeting.txt --save-config', output: 'configmap/app-files created' },
          { cmd: 'kubectl get configmap', output: 'NAME               DATA   AGE\napp-config         2      10s\napp-files          1      5s\nkube-root-ca.crt   1      2d' },
          { cmd: "kubectl get configmap app-config -o jsonpath='{.data}'", output: '{"APP_MODE":"dev","LOG_LEVEL":"info"}' },
        ],
        check: 'app-config의 DATA가 2, app-files의 DATA가 1이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'ConfigMap ×2', description: 'app-config(값 2개)와 app-files(greeting.txt)를 보낸다' },
        {
          id: 'e2',
          time: '0.02s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '저장',
          description: '두 ConfigMap이 etcd에 저장된다',
          apply: { nodes: { etcd: { items: [{ id: 'c1', label: 'cm/app-config', tone: 'new' }, { id: 'c2', label: 'cm/app-files', tone: 'new' }] }, cm: { status: 'idle', items: [{ id: 'm', label: 'APP_MODE=dev' }] } } },
        },
        { id: 'e3', time: '0.03s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'created', description: '아직 이 값을 쓰는 파드는 없다' },
      ],
    },
    {
      id: 'inject',
      title: '환경 변수와 파일로 넣기',
      detail: [
        'envFrom은 ConfigMap의 키를 모두 환경 변수로 넣는다. configMap 볼륨은 키마다 파일 하나를 만들어 mountPath 아래에 둔다. 그래서 /etc/app/greeting.txt가 생긴다.',
        'kubelet은 파드를 띄우기 전에 API 서버에서 ConfigMap을 읽어 환경 변수를 정하고 볼륨 파일을 쓴다. 참조한 ConfigMap이 없으면 컨테이너가 CreateContainerConfigError로 시작하지 못한다.',
      ],
      lab: {
        files: [{ path: 'app.yaml', lang: 'yaml', content: APP_YAML }],
        commands: [
          { cmd: 'kubectl apply -f app.yaml', output: 'deployment.apps/app created' },
          { cmd: 'kubectl rollout status deployment/app', output: 'deployment "app" successfully rolled out' },
          { cmd: 'kubectl logs deployment/app --tail=2', note: '5초마다 한 줄씩 찍는다', output: '10:15:03 mode=dev greeting=hello\n10:15:08 mode=dev greeting=hello' },
        ],
        check: '로그에 mode=dev greeting=hello가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply app', description: 'ConfigMap을 참조하는 Deployment app을 만든다' },
        { id: 'e2', time: '1.0s', from: 'apiserver', to: 'kubelet', kind: 'control', label: '새 파드', description: '스케줄러가 lab-worker에 배정한 파드를 kubelet이 watch로 받는다' },
        { id: 'e3', time: '1.1s', from: 'cm', to: 'kubelet', kind: 'data', label: 'ConfigMap 읽기', description: 'kubelet이 app-config와 app-files를 읽는다', apply: { edges: { 'cm-kubelet': { hidden: false } } } },
        {
          id: 'e4',
          time: '2.0s',
          from: 'kubelet',
          to: 'pod',
          kind: 'control',
          label: '컨테이너 시작',
          description: '환경 변수 APP_MODE와 파일 /etc/app/greeting.txt를 넣고 컨테이너를 띄운다',
          apply: {
            nodes: { pod: { status: 'running', items: [{ id: 'env', label: 'env mode=dev' }, { id: 'file', label: 'file hello' }] } },
            edges: { 'kubelet-pod': { hidden: false } },
          },
        },
      ],
    },
    {
      id: 'update',
      title: '값을 바꾸면 무엇이 바뀌나',
      detail: [
        'ConfigMap 두 개를 새 값으로 덮어쓴다. kubectl create --dry-run=client -o yaml로 매니페스트를 만들어 kubectl apply에 넘기면 기존 ConfigMap을 고칠 수 있다.',
        '볼륨의 파일은 kubelet이 주기적으로 ConfigMap을 다시 읽어 바꾼다. 보통 1분 안팎 걸린다. subPath로 마운트한 파일은 갱신되지 않는다. 환경 변수는 컨테이너가 시작할 때 정해져서 그대로다.',
        '환경 변수까지 바꾸려면 kubectl rollout restart로 파드를 새로 만든다. 파드 템플릿에 재시작 시각 annotation이 붙어 롤링 업데이트가 일어난다.',
      ],
      note: '앱이 파일을 시작할 때 한 번만 읽는다면, 파일이 바뀌어도 앱의 동작은 그대로다. 파일 변경을 다시 읽는 앱인지 확인한다.',
      lab: {
        files: [{ path: 'greeting.txt', lang: 'text', content: 'hi\n' }],
        commands: [
          {
            cmd: 'kubectl create configmap app-config --from-literal=APP_MODE=prod --from-literal=LOG_LEVEL=info --dry-run=client -o yaml | kubectl apply -f -\nkubectl create configmap app-files --from-file=greeting.txt --dry-run=client -o yaml | kubectl apply -f -',
            note: 'greeting.txt 내용을 hi로 바꾼 뒤 실행한다',
            output: 'configmap/app-config configured\nconfigmap/app-files configured',
          },
          { cmd: 'kubectl logs deployment/app --tail=1', note: '1–2분 기다린 뒤 본다. 파일만 바뀌었다', output: '10:17:40 mode=dev greeting=hi' },
          { cmd: 'kubectl rollout restart deployment/app && kubectl rollout status deployment/app', output: 'deployment.apps/app restarted\ndeployment "app" successfully rolled out' },
          { cmd: 'kubectl logs deployment/app --tail=1', output: '10:18:25 mode=prod greeting=hi' },
        ],
        check: '재시작 전에는 mode=dev greeting=hi, 재시작 뒤에는 mode=prod greeting=hi면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply ×2', description: 'APP_MODE=prod와 greeting hi로 두 ConfigMap을 고친다', apply: { nodes: { cm: { items: [{ id: 'm', label: 'APP_MODE=prod', tone: 'new' }] } } } },
        {
          id: 'e2',
          time: '60s',
          from: 'cm',
          to: 'kubelet',
          kind: 'data',
          label: '주기 동기화',
          description: 'kubelet이 바뀐 app-files를 읽어 볼륨의 파일을 바꾼다',
          apply: { nodes: { pod: { items: [{ id: 'env', label: 'env mode=dev', tone: 'warn' }, { id: 'file', label: 'file hi', tone: 'new' }] } } },
        },
        { id: 'e3', time: '60s', from: 'pod', to: 'pod', kind: 'control', label: 'env는 그대로', description: '환경 변수는 시작할 때 정해져서 여전히 mode=dev다' },
        { id: 'e4', time: '90s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'rollout restart', description: '파드 템플릿에 재시작 annotation을 붙여 새 파드를 만들게 한다' },
        {
          id: 'e5',
          time: '95s',
          from: 'kubelet',
          to: 'pod',
          kind: 'control',
          label: '새 파드',
          description: '새 파드는 시작할 때 APP_MODE=prod를 받는다. 옛 파드는 종료된다',
          apply: { nodes: { pod: { items: [{ id: 'env', label: 'env mode=prod', tone: 'committed' }, { id: 'file', label: 'file hi' }] } } },
        },
      ],
    },
    {
      id: 'secret',
      title: 'Secret은 암호화가 아니다',
      detail: [
        'Secret은 ConfigMap과 거의 같은 방식으로 파드에 들어간다. 차이는 data 값이 base64로 적힌다는 점과, kubelet이 Secret 볼륨을 노드 디스크가 아닌 메모리(tmpfs)에 둔다는 점이다.',
        'base64는 인코딩일 뿐이라 누구나 바로 되돌린다. 기본 설정에서는 etcd에도 암호화 없이 저장된다. 그래서 Secret을 읽는 권한을 RBAC로 좁히고, 운영에서는 etcd 저장 암호화(EncryptionConfiguration)나 외부 비밀 저장소를 함께 쓴다.',
        'kubectl set env --from=secret/db-secret은 Secret의 키를 secretKeyRef 환경 변수로 Deployment에 넣는다. 파드 템플릿이 바뀌므로 새 파드가 뜬다.',
      ],
      lab: {
        commands: [
          { cmd: "kubectl create secret generic db-secret --from-literal=DB_PASSWORD='s3cr3t!'", output: 'secret/db-secret created' },
          { cmd: "kubectl get secret db-secret -o jsonpath='{.data.DB_PASSWORD}'", note: 'base64로 적혀 있다', output: 'czNjcjN0IQ==' },
          { cmd: "kubectl get secret db-secret -o jsonpath='{.data.DB_PASSWORD}' | base64 -d", note: '권한만 있으면 바로 원래 값이 나온다', output: 's3cr3t!' },
          { cmd: 'kubectl set env deployment/app --from=secret/db-secret && kubectl rollout status deployment/app', output: 'deployment.apps/app env updated\ndeployment "app" successfully rolled out' },
          { cmd: 'kubectl exec deployment/app -- printenv DB_PASSWORD', output: 's3cr3t!' },
        ],
        check: 'base64 -d 결과와 파드 안의 DB_PASSWORD가 둘 다 s3cr3t!이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Secret', description: 'DB_PASSWORD를 담은 Secret db-secret을 만든다' },
        {
          id: 'e2',
          time: '0.02s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '저장',
          description: '기본 설정에서는 암호화 없이 etcd에 저장된다',
          apply: { nodes: { secret: { status: 'idle', items: [{ id: 'p', label: 'czNjcjN0IQ==', tone: 'warn' }] }, etcd: { items: [{ id: 'c1', label: 'cm/app-config' }, { id: 'c2', label: 'cm/app-files' }, { id: 's', label: 'secret/db-secret', tone: 'warn' }] } } },
        },
        { id: 'e3', time: '1.0s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'base64 값', description: 'get secret은 base64 값을 돌려주고, base64 -d로 바로 되돌린다' },
        { id: 'e4', time: '2.0s', from: 'secret', to: 'kubelet', kind: 'data', label: 'secretKeyRef', description: 'set env로 바뀐 새 파드를 띄울 때 kubelet이 Secret을 읽는다', apply: { edges: { 'secret-kubelet': { hidden: false } } } },
        {
          id: 'e5',
          time: '4.0s',
          from: 'kubelet',
          to: 'pod',
          kind: 'control',
          label: '새 파드',
          description: '새 파드의 환경 변수 DB_PASSWORD에 평문 값이 들어간다',
          apply: { nodes: { pod: { items: [{ id: 'env', label: 'env mode=prod' }, { id: 'file', label: 'file hi' }, { id: 'pw', label: 'DB_PASSWORD', tone: 'warn' }] } } },
        },
      ],
    },
    {
      id: 'immutable',
      title: 'immutable로 잠그기',
      detail: [
        'immutable: true인 ConfigMap과 Secret은 data를 바꿀 수 없다. 실수로 운영 설정을 덮어쓰는 일을 막고, kubelet이 그 오브젝트를 계속 감시하지 않아도 되어 API 서버 부하도 준다.',
        '값을 바꾸려면 새 이름(app-locked-v2)으로 만들고 Deployment가 그 이름을 가리키게 바꾼다. 파드 템플릿이 바뀌므로 롤링 업데이트로 새 값이 퍼진다.',
      ],
      lab: {
        files: [{ path: 'locked.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: app-locked\ndata:\n  APP_MODE: prod\nimmutable: true\n' }],
        commands: [
          { cmd: 'kubectl apply -f locked.yaml', output: 'configmap/app-locked created' },
          {
            cmd: 'kubectl create configmap app-locked --from-literal=APP_MODE=dev --dry-run=client -o yaml | kubectl apply -f -',
            note: '잠긴 ConfigMap을 바꾸려 하면 거절된다',
            output: 'The ConfigMap "app-locked" is invalid: data: Forbidden: field is immutable when `immutable` is set',
          },
        ],
        check: 'Forbidden: field is immutable 오류가 나면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'immutable: true', description: '잠긴 ConfigMap app-locked를 만든다', apply: { nodes: { cm: { sublabel: 'app-locked', items: [{ id: 'm', label: 'APP_MODE=prod' }, { id: 'lock', label: 'immutable', tone: 'committed' }] } } } },
        { id: 'e2', time: '1.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'APP_MODE=dev', description: 'data를 바꾸는 apply를 보낸다' },
        { id: 'e3', time: '1.0s', from: 'apiserver', to: 'kubectl', kind: 'error', label: 'Forbidden', description: 'API 서버가 검증 단계에서 거절한다. etcd의 값은 그대로다' },
      ],
    },
  ],
  summary: {
    points: [
      'ConfigMap은 설정, Secret은 비밀 값을 담고, 파드는 환경 변수나 볼륨 파일로 받는다.',
      '볼륨 파일은 kubelet이 주기적으로 갱신하지만(subPath 제외), 환경 변수는 컨테이너가 다시 시작해야 바뀐다.',
      '환경 변수를 바꾸려면 kubectl rollout restart로 파드를 새로 만든다.',
      'Secret의 base64는 암호화가 아니다. RBAC로 읽기 권한을 좁히고 etcd 저장 암호화를 켠다.',
      'immutable: true면 data를 바꿀 수 없고, 새 이름으로 만들어 교체한다.',
    ],
    commands: [
      'kubectl create configmap <name> --from-literal=KEY=VALUE --from-file=<file>',
      'kubectl create secret generic <name> --from-literal=KEY=VALUE',
      "kubectl get secret <name> -o jsonpath='{.data.KEY}' | base64 -d",
      'kubectl rollout restart deployment/<name>',
    ],
  },
}

export default lesson
