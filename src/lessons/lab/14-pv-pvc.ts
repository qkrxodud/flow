import type { Lesson } from '../types'

const PV_NAME = 'pvc-3f1c2a9e-8b7d-4c1e-9a0f-2d6e5b4c3a21'

const WRITER_YAML = `apiVersion: v1
kind: Pod
metadata:
  name: writer
spec:
  containers:
  - name: writer
    image: busybox:1.38
    command: ["sh", "-c"]
    args:
    - echo "saved at $(date +%T) by $(hostname)" >> /data/log.txt; sleep 3600
    volumeMounts:
    - name: data
      mountPath: /data
  volumes:
  - name: data
    persistentVolumeClaim:
      claimName: data
`

const lesson: Lesson = {
  id: 'lab-14-pv-pvc',
  category: 'lab',
  order: 14,
  section: 'Part2. 서비스 관리 패턴',
  title: 'PV와 PVC',
  subtitle: 'kind 기본 StorageClass로 PVC를 동적으로 프로비저닝하고, 파드가 지워져도 데이터가 남는지와 노드에 묶이는 이유를 확인한다',
  related: ['k8s-pv-pvc', 'k8s-scheduling', 'docker-volume'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'kubectl 1.36 이상, docker CLI (노드 컨테이너 안을 들여다볼 때)',
      '실습 폴더 ~/k8s-lab/14-pv-pvc',
    ],
    cleanup: ['kubectl delete pod writer --ignore-not-found', 'kubectl delete pvc data --ignore-not-found', 'kubectl uncordon lab-worker lab-worker2'],
  },
  intro: {
    problem: '컨테이너 안에 쓴 파일은 파드가 지워지면 함께 사라진다. 데이터베이스처럼 상태를 가진 앱은 파드가 다시 떠도 같은 데이터를 봐야 한다.',
    why: [
      'PersistentVolumeClaim(PVC)은 "1Gi, 한 노드에서 읽고 쓰기"처럼 필요한 저장 공간을 요청하는 오브젝트다. PersistentVolume(PV)은 실제 디스크를 나타낸다. 파드는 PVC만 알고, 디스크가 어디 있는지는 몰라도 된다.',
      'StorageClass가 있으면 PVC를 보고 프로비저너가 PV를 자동으로 만든다(동적 프로비저닝). kind는 rancher.io/local-path 프로비저너와 기본 StorageClass standard를 함께 설치한다. 디스크는 노드 컨테이너 안의 디렉터리다.',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0, kind가 넣은 local-path-provisioner)과 busybox:1.38 이미지로 실습한다.',
    ],
    goals: [
      'kind의 기본 StorageClass standard를 확인한다',
      'WaitForFirstConsumer라 PVC가 파드가 생길 때까지 Pending이다',
      '프로비저너가 PV를 만들고 PVC가 Bound가 된다',
      '파드를 지웠다 다시 띄워도 데이터가 남는다',
      'local-path PV는 한 노드에 묶이고, PVC를 지우면 PV도 지워진다',
    ],
  },
  nodes: [
    { id: 'w1', label: 'lab-worker', kind: 'node', x: 270, y: 485, w: 440, h: 200, sublabel: '워커 노드' },
    { id: 'w2', label: 'lab-worker2', kind: 'node', x: 745, y: 485, w: 430, h: 200, sublabel: '워커 노드' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 85, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 340, y: 85, w: 180, sublabel: 'kube-apiserver' },
    { id: 'scheduler', label: '스케줄러', kind: 'scheduler', x: 580, y: 85, w: 180, sublabel: 'kube-scheduler' },
    { id: 'prov', label: 'local-path', kind: 'controller', x: 840, y: 85, w: 220, sublabel: 'provisioner' },
    { id: 'pvc', label: 'PVC data', kind: 'storage', x: 200, y: 255, w: 220, sublabel: '1Gi · RWO', status: 'hidden' },
    { id: 'pv', label: 'PV', kind: 'storage', x: 500, y: 255, w: 240, sublabel: 'Delete', status: 'hidden' },
    { id: 'sc', label: 'StorageClass', kind: 'storage', x: 820, y: 255, w: 220, sublabel: 'standard (default)' },
    { id: 'pod', label: '파드 writer', kind: 'pod', x: 160, y: 500, w: 180, sublabel: 'busybox', status: 'hidden' },
    { id: 'disk', label: '디렉터리', kind: 'volume', x: 380, y: 510, w: 160, sublabel: 'local-path', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'sched-api', from: 'scheduler', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'prov-api', from: 'prov', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'sc-prov', from: 'sc', to: 'prov', dashed: true },
    { id: 'pvc-pv', from: 'pvc', to: 'pv', label: 'Bound', hidden: true },
    { id: 'pod-pvc', from: 'pod', to: 'pvc', dashed: true, hidden: true },
    { id: 'pod-disk', from: 'pod', to: 'disk', hidden: true },
  ],
  steps: [
    {
      id: 'sc',
      title: '기본 StorageClass 확인',
      detail: [
        'kind는 클러스터를 만들 때 local-path-provisioner를 local-path-storage 네임스페이스에 띄우고, StorageClass standard를 기본값으로 지정한다. storageClassName을 비운 PVC는 이 클래스를 쓴다.',
        'VOLUMEBINDINGMODE가 WaitForFirstConsumer다. 디스크가 노드 안에 생기므로, 어느 노드에 만들지는 그 PVC를 쓰는 파드가 배정된 뒤에 정한다. RECLAIMPOLICY Delete는 PVC를 지우면 PV와 데이터도 지운다는 뜻이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/14-pv-pvc && cd ~/k8s-lab/14-pv-pvc', note: '실습 폴더로 이동한다' },
          {
            cmd: 'kubectl get storageclass',
            output: 'NAME                 PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION   AGE\nstandard (default)   rancher.io/local-path   Delete          WaitForFirstConsumer   false                  2d',
          },
          { cmd: 'kubectl get pods -n local-path-storage', note: '프로비저너가 떠 있는지 본다', output: 'NAME                                      READY   STATUS    RESTARTS   AGE\nlocal-path-provisioner-7dc846544d-6kq2v   1/1     Running   0          2d' },
        ],
        check: 'standard (default)와 rancher.io/local-path가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get sc', description: 'StorageClass 목록을 묻는다' },
        { id: 'e2', time: '0.01s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'standard', description: '기본 클래스 standard: rancher.io/local-path, WaitForFirstConsumer, Delete' },
        { id: 'e3', time: '0.02s', from: 'sc', to: 'prov', kind: 'control', label: '담당', description: 'provisioner가 rancher.io/local-path인 PVC는 local-path-provisioner가 맡는다' },
      ],
    },
    {
      id: 'pvc',
      title: 'PVC는 기다린다',
      detail: [
        'storageClassName을 적지 않은 1Gi PVC를 만든다. 기본 StorageClass가 채워진다.',
        'WaitForFirstConsumer라서 프로비저너는 아직 PV를 만들지 않는다. PVC는 Pending이고, 이벤트에 "첫 소비자를 기다린다"는 이유가 남는다. 오류가 아니라 정상이다.',
      ],
      lab: {
        files: [{ path: 'pvc.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: data\nspec:\n  accessModes:\n  - ReadWriteOnce\n  resources:\n    requests:\n      storage: 1Gi\n' }],
        commands: [
          { cmd: 'kubectl apply -f pvc.yaml', output: 'persistentvolumeclaim/data created' },
          { cmd: 'kubectl get pvc data', output: 'NAME   STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE\ndata   Pending                                      standard       <unset>                 5s' },
          { cmd: 'kubectl describe pvc data | tail -3', output: '  Type    Reason                Age   From                         Message\n  ----    ------                ----  ----                         -------\n  Normal  WaitForFirstConsumer  8s    persistentvolume-controller  waiting for first consumer to be created before binding' },
        ],
        check: 'STATUS가 Pending이고 이벤트가 WaitForFirstConsumer면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'PVC data', description: '1Gi, ReadWriteOnce PVC를 만든다. StorageClass는 기본값 standard가 채워진다', apply: { nodes: { pvc: { status: 'idle', sublabel: '1Gi · Pending' } } } },
        { id: 'e2', time: '0.05s', from: 'prov', to: 'pvc', kind: 'control', label: '대기', description: '아직 이 PVC를 쓰는 파드가 없어 어느 노드에 만들지 모른다. PV를 만들지 않는다' },
      ],
    },
    {
      id: 'bind',
      title: '파드가 쓰면 Bound',
      detail: [
        'PVC를 마운트하는 파드 writer를 만든다. 스케줄러가 노드를 고르고, PVC에 선택한 노드를 annotation으로 적는다.',
        'local-path-provisioner가 그 노드에 도우미 파드를 띄워 /var/local-path-provisioner 아래에 디렉터리를 만들고, 그 디렉터리를 가리키는 PV를 만든다. PV 이름은 pvc-<PVC의 UID>다. PVC와 PV가 묶이면(Bound) kubelet이 디렉터리를 파드의 /data에 마운트한다.',
      ],
      lab: {
        files: [{ path: 'writer.yaml', lang: 'yaml', content: WRITER_YAML }],
        commands: [
          { cmd: 'kubectl apply -f writer.yaml && kubectl wait --for=condition=Ready pod/writer --timeout=90s', output: 'pod/writer created\npod/writer condition met' },
          { cmd: 'kubectl get pvc data', output: `NAME   STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE\ndata   Bound    ${PV_NAME}   1Gi        RWO            standard       <unset>                 1m` },
          {
            cmd: 'kubectl get pv',
            output: `NAME                                       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM          STORAGECLASS   VOLUMEATTRIBUTESCLASS   REASON   AGE\n${PV_NAME}   1Gi        RWO            Delete           Bound    default/data   standard       <unset>                          30s`,
          },
          { cmd: 'kubectl get pod writer -o wide', note: 'NODE 열을 기억해 둔다', output: 'NAME     READY   STATUS    RESTARTS   AGE   IP           NODE         NOMINATED NODE   READINESS GATES\nwriter   1/1     Running   0          40s   10.244.1.5   lab-worker   <none>           <none>' },
        ],
        check: 'PVC STATUS가 Bound이고 PV의 CLAIM이 default/data면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Pod writer', description: 'PVC data를 마운트하는 파드를 만든다' },
        { id: 'e2', time: '0.10s', from: 'scheduler', to: 'apiserver', kind: 'control', label: 'lab-worker', description: '스케줄러가 노드를 고르고, PVC에 선택한 노드 annotation을 단다', apply: { nodes: { pvc: { sublabel: '1Gi · 노드 선택됨' } } } },
        { id: 'e3', time: '0.30s', from: 'prov', to: 'disk', kind: 'control', label: 'mkdir', description: '프로비저너가 lab-worker에 도우미 파드를 띄워 디렉터리를 만든다', apply: { nodes: { disk: { status: 'idle' } } } },
        {
          id: 'e4',
          time: '1.0s',
          from: 'prov',
          to: 'pv',
          kind: 'data',
          label: 'PV 생성',
          description: '그 디렉터리를 가리키고 lab-worker에 묶인 PV를 만든다. PVC와 묶여 Bound가 된다',
          apply: { nodes: { pv: { status: 'idle', label: 'PV pvc-3f1c…', sublabel: 'Delete · lab-worker' }, pvc: { sublabel: '1Gi · Bound' } }, edges: { 'pvc-pv': { hidden: false } } },
        },
        {
          id: 'e5',
          time: '3.0s',
          from: 'pod',
          to: 'disk',
          kind: 'data',
          label: 'log.txt',
          description: 'kubelet이 디렉터리를 /data에 마운트하고, 파드가 첫 줄을 쓴다',
          apply: { nodes: { pod: { status: 'running', sublabel: 'lab-worker' }, disk: { items: [{ id: 'l1', label: 'log 1줄', tone: 'new' }] } }, edges: { 'pod-pvc': { hidden: false }, 'pod-disk': { hidden: false } } },
        },
      ],
    },
    {
      id: 'persist',
      title: '파드를 지워도 데이터는 남는다',
      detail: [
        '파드를 지우면 컨테이너와 그 안의 파일 시스템은 사라진다. 하지만 PVC와 PV, 노드의 디렉터리는 그대로다.',
        '같은 매니페스트로 파드를 다시 만들면 같은 PVC를 마운트해, 앞에서 쓴 줄 뒤에 새 줄이 붙는다. 노드 컨테이너 안을 보면 디렉터리 이름이 pvc-<UID>_<네임스페이스>_<PVC 이름>이다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl delete pod writer', output: 'pod "writer" deleted from default namespace' },
          { cmd: 'kubectl apply -f writer.yaml && kubectl wait --for=condition=Ready pod/writer --timeout=90s', output: 'pod/writer created\npod/writer condition met' },
          { cmd: 'kubectl exec writer -- cat /data/log.txt', output: 'saved at 10:21:04 by writer\nsaved at 10:23:47 by writer' },
          { cmd: 'docker exec lab-worker ls /var/local-path-provisioner', note: '앞 단계 NODE 열의 노드 이름으로 바꿔 실행한다', output: `${PV_NAME}_default_data` },
        ],
        check: 'log.txt에 두 줄이 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'delete writer', description: '파드를 지운다. PVC와 PV는 남는다', apply: { nodes: { pod: { status: 'removed' } }, edges: { 'pod-disk': { hidden: true } } } },
        { id: 'e2', time: '5.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply writer', description: '같은 매니페스트로 파드를 다시 만든다' },
        { id: 'e3', time: '5.2s', from: 'scheduler', to: 'pod', kind: 'control', label: 'lab-worker', description: 'PV가 lab-worker에 묶여 있어 같은 노드에 배정된다', apply: { nodes: { pod: { status: 'running' } }, edges: { 'pod-disk': { hidden: false } } } },
        { id: 'e4', time: '7.0s', from: 'pod', to: 'disk', kind: 'data', label: '이어 쓰기', description: '앞에서 쓴 줄 뒤에 새 줄이 붙는다', apply: { nodes: { disk: { items: [{ id: 'l1', label: 'log 1줄' }, { id: 'l2', label: 'log 2줄', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'affinity',
      title: 'local-path는 한 노드에 묶인다',
      detail: [
        'local-path PV에는 kubernetes.io/hostname이 그 노드여야 한다는 nodeAffinity가 붙는다. 디스크가 그 노드 안의 디렉터리라 다른 노드에서는 볼 수 없기 때문이다.',
        'lab-worker를 cordon으로 배정 금지로 만들고 파드를 다시 만들면, 다른 노드에는 자리가 있어도 PV 때문에 갈 수 없어 Pending에 머문다. 클라우드의 네트워크 디스크(EBS 같은)는 다른 노드로 떼어 붙일 수 있지만, 그것도 가용 영역에는 묶인다.',
      ],
      lab: {
        commands: [
          { cmd: "kubectl get pv -o jsonpath='{.items[0].spec.nodeAffinity.required.nodeSelectorTerms[0].matchExpressions[0].values[0]}'", output: 'lab-worker' },
          { cmd: 'kubectl delete pod writer && kubectl cordon lab-worker', note: '앞에서 나온 노드 이름을 쓴다', output: 'pod "writer" deleted from default namespace\nnode/lab-worker cordoned' },
          { cmd: 'kubectl apply -f writer.yaml && sleep 5 && kubectl get pod writer', output: 'pod/writer created\nNAME     READY   STATUS    RESTARTS   AGE\nwriter   0/1     Pending   0          5s' },
          { cmd: 'kubectl describe pod writer | grep FailedScheduling', note: '메시지에 volume node affinity conflict가 들어 있다' },
          { cmd: 'kubectl uncordon lab-worker', note: '다시 배정되게 풀면 파드가 lab-worker에서 뜬다', output: 'node/lab-worker uncordoned' },
        ],
        check: 'cordon 중에는 Pending이고 FailedScheduling 메시지에 volume node affinity conflict가 보이면 된다. uncordon 뒤에는 Running이 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'cordon', description: 'lab-worker를 배정 금지(SchedulingDisabled)로 만든다', apply: { nodes: { pod: { status: 'removed' }, w1: { sublabel: 'SchedulingDisabled' } }, edges: { 'pod-disk': { hidden: true } } } },
        { id: 'e2', time: '1.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply writer', description: '파드를 다시 만든다' },
        { id: 'e3', time: '1.1s', from: 'scheduler', to: 'pod', kind: 'error', label: 'Pending', description: 'lab-worker는 배정 금지, lab-worker2는 PV의 nodeAffinity와 맞지 않아 갈 곳이 없다', apply: { nodes: { pod: { status: 'idle', sublabel: 'Pending' } } } },
        { id: 'e4', time: '10s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'uncordon', description: '배정 금지를 풀자 파드가 lab-worker에서 다시 뜬다', apply: { nodes: { w1: { sublabel: '워커 노드' }, pod: { status: 'running', sublabel: 'lab-worker' } }, edges: { 'pod-disk': { hidden: false } } } },
      ],
    },
    {
      id: 'delete',
      title: 'PVC를 지우면 PV도 지워진다',
      detail: [
        'PVC를 쓰는 파드가 있으면 PVC는 바로 지워지지 않는다(kubernetes.io/pvc-protection 파이널라이저). 파드를 먼저 지운다.',
        'reclaimPolicy가 Delete라서 PVC가 지워지면 PV도 지워지고, 프로비저너가 도우미 파드로 노드의 디렉터리까지 지운다. 데이터를 남기려면 PV의 reclaimPolicy를 Retain으로 바꿔 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl delete pod writer && kubectl delete pvc data', output: 'pod "writer" deleted from default namespace\npersistentvolumeclaim "data" deleted from default namespace' },
          { cmd: 'sleep 10 && kubectl get pv', output: 'No resources found' },
          { cmd: 'docker exec lab-worker ls /var/local-path-provisioner', note: '디렉터리도 지워져 아무것도 나오지 않는다' },
        ],
        check: 'kubectl get pv가 No resources found면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'delete pod·pvc', description: '파드를 지운 뒤 PVC를 지운다', apply: { nodes: { pod: { status: 'hidden' }, pvc: { status: 'removed' } }, edges: { 'pod-disk': { hidden: true }, 'pod-pvc': { hidden: true } } } },
        { id: 'e2', time: '1.0s', from: 'prov', to: 'pv', kind: 'control', label: 'Delete', description: 'reclaimPolicy가 Delete라 PV를 지운다', apply: { nodes: { pv: { status: 'removed' } }, edges: { 'pvc-pv': { hidden: true } } } },
        { id: 'e3', time: '3.0s', from: 'prov', to: 'disk', kind: 'control', label: 'rm -rf', description: '도우미 파드가 노드의 디렉터리를 지운다. 데이터도 사라진다', apply: { nodes: { disk: { status: 'removed', items: [] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '파드는 PVC로 저장 공간을 요청하고, PV가 실제 디스크를 나타낸다.',
      'kind의 기본 StorageClass standard는 rancher.io/local-path 프로비저너로 PV를 동적으로 만든다.',
      'WaitForFirstConsumer면 PVC는 파드가 배정될 때까지 Pending이고, 그 파드의 노드에 디스크가 생긴다.',
      '파드를 지워도 PVC와 PV의 데이터는 남는다. local-path PV는 nodeAffinity로 한 노드에 묶인다.',
      'reclaimPolicy Delete면 PVC를 지울 때 PV와 데이터도 지워진다. 남기려면 Retain을 쓴다.',
    ],
    commands: ['kubectl get storageclass', 'kubectl get pvc,pv', 'kubectl describe pvc <name>', 'kubectl patch pv <name> -p \'{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}\''],
  },
}

export default lesson
