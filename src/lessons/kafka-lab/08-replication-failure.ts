import type { Lesson, NodeItem } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'

const parts = (p0: string, p1: string, p2: string, tone?: NodeItem['tone']): NodeItem[] => [
  { id: 'p0', label: `P0 ${p0}`, tone },
  { id: 'p1', label: `P1 ${p1}`, tone },
  { id: 'p2', label: `P2 ${p2}`, tone },
]

const lesson: Lesson = {
  id: 'kafka-lab-08-replication-failure',
  category: 'kafka-lab',
  order: 8,
  section: 'Part3. 신뢰성',
  title: '복제·ISR과 브로커 장애',
  subtitle: '브로커 하나를 멈춰 ISR이 줄고 리더가 옮겨 가는 것을 보고, 되살려 ISR 복귀와 선호 리더 선출까지 확인한다',
  related: ['kafka-replication-isr', 'kafka-acks', 'kafka-why'],
  lab: {
    prerequisites: [
      '2장의 3브로커 클러스터가 떠 있을 것 (kafka-1, kafka-2, kafka-3 모두 Up)',
      'Apache Kafka 4.4.0 (apache/kafka:4.4.0)',
      '실습 폴더 ~/kafka-lab/08-replication-failure',
    ],
    cleanup: ['docker start kafka-2', `${T}/kafka-topics.sh ${BS} --delete --topic repl`],
  },
  intro: {
    problem: '브로커는 언젠가 죽는다. 디스크가 고장 나고, 배포 중에 재시작하고, 네트워크가 끊긴다. 그때마다 그 브로커가 맡던 파티션을 쓸 수 없다면 서비스가 멈춘다.',
    why: [
      '파티션마다 복제본을 여러 브로커에 두고, 그중 리더 하나가 읽기와 쓰기를 맡는다. 팔로워는 리더를 따라 복제하고, 따라잡고 있는 복제본의 집합이 ISR(in-sync replicas)이다. 리더가 죽으면 컨트롤러가 ISR 안의 다른 복제본을 새 리더로 고른다.',
      'KRaft에서는 컨트롤러가 브로커의 하트비트로 생사를 판단한다. 기본값은 하트비트 2초(broker.heartbeat.interval.ms), 세션 만료 9초(broker.session.timeout.ms)다. 살아 있지만 느린 팔로워는 replica.lag.time.max.ms(기본 30초) 동안 따라잡지 못하면 ISR에서 빠진다.',
      '이 장은 Apache Kafka 4.4.0의 3브로커 클러스터(2장)에서 docker stop으로 브로커 장애를 일으킨다.',
    ],
    goals: ['복제 계수 3 토픽의 리더와 ISR을 확인한다', 'kafka-2를 멈춰 ISR 축소와 리더 이동을 본다', '쿼럼 리더였다면 컨트롤러가 다시 뽑히는 것을 본다', '되살린 브로커가 ISR로 돌아오고 선호 리더가 복귀한다'],
  },
  nodes: [
    { id: 'net', label: '도커 네트워크', kind: 'network', x: 600, y: 390, w: 760, h: 380, sublabel: 'kafka-lab_default' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker CLI' },
    { id: 'quorum', label: '메타데이터 쿼럼', kind: 'controller', x: 600, y: 110, w: 260, sublabel: 'voters 1, 2, 3', items: [] },
    { id: 'k1', label: 'kafka-1', kind: 'broker', x: 340, y: 300, w: 200, sublabel: 'node 1', status: 'running' },
    { id: 'k2', label: 'kafka-2', kind: 'broker', x: 600, y: 300, w: 200, sublabel: 'node 2', status: 'running' },
    { id: 'k3', label: 'kafka-3', kind: 'broker', x: 860, y: 300, w: 200, sublabel: 'node 3', status: 'running' },
    { id: 'topic', label: '토픽 repl', kind: 'topic', x: 600, y: 490, w: 520, sublabel: '파티션 3 · 복제 계수 3', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'k1-quorum', from: 'k1', to: 'quorum', dashed: true },
    { id: 'k2-quorum', from: 'k2', to: 'quorum', dashed: true },
    { id: 'k3-quorum', from: 'k3', to: 'quorum', dashed: true },
    { id: 'k1-topic', from: 'k1', to: 'topic', hidden: true },
    { id: 'k2-topic', from: 'k2', to: 'topic', hidden: true },
    { id: 'k3-topic', from: 'k3', to: 'topic', hidden: true },
  ],
  steps: [
    {
      id: 'topic',
      title: '복제된 토픽과 리더 배치',
      detail: [
        '토픽 repl을 기본값(파티션 3, 복제 계수 3)으로 만들고 메시지를 조금 넣는다. 컨트롤러가 파티션 리더를 브로커 셋에 고르게 나눈다.',
        'Replicas의 첫째가 선호 리더(preferred leader)다. 처음에는 선호 리더가 곧 리더다. 지금은 모든 복제본이 따라잡고 있어 Isr가 Replicas와 같다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/08-replication-failure && cd ~/kafka-lab/08-replication-failure', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic repl`, output: 'Created topic repl.' },
          { cmd: `seq 1 30 | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic repl`, note: '1부터 30까지 레코드 30개를 보낸다. 성공하면 아무것도 출력하지 않는다' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic repl`,
            note: 'TopicId와 리더 배치는 실행마다 다르다. 아래는 예시다',
            output:
              'Topic: repl\tTopicId: Xq3d9VwRSfK0m8bL2nYp1A\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: min.insync.replicas=1\n\tTopic: repl\tPartition: 0\tLeader: 2\tReplicas: 2,3,1\tIsr: 2,3,1\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1,2\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,2,3\tElr: \tLastKnownElr: ',
          },
        ],
        check: '파티션마다 Isr에 브로커 셋이 모두 있으면 된다. kafka-2가 리더인 파티션을 기억해 둔다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'CreateTopics', description: '토픽 repl을 만든다. 컨트롤러가 리더를 고르게 나눈다' },
        {
          id: 'e2',
          time: '0.05s',
          from: 'quorum',
          to: 'topic',
          kind: 'control',
          label: '리더 배치',
          description: 'P0은 node 2, P1은 node 3, P2는 node 1이 리더다',
          apply: { nodes: { topic: { status: 'idle', items: parts('리더 2 · ISR 2,3,1', '리더 3 · ISR 3,1,2', '리더 1 · ISR 1,2,3') } }, edges: { 'k1-topic': { hidden: false }, 'k2-topic': { hidden: false }, 'k3-topic': { hidden: false } } },
        },
        { id: 'e3', time: '1s', from: 'mac', to: 'k2', kind: 'message', label: 'P0 레코드', description: '콘솔 프로듀서가 P0 몫의 레코드를 P0 리더 node 2에 보낸다' },
        { id: 'e4', time: '1s', from: 'mac', to: 'k3', kind: 'message', label: 'P1 레코드', description: 'P1 몫은 P1 리더 node 3으로 간다' },
        { id: 'e5', time: '1s', from: 'mac', to: 'k1', kind: 'message', label: 'P2 레코드', description: 'P2 몫은 P2 리더 node 1로 간다. 30개가 세 리더에 나뉜다' },
        { id: 'e6', time: '1.1s', from: 'k3', to: 'k2', kind: 'replicate', label: 'Fetch P0', description: '팔로워가 리더에게서 레코드를 가져가 복제한다. node 3과 1이 P0을 가져가는 식으로 모든 파티션이 세 벌이 된다' },
        { id: 'e7', time: '1.1s', from: 'k1', to: 'k3', kind: 'replicate', label: 'Fetch P1', description: 'node 1과 2도 P1 리더 node 3에서 같은 방식으로 복제한다', apply: { nodes: { topic: { sublabel: '파티션 3 · 복제 계수 3 · 레코드 30' } } } },
      ],
    },
    {
      id: 'stop',
      title: 'kafka-2를 멈춘다',
      detail: [
        'docker stop은 컨테이너에 SIGTERM을 보낸다. 브로커는 정상 종료(controlled shutdown)를 시작해 컨트롤러에 알리고, 컨트롤러는 그 브로커를 ISR에서 빼고 그 브로커가 리더였던 파티션의 리더를 ISR 안의 다른 복제본으로 옮긴다. 그래서 리더 이동이 거의 바로 일어난다.',
        'docker kill처럼 갑자기 죽으면 하트비트가 끊기고, broker.session.timeout.ms(기본 9초)가 지나야 컨트롤러가 브로커를 펜싱하고 리더를 옮긴다.',
        '명령을 kafka-1 안에서 돌리므로 kafka-2를 멈춘다. kafka-1을 멈추려면 이후 명령의 kafka-1을 모두 kafka-2로 바꾼다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker stop kafka-2', output: 'kafka-2' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic repl`,
            note: '리더였던 node 2가 빠지고 ISR에서도 사라진다',
            output:
              'Topic: repl\tTopicId: Xq3d9VwRSfK0m8bL2nYp1A\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: min.insync.replicas=1\n\tTopic: repl\tPartition: 0\tLeader: 3\tReplicas: 2,3,1\tIsr: 3,1\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,3\tElr: \tLastKnownElr: ',
          },
        ],
        check: 'Replicas에는 여전히 2가 있지만 Isr에서 2가 빠지고, node 2가 리더였던 파티션의 Leader가 다른 번호로 바뀌면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k2', kind: 'command', label: 'docker stop', description: 'kafka-2에 SIGTERM을 보낸다', apply: { nodes: { k2: { status: 'stopped' } }, edges: { 'k2-topic': { hidden: true } } } },
        { id: 'e2', time: '0.2s', from: 'k2', to: 'quorum', kind: 'control', label: 'controlled shutdown', description: 'kafka-2가 정상 종료를 알린다. 컨트롤러가 node 2를 ISR에서 뺀다' },
        { id: 'e3', time: '0.3s', from: 'quorum', to: 'k3', kind: 'control', label: 'P0 리더 → 3', description: 'node 2가 리더였던 P0의 리더를 ISR 안의 node 3으로 옮긴다', apply: { nodes: { topic: { items: parts('리더 3 · ISR 3,1', '리더 3 · ISR 3,1', '리더 1 · ISR 1,3', 'warn') } } } },
      ],
    },
    {
      id: 'urp',
      title: '복제가 모자란 파티션과 쿼럼',
      detail: [
        '--under-replicated-partitions는 ISR이 복제 계수보다 작은 파티션만 보여 준다. 운영에서 가장 먼저 지켜보는 지표다. 지금은 세 파티션 모두 복제본이 하나씩 모자라다. 그래도 각 파티션의 ISR에 2개가 남아 있어 읽기와 쓰기는 계속된다.',
        '메타데이터 쿼럼도 투표자 셋 중 둘이 살아 있어 과반을 유지한다. 멈춘 kafka-2가 쿼럼 리더였다면 남은 둘이 새 리더를 뽑는다. 투표자 둘이 동시에 멈추면 과반이 무너져 메타데이터를 바꿀 수 없다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --under-replicated-partitions`,
            note: '__consumer_offsets 같은 내부 토픽의 파티션도 수십 줄 함께 나온다. 순서는 실행마다 다르다',
            output:
              '\tTopic: repl\tPartition: 0\tLeader: 3\tReplicas: 2,3,1\tIsr: 3,1\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,3\tElr: \tLastKnownElr: \n\tTopic: __consumer_offsets\tPartition: 0\tLeader: 3\tReplicas: 2,3,1\tIsr: 3,1\tElr: \tLastKnownElr: \n...',
          },
          { cmd: `seq 31 40 | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic repl`, note: '장애 중에도 쓰기가 되는지 본다. 성공하면 아무것도 출력하지 않는다' },
          {
            cmd: `${T}/kafka-metadata-quorum.sh ${BS} describe --replication`,
            note: '멈춘 node 2의 Lag가 늘고 LastFetchTimestamp가 멈춘다. 리더가 2였다면 다른 번호로 바뀌어 있다. 숫자는 실행마다 다르다',
            output:
              'NodeId\tDirectoryId           \tLogEndOffset\tLag\tLastFetchTimestamp\tLastCaughtUpTimestamp\tStatus  \n1     \tAAAAAAAAAAAAAAAAAAAAAA\t953         \t0  \t1797594074353     \t1797594074353        \tLeader  \n3     \tAAAAAAAAAAAAAAAAAAAAAA\t953         \t0  \t1797594074319     \t1797594074319        \tFollower\n2     \tAAAAAAAAAAAAAAAAAAAAAA\t924         \t29 \t1797594060784     \t1797594060287        \tFollower',
          },
        ],
        check: 'under-replicated 목록에 repl의 세 파티션이 보이고, 장애 중에도 쓰기가 오류 없이 끝나고, replication 표에서 node 2만 Lag가 0보다 크면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k1', kind: 'request', label: 'URP 조회', description: 'ISR이 복제 계수보다 작은 파티션을 묻는다. repl의 세 파티션이 모두 나온다' },
        { id: 'e2', time: '1s', from: 'mac', to: 'k3', kind: 'message', label: '레코드 10개', description: '남은 리더 1과 3이 쓰기를 받는다. ISR에 둘이 있어 기본 설정(min.insync.replicas=1)에서는 문제없다' },
        { id: 'e3', time: '2s', from: 'k1', to: 'quorum', kind: 'control', label: '과반 2/3', description: '투표자 둘이 남아 쿼럼이 계속 일한다. node 2가 리더였다면 여기서 다시 뽑는다', apply: { nodes: { quorum: { sublabel: '살아 있는 voters 1, 3' } } } },
      ],
    },
    {
      id: 'start',
      title: '되살려 ISR로 복귀',
      detail: [
        'docker start로 kafka-2를 다시 띄우면 로그 디렉터리가 컨테이너 안에 남아 있어 멈춘 지점부터 이어진다. 브로커가 컨트롤러에 등록하고, 팔로워로서 각 리더에게서 빠진 레코드(31–40)를 가져온다.',
        '리더를 따라잡으면 리더가 컨트롤러에 ISR 확장을 요청해 node 2가 다시 ISR에 들어간다. 다만 리더는 자동으로 돌아오지 않는다. P0의 리더는 아직 3이다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker start kafka-2', output: 'kafka-2' },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --under-replicated-partitions`, note: '십여 초 뒤에 실행한다. 따라잡았으면 아무것도 나오지 않는다' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic repl`,
            note: 'ISR 순서는 다를 수 있다',
            output:
              'Topic: repl\tTopicId: Xq3d9VwRSfK0m8bL2nYp1A\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: min.insync.replicas=1\n\tTopic: repl\tPartition: 0\tLeader: 3\tReplicas: 2,3,1\tIsr: 3,1,2\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1,2\tElr: \tLastKnownElr: \n\tTopic: repl\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,3,2\tElr: \tLastKnownElr: ',
          },
        ],
        check: 'Isr에 2가 돌아왔지만 P0의 Leader는 아직 3이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k2', kind: 'command', label: 'docker start', description: 'kafka-2를 다시 띄운다. 로그 디렉터리는 그대로다', apply: { nodes: { k2: { status: 'running' }, quorum: { sublabel: 'voters 1, 2, 3' } } } },
        { id: 'e2', time: '5s', from: 'k2', to: 'k3', kind: 'replicate', label: 'Fetch 31–40', description: '팔로워로서 리더 3과 1에게서 빠진 레코드를 가져온다', apply: { edges: { 'k2-topic': { hidden: false } } } },
        { id: 'e3', time: '8s', from: 'k3', to: 'quorum', kind: 'control', label: 'ISR 확장', description: '따라잡자 리더가 node 2를 ISR에 다시 넣는다. 리더는 그대로 3이다', apply: { nodes: { topic: { items: parts('리더 3 · ISR 3,1,2', '리더 3 · ISR 3,1,2', '리더 1 · ISR 1,3,2') } } } },
      ],
    },
    {
      id: 'preferred',
      title: '선호 리더로 되돌리기',
      detail: [
        '지금 node 3이 P0과 P1 두 파티션의 리더라 부하가 한쪽으로 쏠렸다. auto.leader.rebalance.enable(기본 true)이면 컨트롤러가 leader.imbalance.check.interval.seconds(기본 300초)마다 확인해, 선호 리더가 아닌 리더의 비율이 브로커당 10%를 넘으면 선호 리더로 되돌린다.',
        '기다리지 않으려면 kafka-leader-election으로 선호 리더 선출을 직접 요청한다. 선호 리더가 ISR에 있어야 옮길 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-leader-election.sh ${BS} --election-type PREFERRED --topic repl --partition 0`, output: 'Successfully completed leader election (PREFERRED) for partitions repl-0' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic repl | grep "Partition: 0"`,
            note: '파티션 0 줄만 본다',
            output: '\tTopic: repl\tPartition: 0\tLeader: 2\tReplicas: 2,3,1\tIsr: 3,1,2\tElr: \tLastKnownElr: ',
          },
          { cmd: `${T}/kafka-topics.sh ${BS} --delete --topic repl`, note: '이 장의 토픽을 지운다. 세 브로커가 모두 Up인지 docker ps로 확인한다' },
        ],
        check: 'P0의 Leader가 선호 리더 2로 돌아오면 된다. 이미 2라면 Valid replica already elected가 나온다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'ElectLeaders', description: 'P0의 선호 리더 선출을 요청한다' },
        { id: 'e2', time: '0.05s', from: 'quorum', to: 'k2', kind: 'control', label: 'P0 리더 → 2', description: '선호 리더 node 2가 ISR에 있으므로 리더를 되돌린다', apply: { nodes: { topic: { items: parts('리더 2 · ISR 3,1,2', '리더 3 · ISR 3,1,2', '리더 1 · ISR 1,3,2', 'committed') } } } },
        { id: 'e3', time: '1s', from: 'mac', to: 'quorum', kind: 'request', label: 'DeleteTopics', description: '토픽 repl을 지운다. 브로커 셋은 모두 떠 있다', apply: { nodes: { topic: { status: 'removed' } }, edges: { 'k1-topic': { hidden: true }, 'k2-topic': { hidden: true }, 'k3-topic': { hidden: true } } } },
      ],
    },
  ],
  summary: {
    points: [
      '리더가 죽으면 컨트롤러가 ISR 안의 다른 복제본을 새 리더로 고른다. 정상 종료면 바로, 갑작스러운 죽음이면 세션 만료(기본 9초) 뒤다.',
      '느린 팔로워는 replica.lag.time.max.ms(기본 30초) 동안 따라잡지 못하면 ISR에서 빠진다.',
      '--under-replicated-partitions는 ISR이 복제 계수보다 작은 파티션을 보여 준다.',
      '되살린 브로커는 따라잡은 뒤 ISR로 돌아오지만 리더는 자동으로 돌아오지 않는다. 자동 재조정(기본 300초)이나 kafka-leader-election으로 되돌린다.',
      '투표자 셋 중 둘이 살아 있어야 메타데이터 쿼럼이 일한다.',
    ],
    commands: [
      'docker stop kafka-2 && docker start kafka-2',
      'kafka-topics.sh --bootstrap-server kafka-1:19092 --describe --under-replicated-partitions',
      'kafka-leader-election.sh --bootstrap-server kafka-1:19092 --election-type PREFERRED --topic <topic> --partition <n>',
    ],
  },
}

export default lesson
