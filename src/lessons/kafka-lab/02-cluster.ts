import type { Lesson } from '../types'

const broker = (n: number, port: number) => `  kafka-${n}:
    image: apache/kafka:4.4.0
    hostname: kafka-${n}
    container_name: kafka-${n}
    ports:
      - "${port}:9092"
    environment:
      <<: *kafka-env
      KAFKA_NODE_ID: ${n}
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka-${n}:19092,PLAINTEXT_HOST://localhost:${port}
      KAFKA_JMX_HOSTNAME: kafka-${n}
`

/** 3장부터 13장까지 그대로 쓰는 클러스터 정의. 바꾸지 않는다. */
export const COMPOSE_YAML = `name: kafka-lab

x-kafka-env: &kafka-env
  KAFKA_PROCESS_ROLES: broker,controller
  KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka-1:9093,2@kafka-2:9093,3@kafka-3:9093
  KAFKA_LISTENERS: PLAINTEXT://:19092,CONTROLLER://:9093,PLAINTEXT_HOST://:9092
  KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT,PLAINTEXT_HOST:PLAINTEXT
  KAFKA_INTER_BROKER_LISTENER_NAME: PLAINTEXT
  KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
  CLUSTER_ID: 4L6g3nShT-eMCtK--X86sw
  KAFKA_DEFAULT_REPLICATION_FACTOR: 3
  KAFKA_NUM_PARTITIONS: 3
  KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 3
  KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 3
  KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 2
  KAFKA_SHARE_COORDINATOR_STATE_TOPIC_REPLICATION_FACTOR: 3
  KAFKA_SHARE_COORDINATOR_STATE_TOPIC_MIN_ISR: 2
  KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: 0
  KAFKA_LOG_DIRS: /tmp/kraft-combined-logs
  KAFKA_JMX_PORT: 9101

services:
${broker(1, 29092)}
${broker(2, 39092)}
${broker(3, 49092)}`

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'

const lesson: Lesson = {
  id: 'kafka-lab-02-cluster',
  category: 'kafka-lab',
  order: 2,
  section: 'Part1. 클러스터 띄우기',
  title: '3브로커 클러스터와 메타데이터 쿼럼',
  subtitle: 'compose 파일 하나로 브로커 겸 컨트롤러 셋을 띄우고, Raft 쿼럼과 두 갈래 리스너, 복제된 토픽을 확인한다',
  related: ['kafka-replication-isr', 'kafka-partition-offset', 'kafka-why'],
  lab: {
    prerequisites: [
      '1장을 마친 상태 (Docker Desktop 4.103.0, apache/kafka:4.4.0 이미지)',
      'Docker Desktop 메모리 6GB 이상 (브로커 셋이 각자 JVM을 띄운다)',
      '맥의 29092, 39092, 49092 포트가 비어 있을 것',
      '실습 폴더 ~/kafka-lab/02-cluster',
    ],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --topic demo`, '# 클러스터는 13장까지 그대로 쓴다. 과정을 마칠 때만 cd ~/kafka-lab/02-cluster && docker compose down'],
  },
  intro: {
    problem: '브로커가 하나면 그 프로세스가 죽는 순간 쓰기도 읽기도, 토픽을 만드는 일도 멈춘다. 데이터 복제본도 하나뿐이다.',
    why: [
      '노드 셋이 모두 컨트롤러 투표자이면서 브로커인 클러스터를 만든다. 메타데이터는 Raft 쿼럼이 과반(3 중 2)으로 확정하므로 노드 하나가 죽어도 리더를 다시 뽑고 계속 일한다. 데이터 파티션도 브로커 셋에 복제본을 하나씩 둔다.',
      '이 장의 compose.yaml은 공식 저장소의 예제(docker/examples의 cluster/combined/plaintext)를 바탕으로, 내부 토픽 복제 계수를 3으로 올리고 JMX 포트를 연 것이다. 3장부터 13장까지 이 파일을 바꾸지 않고 그대로 쓴다.',
      'Apache Kafka 4.4.0(apache/kafka:4.4.0)과 Docker Compose(Docker Desktop 4.103.0에 포함)로 실습한다.',
    ],
    goals: ['compose 파일 하나로 노드 셋을 띄운다', '쿼럼 리더 하나와 팔로워 둘을 확인한다', '컨테이너 안(kafka-1:19092)과 맥(localhost:29092)의 두 갈래 리스너를 구분한다', '복제 계수 3인 토픽의 리더와 ISR을 본다'],
  },
  nodes: [
    { id: 'net', label: 'kafka-lab', kind: 'network', x: 600, y: 390, w: 760, h: 380, sublabel: 'kafka-lab_default', status: 'hidden' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker compose' },
    { id: 'hostcli', label: '맥의 클라이언트', kind: 'client', x: 110, y: 470, w: 180, sublabel: 'localhost:29092', status: 'hidden' },
    { id: 'k1', label: 'kafka-1', kind: 'broker', x: 340, y: 300, w: 200, sublabel: 'node 1 · :29092', status: 'hidden', items: [] },
    { id: 'k2', label: 'kafka-2', kind: 'broker', x: 600, y: 300, w: 200, sublabel: 'node 2 · :39092', status: 'hidden', items: [] },
    { id: 'k3', label: 'kafka-3', kind: 'broker', x: 860, y: 300, w: 200, sublabel: 'node 3 · :49092', status: 'hidden', items: [] },
    { id: 'quorum', label: '메타데이터 쿼럼', kind: 'controller', x: 600, y: 110, w: 260, sublabel: 'voters 1, 2, 3', status: 'hidden', items: [] },
    { id: 'topic', label: '토픽 demo', kind: 'topic', x: 600, y: 490, w: 520, sublabel: '파티션 3 · 복제 계수 3', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'k1-quorum', from: 'k1', to: 'quorum', label: ':9093', dashed: true, hidden: true },
    { id: 'k2-quorum', from: 'k2', to: 'quorum', dashed: true, hidden: true },
    { id: 'k3-quorum', from: 'k3', to: 'quorum', dashed: true, hidden: true },
    { id: 'k1-topic', from: 'k1', to: 'topic', hidden: true },
    { id: 'k2-topic', from: 'k2', to: 'topic', hidden: true },
    { id: 'k3-topic', from: 'k3', to: 'topic', hidden: true },
    { id: 'host-k1', from: 'hostcli', to: 'k1', label: '29092', hidden: true },
  ],
  steps: [
    {
      id: 'up',
      title: 'compose 파일로 셋을 띄우기',
      detail: [
        '세 서비스의 공통 설정은 YAML 앵커(x-kafka-env)로 한 번만 적고, 노드마다 다른 node.id와 광고 주소만 따로 적는다. 이미지는 KAFKA_로 시작하는 환경 변수를 설정 이름으로 바꾼다. KAFKA_NUM_PARTITIONS는 num.partitions가 된다.',
        '세 노드가 같은 CLUSTER_ID로 로그 디렉터리를 포맷해야 한 클러스터가 된다. controller.quorum.voters에 투표자 셋의 주소를 적고, 컨트롤러 통신은 9093으로 한다. name: kafka-lab 때문에 네트워크 이름은 kafka-lab_default가 된다.',
      ],
      lab: {
        files: [{ path: 'compose.yaml', lang: 'yaml', content: COMPOSE_YAML }],
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/02-cluster && cd ~/kafka-lab/02-cluster', note: '위 compose.yaml을 이 폴더에 만든다' },
          { cmd: 'docker compose up -d', output: '[+] Running 4/4\n ✔ Network kafka-lab_default  Created\n ✔ Container kafka-1          Started\n ✔ Container kafka-2          Started\n ✔ Container kafka-3          Started' },
          { cmd: 'docker compose ps --format "table {{.Name}}\\t{{.Status}}\\t{{.Ports}}"', output: 'NAME      STATUS          PORTS\nkafka-1   Up 15 seconds   0.0.0.0:29092->9092/tcp, [::]:29092->9092/tcp\nkafka-2   Up 15 seconds   0.0.0.0:39092->9092/tcp, [::]:39092->9092/tcp\nkafka-3   Up 15 seconds   0.0.0.0:49092->9092/tcp, [::]:49092->9092/tcp' },
        ],
        check: '세 컨테이너가 모두 Up이면 된다. 하나라도 Exited면 docker logs kafka-1로 원인을 본다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'net', kind: 'command', label: 'compose up', description: '네트워크 kafka-lab_default를 만들고 컨테이너 셋을 띄운다', apply: { nodes: { net: { status: 'idle' } } } },
        { id: 'e2', time: '3s', from: 'k1', to: 'k1', kind: 'control', label: 'storage format', description: 'kafka-1이 CLUSTER_ID로 자기 로그 디렉터리를 포맷하고 시작한다', apply: { nodes: { k1: { status: 'running' } } } },
        { id: 'e3', time: '3s', from: 'k2', to: 'k2', kind: 'control', label: 'storage format', description: 'kafka-2도 같은 CLUSTER_ID로 포맷하고 시작한다', apply: { nodes: { k2: { status: 'running' } } } },
        { id: 'e4', time: '3s', from: 'k3', to: 'k3', kind: 'control', label: 'storage format', description: 'kafka-3도 같은 CLUSTER_ID로 포맷한다. 셋이 한 클러스터가 된다', apply: { nodes: { k3: { status: 'running' } } } },
      ],
    },
    {
      id: 'quorum',
      title: '쿼럼 리더와 팔로워',
      detail: [
        '투표자 셋이 Raft로 리더 하나를 뽑는다. 리더 컨트롤러만 메타데이터 로그에 쓰고, 나머지 둘은 리더에게서 로그를 가져가 복제한다. 둘 중 하나만 따라와도 과반이라 기록이 확정된다.',
        'describe --replication은 노드마다 메타데이터 로그 끝 위치(LogEndOffset)와 리더와의 차이(Lag)를 보여 준다. 누가 리더가 될지는 실행마다 다르다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-metadata-quorum.sh ${BS} describe --status`,
            note: 'LeaderId와 HighWatermark는 실행마다 다르다. 정적 투표자라 directoryId는 보이지 않는다',
            output:
              'ClusterId:              4L6g3nShT-eMCtK--X86sw\nLeaderId:               2\nLeaderEpoch:            1\nHighWatermark:          214\nMaxFollowerLag:         0\nMaxFollowerLagTimeMs:   0\nCurrentVoters:          [{"id": 1, "endpoints": ["CONTROLLER://kafka-1:9093"]}, {"id": 2, "endpoints": ["CONTROLLER://kafka-2:9093"]}, {"id": 3, "endpoints": ["CONTROLLER://kafka-3:9093"]}]\nCurrentObservers:       []',
          },
          {
            cmd: `${T}/kafka-metadata-quorum.sh ${BS} describe --replication`,
            note: '열은 탭으로 나뉜다. 타임스탬프는 밀리초 단위 epoch 시각이고, 정적 투표자라 DirectoryId는 모두 A로 채워진 빈 값이다',
            output:
              'NodeId\tDirectoryId           \tLogEndOffset\tLag\tLastFetchTimestamp\tLastCaughtUpTimestamp\tStatus  \n2     \tAAAAAAAAAAAAAAAAAAAAAA\t214         \t0  \t1797593248281     \t1797593248281        \tLeader  \n1     \tAAAAAAAAAAAAAAAAAAAAAA\t214         \t0  \t1797593248230     \t1797593248230        \tFollower\n3     \tAAAAAAAAAAAAAAAAAAAAAA\t214         \t0  \t1797593248231     \t1797593248231        \tFollower',
          },
        ],
        check: 'Status에 Leader가 하나, Follower가 둘이고 Lag가 0이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'k1', to: 'quorum', kind: 'control', label: 'Vote', description: '세 노드가 투표해 리더 컨트롤러 하나를 뽑는다', apply: { nodes: { quorum: { status: 'idle' } }, edges: { 'k1-quorum': { hidden: false }, 'k2-quorum': { hidden: false }, 'k3-quorum': { hidden: false } } } },
        { id: 'e2', time: '0.1s', from: 'quorum', to: 'k2', kind: 'control', label: '리더 node 2', description: '이번에는 node 2가 리더가 됐다. 실행마다 다르다', apply: { nodes: { k2: { status: 'leader' }, quorum: { sublabel: '리더 2 · voters 1,2,3' } } } },
        { id: 'e3', time: '0.2s', from: 'k1', to: 'k2', kind: 'replicate', label: 'Fetch', description: '팔로워 node 1과 3이 리더에게서 메타데이터 로그를 가져가 복제한다', apply: { nodes: { k1: { status: 'follower' }, k3: { status: 'follower' }, quorum: { items: [{ id: 'hw', label: 'HighWatermark 214' }] } } } },
      ],
    },
    {
      id: 'listeners',
      title: '두 갈래 리스너',
      detail: [
        '노드마다 클라이언트 리스너가 둘이다. PLAINTEXT(19092)는 도커 네트워크 안의 이름 kafka-1:19092로 광고되고, 브로커끼리와 컨테이너 안의 도구가 쓴다. PLAINTEXT_HOST(9092)는 localhost:29092로 광고되고, 맥에서 붙는 클라이언트가 쓴다.',
        '클라이언트는 처음 붙은 브로커에게서 클러스터 메타데이터를 받아, 그 안의 광고 주소로 각 파티션 리더에 다시 접속한다. 그래서 광고 주소가 클라이언트가 실제로 닿을 수 있는 주소여야 한다. 맥에서 kafka-1:19092로 광고를 받으면 그 이름을 풀지 못해 실패한다.',
        '브로커 목록은 kafka-cluster.sh api-versions로 본다. 예전 도구 kafka-broker-api-versions.sh는 deprecated다.',
      ],
      note: '이 과정의 명령은 대부분 docker exec kafka-1로 컨테이너 안에서 돌리므로 --bootstrap-server kafka-1:19092를 쓴다. 11장의 Python 클라이언트처럼 맥에서 직접 붙을 때만 localhost:29092를 쓴다.',
      lab: {
        commands: [
          { cmd: `${T}/kafka-cluster.sh cluster-id ${BS}`, output: 'Cluster ID: 4L6g3nShT-eMCtK--X86sw' },
          {
            cmd: `${T}/kafka-cluster.sh api-versions ${BS} | grep "(id:"`,
            note: 'PLAINTEXT 리스너로 붙었으므로 광고 주소 kafka-N:19092가 돌아온다. 컨테이너 안에서 localhost:9092로 붙으면 다른 브로커의 광고 주소가 localhost:39092·49092가 된다. 컨테이너 안에는 그 포트가 없어 DisconnectException이 난다',
            output: 'kafka-1:19092 (id: 1 rack: null isFenced: false) -> (\nkafka-2:19092 (id: 2 rack: null isFenced: false) -> (\nkafka-3:19092 (id: 3 rack: null isFenced: false) -> (',
          },
        ],
        check: 'Cluster ID가 compose 파일의 CLUSTER_ID와 같고, api-versions의 세 줄이 모두 kafka-N:19092면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k1', kind: 'request', label: 'kafka-1:19092', description: '컨테이너 안의 도구는 도커 네트워크 이름으로 PLAINTEXT 리스너에 붙는다' },
        { id: 'e2', time: '0.01s', from: 'k1', to: 'mac', kind: 'response', label: 'kafka-N:19092', description: 'PLAINTEXT로 들어왔으니 세 브로커의 PLAINTEXT 광고 주소 kafka-1·2·3:19092를 돌려준다' },
        { id: 'e3', time: '1s', from: 'hostcli', to: 'k1', kind: 'request', label: '대비: localhost:29092', description: '대비용 경로다. 맥의 클라이언트는 포트 매핑 29092로 들어와 PLAINTEXT_HOST 리스너에 닿는다', apply: { nodes: { hostcli: { status: 'idle' } }, edges: { 'host-k1': { hidden: false } } } },
        { id: 'e4', time: '1.01s', from: 'k1', to: 'hostcli', kind: 'response', label: '대비: localhost 광고', description: 'PLAINTEXT_HOST로 들어왔으니 localhost:29092·39092·49092를 돌려준다. 맥에서는 이 주소로 닿는다' },
      ],
    },
    {
      id: 'topic',
      title: '복제된 토픽 만들기',
      detail: [
        'compose 파일에서 기본 파티션 수를 3, 기본 복제 계수를 3으로 정했으므로 옵션 없이 만든 토픽도 파티션 셋, 복제본 셋을 가진다. 컨트롤러가 파티션마다 리더를 다른 브로커에 고르게 나눈다.',
        'Replicas는 복제본이 있는 브로커 목록이고 첫째가 선호 리더다. Isr(in-sync replicas)는 리더를 따라잡고 있는 복제본이다. 지금은 모두 따라잡고 있어 Replicas와 Isr가 같다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic demo`, output: 'Created topic demo.' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic demo`,
            note: 'TopicId와 리더 배치는 실행마다 다르다',
            output:
              'Topic: demo\tTopicId: 7tQx2mWbS3KkZ1pV9aRrLg\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: min.insync.replicas=1\n\tTopic: demo\tPartition: 0\tLeader: 2\tReplicas: 2,3,1\tIsr: 2,3,1\tElr: \tLastKnownElr: \n\tTopic: demo\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1,2\tElr: \tLastKnownElr: \n\tTopic: demo\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,2,3\tElr: \tLastKnownElr: ',
          },
        ],
        check: 'PartitionCount 3, ReplicationFactor 3이고 Leader가 1, 2, 3에 고르게 나뉘면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'CreateTopics', description: '토픽 생성이 리더 컨트롤러로 가서 메타데이터 로그에 기록된다' },
        {
          id: 'e2',
          time: '0.05s',
          from: 'quorum',
          to: 'topic',
          kind: 'control',
          label: '리더 배치',
          description: '파티션 0은 node 2, 1은 node 3, 2는 node 1이 리더가 되고 나머지가 팔로워 복제본을 갖는다',
          apply: {
            nodes: { topic: { status: 'idle', items: [{ id: 'p0', label: 'P0 리더 2 · ISR 2,3,1' }, { id: 'p1', label: 'P1 리더 3 · ISR 3,1,2' }, { id: 'p2', label: 'P2 리더 1 · ISR 1,2,3' }] } },
            edges: { 'k1-topic': { hidden: false }, 'k2-topic': { hidden: false }, 'k3-topic': { hidden: false } },
          },
        },
      ],
    },
    {
      id: 'keep',
      title: '클러스터 멈추기와 이어 쓰기',
      detail: [
        '로그 디렉터리가 컨테이너 안(/tmp/kraft-combined-logs)에 있으므로, docker compose stop과 start는 데이터를 그대로 둔다. docker compose down은 컨테이너를 지우므로 토픽과 메시지가 모두 사라진다.',
        '3장부터는 이 클러스터를 계속 쓴다. 맥을 재시작했다면 이 폴더에서 docker compose start로 다시 띄운다. 이 장에서 만든 토픽 demo만 지운다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker compose stop && docker compose start', note: '멈췄다 다시 띄워도 토픽이 남는지 본다', output: '[+] Stopping 3/3\n ✔ Container kafka-3  Stopped\n ✔ Container kafka-2  Stopped\n ✔ Container kafka-1  Stopped\n[+] Running 3/3\n ✔ Container kafka-1  Started\n ✔ Container kafka-2  Started\n ✔ Container kafka-3  Started' },
          { cmd: `${T}/kafka-topics.sh ${BS} --list`, note: '다시 뜨는 데 몇 초 걸린다', output: 'demo' },
          { cmd: `${T}/kafka-topics.sh ${BS} --delete --topic demo`, note: '이 장에서 만든 토픽만 지운다. 성공하면 아무것도 출력하지 않는다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --list`, note: '지운 뒤 다시 본다. 아무것도 출력하지 않으면 된다' },
        ],
        check: '재시작 뒤에도 demo가 보였고, 지운 뒤 --list가 비어 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'net', kind: 'command', label: 'stop · start', description: '컨테이너를 멈췄다가 다시 띄운다. 컨테이너 안의 로그 디렉터리는 그대로다', apply: { nodes: { k1: { status: 'stopped' }, k2: { status: 'stopped' }, k3: { status: 'stopped' } } } },
        { id: 'e2', time: '15s', from: 'k1', to: 'quorum', kind: 'control', label: '다시 투표', description: '셋이 다시 뜨면서 새 리더를 뽑는다. 메타데이터 로그가 남아 있어 토픽도 그대로다', apply: { nodes: { k1: { status: 'running' }, k2: { status: 'running' }, k3: { status: 'running' } } } },
        { id: 'e3', time: '20s', from: 'mac', to: 'quorum', kind: 'request', label: 'DeleteTopics', description: '토픽 demo를 지운다. 클러스터는 13장까지 계속 쓴다', apply: { nodes: { topic: { status: 'removed' } }, edges: { 'k1-topic': { hidden: true }, 'k2-topic': { hidden: true }, 'k3-topic': { hidden: true } } } },
      ],
    },
  ],
  summary: {
    points: [
      '노드 셋이 모두 투표자인 KRaft 쿼럼은 과반(2)이 살아 있으면 메타데이터를 계속 바꿀 수 있다.',
      '모든 노드가 같은 CLUSTER_ID로 포맷되어야 한 클러스터가 된다.',
      '광고 주소는 클라이언트가 닿을 수 있어야 한다. 컨테이너 안은 kafka-1:19092, 맥은 localhost:29092를 쓴다.',
      '기본 복제 계수 3이면 파티션마다 브로커 셋에 복제본이 하나씩 놓이고, 리더가 고르게 나뉜다.',
      'compose stop·start는 데이터를 남기고, down은 지운다.',
    ],
    commands: [
      'docker compose up -d',
      'kafka-metadata-quorum.sh --bootstrap-server kafka-1:19092 describe --replication',
      'kafka-topics.sh --bootstrap-server kafka-1:19092 --describe --topic <topic>',
    ],
  },
}

export default lesson
