import type { Lesson } from '../types'

const POD = `apiVersion: v1
kind: Pod
metadata:
  name: demo
  labels:
    app: demo
spec:
  containers:
    - name: nginx
      image: nginx:1.30
      ports:
        - containerPort: 80
`

const lesson: Lesson = {
  id: 'lab-03-kubectl-basics',
  category: 'lab',
  order: 3,
  section: '강의 소개',
  title: '자주 쓰는 kubectl 명령',
  subtitle: 'get, describe, logs, exec, apply, delete, explain과 -o yaml, 컨텍스트 전환을 파드 하나로 익히는 실습',
  related: ['k8s-apply-to-pod', 'k8s-why'],
  lab: {
    prerequisites: [
      '05장에서 켠 Docker Desktop 쿠버네티스 (docker-desktop 컨텍스트). 아직이면 05장을 먼저 마치고 돌아온다',
      'kubectl (Docker Desktop이 /usr/local/bin/kubectl에 넣어 준다)',
    ],
    cleanup: ['kubectl delete -f ~/k8s-lab/03-kubectl-basics/pod.yaml --ignore-not-found'],
  },
  intro: {
    problem: 'kubectl에는 명령이 수십 개 있다. 무엇부터 익혀야 할지 모르면 매번 검색하고, 파드가 왜 안 뜨는지 볼 방법을 몰라 같은 명령만 반복한다.',
    why: [
      '실습의 대부분은 명령 여덟 개로 한다. 만들고(apply), 보고(get, describe), 들여다보고(logs, exec), 지우고(delete), 모르는 필드는 묻는다(explain). 여기에 어느 클러스터에 보낼지 정하는 컨텍스트 전환을 더한다.',
      'kubectl 명령은 모두 API 서버로 가는 HTTPS 요청이다. get과 describe는 etcd에 저장된 오브젝트를 읽고, logs와 exec는 API 서버가 그 파드가 있는 노드의 kubelet으로 이어 준다.',
      '이 장은 Docker Desktop 4.103.0의 docker-desktop 클러스터와 nginx:1.30 이미지로 실습한다.',
    ],
    goals: [
      'kubectl 동사 리소스 이름 플래그 형식과 explain을 익힌다',
      'apply로 파드를 만들고 get을 -o wide, -o yaml로 본다',
      'describe의 Events로 파드에 무슨 일이 있었는지 읽는다',
      'logs와 exec가 kubelet까지 가는 길을 본다',
      '컨텍스트와 기본 네임스페이스를 바꾼다',
    ],
  },
  nodes: [
    { id: 'kubeconfig', label: '~/.kube/config', kind: 'file', x: 130, y: 100, w: 220, sublabel: 'docker-desktop' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 130, y: 310, w: 220, sublabel: '내 터미널' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 450, y: 310, w: 220 },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 450, y: 500, w: 220, sublabel: '오브젝트 저장' },
    { id: 'scheduler', label: 'kube-scheduler', kind: 'scheduler', x: 450, y: 100, w: 220 },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 780, y: 160, w: 240, sublabel: 'docker-desktop 노드' },
    { id: 'pod', label: 'demo', kind: 'pod', x: 780, y: 420, w: 240, h: 120, sublabel: 'nginx:1.30', status: 'removed', items: [] },
  ],
  edges: [
    { id: 'kubeconfig-kubectl', from: 'kubeconfig', to: 'kubectl', dashed: true },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'api-scheduler', from: 'apiserver', to: 'scheduler' },
    { id: 'api-kubelet', from: 'apiserver', to: 'kubelet' },
    { id: 'kubelet-pod', from: 'kubelet', to: 'pod' },
  ],
  steps: [
    {
      id: 'grammar',
      title: '명령 형식과 explain',
      detail: [
        'kubectl 명령은 kubectl 동사 리소스 이름 플래그 순서다. kubectl get pod demo -o wide에서 get이 동사, pod가 리소스, demo가 이름이다.',
        '리소스에는 짧은 이름이 있다. pods는 po, services는 svc, deployments는 deploy다. api-resources가 전체 목록과 API 그룹을 보여 준다.',
        'explain은 매니페스트에 쓸 수 있는 필드와 설명을 API 서버의 스키마에서 가져온다. YAML을 쓰다 필드 이름이 헷갈리면 문서보다 먼저 explain을 본다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl api-resources | grep -E "^(pods|services|deployments|configmaps) "',
            note: '자주 쓰는 리소스의 짧은 이름과 API 버전을 본다',
            output:
              'configmaps                          cm           v1                                true         ConfigMap\npods                                po           v1                                true         Pod\nservices                            svc          v1                                true         Service\ndeployments                         deploy       apps/v1                           true         Deployment',
          },
          {
            cmd: 'kubectl explain pod.spec.containers.image',
            note: '파드의 containers[].image 필드 설명을 본다',
            output:
              'KIND:       Pod\nVERSION:    v1\n\nFIELD: image <string>\n\n\nDESCRIPTION:\n    Container image name. More info:\n    https://kubernetes.io/docs/concepts/containers/images This field is optional\n    to allow higher level config management to default or override container\n    images in workload controllers like Deployments and StatefulSets.',
          },
        ],
        check: 'pods의 짧은 이름이 po, deployments의 API 버전이 apps/v1이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubeconfig',
          to: 'kubectl',
          kind: 'data',
          label: '컨텍스트',
          description: 'kubectl이 kubeconfig에서 현재 컨텍스트의 API 서버 주소와 인증서를 읽는다',
          apply: { nodes: { kubectl: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '0.1s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'GET /openapi',
          description: 'api-resources와 explain은 API 서버의 디스커버리와 스키마 정보를 읽는다',
          apply: { nodes: { apiserver: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '0.2s',
          from: 'apiserver',
          to: 'kubectl',
          kind: 'response',
          label: '스키마',
          description: '필드 이름, 타입, 설명이 돌아온다',
          apply: { nodes: { kubectl: { status: 'idle' }, apiserver: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'apply-get',
      title: 'apply로 만들고 get으로 보기',
      detail: [
        'apply는 파일에 적은 원하는 상태를 API 서버에 보낸다. 없으면 만들고(created), 있으면 바뀐 부분만 고친다(configured).',
        'get은 etcd에 저장된 오브젝트를 표로 보여 준다. -o wide는 IP와 노드를 더하고, -o yaml은 저장된 전체 내용을 보여 준다. -o yaml에는 내가 쓰지 않은 status와 기본값까지 들어 있다.',
        '-A는 모든 네임스페이스, -l은 라벨 선택, -w는 변화를 계속 지켜보는 옵션이다.',
      ],
      lab: {
        files: [{ path: 'pod.yaml', lang: 'yaml', content: POD }],
        commands: [
          {
            cmd: 'mkdir -p ~/k8s-lab/03-kubectl-basics && cd ~/k8s-lab/03-kubectl-basics',
            note: '이 장의 폴더로 가서 위 pod.yaml을 저장한다',
          },
          { cmd: 'kubectl apply -f pod.yaml', note: '파드 demo를 만든다', output: 'pod/demo created' },
          {
            cmd: 'kubectl get pods -o wide',
            note: '상태, IP, 노드를 본다. IP는 환경마다 다르다',
            output:
              'NAME   READY   STATUS    RESTARTS   AGE   IP          NODE             NOMINATED NODE   READINESS GATES\ndemo   1/1     Running   0          12s   10.1.0.12   docker-desktop   <none>           <none>',
          },
          {
            cmd: 'kubectl get pod demo -o yaml | head -n 12',
            note: '저장된 오브젝트의 앞부분을 YAML로 본다',
            output:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  annotations:\n    kubectl.kubernetes.io/last-applied-configuration: |\n      {"apiVersion":"v1","kind":"Pod","metadata":{"annotations":{},"labels":{"app":"demo"},"name":"demo","namespace":"default"},"spec":{"containers":[{"image":"nginx:1.30","name":"nginx","ports":[{"containerPort":80}]}]}}\n  creationTimestamp: "2026-12-18T05:12:44Z"\n  generation: 1\n  labels:\n    app: demo\n  name: demo\n  namespace: default',
          },
        ],
        check: 'STATUS가 Running이고 NODE가 docker-desktop이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'apply',
          description: 'pod.yaml을 보내고, API 서버가 검증한다',
          apply: { nodes: { kubectl: { status: 'active' }, apiserver: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '0.1s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '저장',
          description: 'nodeName이 빈 파드 demo가 etcd에 저장된다',
          apply: { nodes: { pod: { status: 'stopped', items: [{ id: 's', label: 'Pending', tone: 'new' }] } } },
        },
        { id: 'e3', time: '0.2s', from: 'scheduler', to: 'apiserver', kind: 'control', label: 'bind', description: '스케줄러가 파드를 docker-desktop 노드에 배정한다' },
        {
          id: 'e4',
          time: '0.3s',
          from: 'apiserver',
          to: 'kubelet',
          kind: 'data',
          label: '배정 알림',
          description: 'kubelet이 watch로 자기 노드에 배정된 파드를 받는다',
          apply: { nodes: { kubelet: { status: 'active' } } },
        },
        {
          id: 'e5',
          time: '5s',
          from: 'kubelet',
          to: 'pod',
          kind: 'command',
          label: '컨테이너 시작',
          description: '이미지를 받고 nginx 컨테이너를 띄운다',
          apply: {
            nodes: {
              kubectl: { status: 'idle' },
              apiserver: { status: 'idle' },
              kubelet: { status: 'idle' },
              pod: { status: 'running', items: [{ id: 's', label: 'Running · 10.1.0.12' }] },
            },
          },
        },
        { id: 'e6', time: '12s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get pods', description: 'get은 etcd에 저장된 파드 목록을 읽어 표로 그린다' },
      ],
    },
    {
      id: 'describe',
      title: 'describe와 Events',
      detail: [
        'describe는 오브젝트 하나를 사람이 읽기 좋게 풀어 보여 준다. 맨 아래 Events가 가장 쓸모 있다. 스케줄링, 이미지 받기, 컨테이너 생성과 시작이 시간순으로 남는다.',
        '파드가 Pending이나 ImagePullBackOff에 머물면 먼저 describe의 Events를 본다. 이유가 대부분 거기 적혀 있다. 이벤트는 기본 1시간만 보관된다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl describe pod demo | tail -n 8',
            note: 'describe 출력의 마지막 Events 부분을 본다',
            output:
              'Events:\n  Type    Reason     Age   From               Message\n  ----    ------     ----  ----               -------\n  Normal  Scheduled  40s   default-scheduler  Successfully assigned default/demo to docker-desktop\n  Normal  Pulling    40s   kubelet            Pulling image "nginx:1.30"\n  Normal  Pulled     35s   kubelet            Successfully pulled image "nginx:1.30" in 4.8s (4.8s including waiting). Image size: 59775392 bytes.\n  Normal  Created    35s   kubelet            Container created\n  Normal  Started    35s   kubelet            Container started',
          },
          {
            cmd: 'kubectl get events --sort-by=.metadata.creationTimestamp',
            note: '현재 네임스페이스의 이벤트를 시간순으로 본다',
          },
        ],
        check: 'Scheduled, Pulled, Created, Started가 차례로 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'describe',
          description: '파드 demo와 그 파드에 관한 Event 오브젝트를 함께 읽는다',
          apply: { nodes: { kubectl: { status: 'active' } } },
        },
        { id: 'e2', time: '0s', from: 'etcd', to: 'apiserver', kind: 'data', label: 'Pod + Events', description: '스케줄러와 kubelet이 남긴 이벤트가 저장돼 있다' },
        {
          id: 'e3',
          time: '0.1s',
          from: 'apiserver',
          to: 'kubectl',
          kind: 'response',
          label: 'Events',
          description: 'Scheduled부터 Started까지 시간순으로 돌아온다',
          apply: { nodes: { kubectl: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'logs-exec',
      title: 'logs와 exec',
      detail: [
        'logs와 exec는 etcd를 읽지 않는다. API 서버가 파드가 있는 노드의 kubelet에 연결을 이어 주고, kubelet이 컨테이너 런타임에서 로그를 읽거나 컨테이너 안에서 명령을 실행한다.',
        'logs -f는 로그를 계속 따라가고, --previous는 재시작 전 컨테이너의 로그를 본다. 컨테이너가 여럿이면 -c로 고른다.',
        'exec 뒤의 -- 다음이 컨테이너 안에서 실행할 명령이다. -it를 붙이면 셸에 들어가 직접 명령을 친다. 나올 때는 exit다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl logs demo --tail=3',
            note: 'nginx 컨테이너 로그의 마지막 세 줄을 본다',
            output:
              '/docker-entrypoint.sh: Launching /docker-entrypoint.d/30-tune-worker-processes.sh\n/docker-entrypoint.sh: Configuration complete; ready for start up\n2026/12/18 05:12:49 [notice] 1#1: start worker processes',
          },
          { cmd: 'kubectl exec demo -- nginx -v', note: '컨테이너 안에서 명령 하나를 실행한다. 패치 번호는 받은 이미지에 따라 다르다', output: 'nginx version: nginx/1.30.9' },
          { cmd: 'kubectl exec -it demo -- sh', note: '컨테이너 안 셸에 들어간다. hostname을 쳐 보고 exit로 나온다' },
        ],
        check: 'nginx version이 출력되고, 셸에서 hostname이 demo로 나오면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'logs',
          description: 'API 서버에 파드 demo의 로그를 요청한다',
          apply: { nodes: { kubectl: { status: 'active' }, apiserver: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '0s',
          from: 'apiserver',
          to: 'kubelet',
          kind: 'request',
          label: '연결 중계',
          description: 'API 서버가 docker-desktop 노드의 kubelet에 연결을 이어 준다',
          apply: { nodes: { kubelet: { status: 'active' } } },
        },
        { id: 'e3', time: '0.1s', from: 'kubelet', to: 'pod', kind: 'command', label: 'exec nginx -v', description: 'kubelet이 컨테이너 런타임을 통해 컨테이너 안에서 명령을 실행한다' },
        {
          id: 'e4',
          time: '0.2s',
          from: 'pod',
          to: 'kubectl',
          kind: 'response',
          label: '출력',
          description: '로그와 명령 출력이 같은 길을 거꾸로 돌아온다',
          apply: { nodes: { kubectl: { status: 'idle' }, apiserver: { status: 'idle' }, kubelet: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'change-delete',
      title: '다시 apply하고 delete',
      detail: [
        '파일을 고치지 않고 다시 apply하면 unchanged다. 라벨처럼 바꿀 수 있는 필드를 고치고 apply하면 configured가 나온다. 파드의 이미지 외 대부분의 spec은 만든 뒤 바꿀 수 없어서, 바꾸려면 지우고 다시 만든다.',
        'delete -f는 파일에 적힌 오브젝트를 지운다. API 서버가 삭제를 기록하면 kubelet이 컨테이너에 SIGTERM을 보내 정리하고, 파드 오브젝트가 사라진다. 파드를 직접 만들었으므로 다시 생기지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl apply -f pod.yaml', note: '그대로 다시 적용한다', output: 'pod/demo unchanged' },
          {
            cmd: 'kubectl label pod demo tier=web\nkubectl get pod demo --show-labels',
            note: '명령으로 라벨을 붙이고 확인한다',
            output: 'pod/demo labeled\nNAME   READY   STATUS    RESTARTS   AGE   LABELS\ndemo   1/1     Running   0          3m    app=demo,tier=web',
          },
          { cmd: 'kubectl delete -f pod.yaml', note: '파일에 적힌 파드를 지운다', output: 'pod "demo" deleted from default namespace' },
        ],
        check: 'kubectl get pods가 No resources found in default namespace.를 출력하면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'delete',
          description: '파드 demo의 삭제를 요청하고 etcd에 삭제 시각이 기록된다',
          apply: { nodes: { kubectl: { status: 'active' }, pod: { items: [{ id: 's', label: 'Terminating', tone: 'expired' }] } } },
        },
        {
          id: 'e2',
          time: '0.1s',
          from: 'kubelet',
          to: 'pod',
          kind: 'control',
          label: 'SIGTERM',
          description: 'kubelet이 nginx에 SIGTERM을 보내고 컨테이너를 정리한다',
          apply: { nodes: { kubelet: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '1s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '삭제',
          description: '정리가 끝나면 파드 오브젝트가 etcd에서 사라진다',
          apply: { nodes: { kubectl: { status: 'idle' }, kubelet: { status: 'idle' }, pod: { status: 'removed', items: [] } } },
        },
      ],
    },
    {
      id: 'context',
      title: '컨텍스트와 기본 네임스페이스',
      detail: [
        '컨텍스트는 클러스터, 사용자, 기본 네임스페이스의 묶음이다. use-context로 바꾸면 그 뒤 모든 명령이 그 클러스터로 간다. 11장에서 kind-lab이 생기면 이 명령으로 오간다.',
        'set-context --current --namespace는 현재 컨텍스트의 기본 네임스페이스를 바꾼다. 매번 -n을 붙이지 않아도 된다. 끝나면 default로 되돌린다.',
        '자주 치는 명령이므로 alias k=kubectl과 자동 완성을 ~/.zshrc에 넣어 두면 편하다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl config current-context', note: '현재 컨텍스트를 본다', output: 'docker-desktop' },
          {
            cmd: 'kubectl config set-context --current --namespace=kube-system\nkubectl get pods | head -n 3',
            note: '기본 네임스페이스를 kube-system으로 바꾸고 -n 없이 조회한다. 파드 이름 뒤쪽은 환경마다 다르다',
            output:
              'Context "docker-desktop" modified.\nNAME                                     READY   STATUS    RESTARTS   AGE\ncoredns-6f6b679f8f-7qjwz                 1/1     Running   0          2h\ncoredns-6f6b679f8f-zx8mh                 1/1     Running   0          2h',
          },
          { cmd: 'kubectl config set-context --current --namespace=default', note: '기본 네임스페이스를 되돌린다', output: 'Context "docker-desktop" modified.' },
          {
            cmd: "echo 'alias k=kubectl' >> ~/.zshrc\necho 'source <(kubectl completion zsh)' >> ~/.zshrc\nsource ~/.zshrc",
            note: 'zsh에 별칭과 자동 완성을 등록한다. 이미 compinit을 쓰는 설정이면 그대로 동작한다',
          },
        ],
        check: 'k get nodes가 kubectl get nodes와 같은 결과를 내면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'kubeconfig',
          kind: 'command',
          label: 'set-context',
          description: '현재 컨텍스트의 namespace 필드를 kube-system으로 적는다',
          apply: { nodes: { kubeconfig: { status: 'active', sublabel: 'ns kube-system' } } },
        },
        {
          id: 'e2',
          time: '1s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'get pods',
          description: '-n 없이도 kube-system의 파드 목록을 요청한다',
          apply: { nodes: { kubeconfig: { status: 'idle' } } },
        },
        {
          id: 'e3',
          time: '5s',
          from: 'kubectl',
          to: 'kubeconfig',
          kind: 'command',
          label: 'default로',
          description: '기본 네임스페이스를 default로 되돌린다',
          apply: { nodes: { kubeconfig: { sublabel: 'docker-desktop' } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'kubectl 명령은 동사 리소스 이름 플래그 순서이고, 모두 API 서버로 가는 요청이다.',
      'get과 describe는 etcd에 저장된 오브젝트를 읽는다. 문제가 생기면 describe의 Events부터 본다.',
      'logs와 exec는 API 서버가 노드의 kubelet으로 연결을 이어 준다.',
      'apply는 created, configured, unchanged로 결과를 알려 주고, delete -f는 파일에 적힌 것을 지운다.',
      '컨텍스트가 명령이 갈 클러스터를, set-context --current --namespace가 기본 네임스페이스를 정한다.',
    ],
    commands: [
      'kubectl explain pod.spec.containers',
      'kubectl get pods -o wide',
      'kubectl describe pod demo',
      'kubectl logs demo -f',
      'kubectl exec -it demo -- sh',
      'kubectl config use-context docker-desktop',
    ],
  },
}

export default lesson
