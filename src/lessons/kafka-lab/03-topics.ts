import type { Lesson, NodeItem } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'

const parts = (n: number, fresh = 0): NodeItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `P${i} 리더 ${(i % 3) + 1}`, tone: i >= n - fresh ? ('new' as const) : undefined }))

const lesson: Lesson = {
  id: 'kafka-lab-03-topics',
  category: 'kafka-lab',
  order: 3,
  section: 'Part2. 토픽과 메시지',
  title: '토픽 생성과 describe',
  subtitle: '파티션과 복제 계수를 정해 토픽을 만들고, describe로 리더와 ISR을 읽고, 파티션 늘리기와 설정 변경, 삭제까지 해 본다',
  related: ['kafka-partition-offset', 'kafka-replication-isr', 'kafka-retention'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터(kafka-1, kafka-2, kafka-3)가 떠 있을 것', 'Apache Kafka 4.4.0 (apache/kafka:4.4.0)', '실습 폴더 ~/kafka-lab/03-topics'],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --if-exists --topic orders`],
  },
  intro: {
    problem: '토픽을 아무렇게나 만들면 나중에 파티션이 모자라 처리량을 늘릴 수 없거나, 복제본이 하나뿐이라 브로커 하나만 죽어도 데이터를 잃는다. 만든 뒤에 무엇을 바꿀 수 있고 무엇은 못 바꾸는지도 알아야 한다.',
    why: [
      '토픽은 이름만 있는 묶음이고, 실제 저장과 병렬 처리는 파티션 단위로 일어난다. 파티션 수는 컨슈머 병렬도의 상한이고, 복제 계수는 파티션마다 몇 개의 브로커에 사본을 둘지다.',
      'kafka-topics로 만들고 보고 늘리고 지우며, 리텐션 같은 토픽 설정은 kafka-configs로 동적으로 바꾼다. 둘 다 요청을 컨트롤러에 보내 메타데이터 로그에 기록한다.',
      'Apache Kafka 4.4.0과 2장의 3브로커 클러스터로 실습한다.',
    ],
    goals: ['파티션 3, 복제 계수 3인 토픽을 만든다', 'describe로 리더, Replicas, Isr를 읽는다', '파티션을 6으로 늘리고, 줄일 수는 없음을 확인한다', 'kafka-configs로 retention.ms를 바꾸고 되돌린다', '토픽을 지운다'],
  },
  nodes: [
    { id: 'net', label: 'kafka-lab 클러스터', kind: 'network', x: 600, y: 390, w: 760, h: 380, sublabel: 'kafka-1 · 2 · 3' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'kafka-topics.sh' },
    { id: 'quorum', label: '컨트롤러 쿼럼', kind: 'controller', x: 600, y: 110, w: 260, sublabel: '메타데이터 로그', items: [] },
    { id: 'k1', label: 'kafka-1', kind: 'broker', x: 340, y: 290, w: 200, sublabel: 'node 1', status: 'running' },
    { id: 'k2', label: 'kafka-2', kind: 'broker', x: 600, y: 290, w: 200, sublabel: 'node 2', status: 'running' },
    { id: 'k3', label: 'kafka-3', kind: 'broker', x: 860, y: 290, w: 200, sublabel: 'node 3', status: 'running' },
    { id: 'topic', label: '토픽 orders', kind: 'topic', x: 600, y: 485, w: 600, sublabel: '파티션 3 · 복제 3', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'mac-quorum', from: 'mac', to: 'quorum', label: 'Admin API', dashed: true },
    { id: 'k1-topic', from: 'k1', to: 'topic', hidden: true },
    { id: 'k2-topic', from: 'k2', to: 'topic', hidden: true },
    { id: 'k3-topic', from: 'k3', to: 'topic', hidden: true },
  ],
  steps: [
    {
      id: 'create',
      title: '파티션과 복제 계수를 정해 만들기',
      detail: [
        '--partitions와 --replication-factor를 직접 적어 토픽 orders를 만든다. 2장의 compose 기본값(파티션 3, 복제 3)과 같지만, 운영에서는 기본값에 기대지 말고 명시하는 편이 안전하다.',
        '요청은 리더 컨트롤러가 받아 메타데이터 로그에 TopicRecord와 PartitionRecord를 쓴다. 각 브로커는 그 기록을 받아 자기가 맡은 파티션 디렉터리를 만든다.',
      ],
      note: '토픽 이름에 마침표(.)와 밑줄(_)을 섞으면 지표 이름이 겹칠 수 있다는 경고가 나온다. 둘 중 하나만 쓴다.',
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/03-topics && cd ~/kafka-lab/03-topics', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic orders --partitions 3 --replication-factor 3`, output: 'Created topic orders.' },
          { cmd: `${T}/kafka-topics.sh ${BS} --list`, output: 'orders' },
        ],
        check: '--list에 orders가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'CreateTopics', description: '파티션 3, 복제 계수 3으로 orders 생성을 요청한다' },
        { id: 'e2', time: '0.02s', from: 'quorum', to: 'quorum', kind: 'data', label: 'TopicRecord', description: '리더 컨트롤러가 토픽과 파티션 기록을 메타데이터 로그에 쓴다', apply: { nodes: { quorum: { items: [{ id: 't', label: 'TopicRecord orders', tone: 'new' }] } } } },
        {
          id: 'e3',
          time: '0.05s',
          from: 'quorum',
          to: 'topic',
          kind: 'control',
          label: '파티션 배치',
          description: '브로커들이 기록을 받아 파티션 디렉터리를 만든다. 리더는 셋에 고르게 나뉜다',
          apply: { nodes: { topic: { status: 'idle', items: parts(3) } }, edges: { 'k1-topic': { hidden: false }, 'k2-topic': { hidden: false }, 'k3-topic': { hidden: false } } },
        },
      ],
    },
    {
      id: 'describe',
      title: 'describe로 읽기',
      detail: [
        '첫 줄은 토픽 요약이다. TopicId는 이름과 별개인 고유 ID라, 같은 이름으로 지웠다 다시 만들면 바뀐다. Configs에는 기본값이 아닌 설정이 나온다. ELR(KIP-966)이 켜진 Kafka 4.x 클러스터는 컨트롤러가 min.insync.replicas를 클러스터 수준 동적 설정(기본값 1)으로 적어 두므로, 토픽에 따로 적지 않았어도 Configs에 함께 보인다. 토픽 자체에 적힌 설정은 아직 없다.',
        '파티션 줄의 Leader는 읽기와 쓰기를 받는 브로커, Replicas는 사본이 있는 브로커 목록(첫째가 선호 리더), Isr는 리더를 따라잡은 사본이다. Elr와 LastKnownElr는 ISR이 min.insync.replicas 아래로 줄었을 때 리더가 될 자격을 지키는 목록(KIP-966)이고 지금은 비어 있다.',
        '--under-replicated-partitions처럼 걸러 보는 옵션도 있다. 문제가 없으면 아무것도 나오지 않는다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic orders`,
            note: 'TopicId와 리더 배치는 실행마다 다르다',
            output:
              'Topic: orders\tTopicId: 6ioZkR2tTumQ77kREAoF6A\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: min.insync.replicas=1\n\tTopic: orders\tPartition: 0\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,2,3\tElr: \tLastKnownElr: \n\tTopic: orders\tPartition: 1\tLeader: 2\tReplicas: 2,3,1\tIsr: 2,3,1\tElr: \tLastKnownElr: \n\tTopic: orders\tPartition: 2\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1,2\tElr: \tLastKnownElr: ',
          },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --under-replicated-partitions`, note: '사본이 모자란 파티션만 보여 준다. 지금은 빈 출력이 정상이다' },
          {
            cmd: `${T}/kafka-configs.sh ${BS} --entity-type brokers --entity-default --describe`,
            note: 'min.insync.replicas가 어디에 적혀 있는지 본다',
            output: 'Default configs for brokers in the cluster are:\n  min.insync.replicas=1 sensitive=false synonyms={DYNAMIC_DEFAULT_BROKER_CONFIG:min.insync.replicas=1}',
          },
        ],
        check: 'Replicas와 Isr가 파티션마다 같고, under-replicated 출력이 비어 있고, 클러스터 기본 설정에 min.insync.replicas=1이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k1', kind: 'request', label: 'DescribeTopics', description: '아무 브로커나 클러스터 메타데이터를 들고 있어 바로 답한다' },
        { id: 'e2', time: '0.01s', from: 'k1', to: 'mac', kind: 'response', label: 'Leader · Isr', description: '파티션마다 리더, 사본 목록, ISR을 돌려준다', apply: { nodes: { topic: { items: [{ id: 'p0', label: 'P0 리더 1 · ISR 1,2,3' }, { id: 'p1', label: 'P1 리더 2 · ISR 2,3,1' }, { id: 'p2', label: 'P2 리더 3 · ISR 3,1,2' }] } } } },
        { id: 'e3', time: '1s', from: 'mac', to: 'k1', kind: 'request', label: 'URP 조회', description: '모든 토픽의 메타데이터를 받아 Isr가 Replicas보다 짧은 파티션만 거른다' },
        { id: 'e4', time: '1.01s', from: 'k1', to: 'mac', kind: 'response', label: '빈 목록', description: '모든 파티션의 ISR이 가득 차 있어 걸러진 파티션이 없다', apply: { nodes: { topic: { sublabel: '파티션 3 · 복제 3 · URP 0' } } } },
      ],
    },
    {
      id: 'partitions',
      title: '파티션 늘리기',
      detail: [
        '--alter --partitions 6으로 파티션을 늘린다. 기존 파티션의 데이터는 그대로 두고 빈 파티션 3, 4, 5가 새로 생긴다. 성공하면 아무것도 출력하지 않는다.',
        '키가 있는 레코드는 hash(key) % 파티션 수로 파티션이 정해진다. 파티션 수가 3에서 6으로 바뀌면 같은 키가 이제 다른 파티션으로 갈 수 있다. 키별 순서가 중요한 토픽은 처음부터 넉넉하게 만든다.',
        '파티션은 줄일 수 없다. 2로 줄이려 하면 컨트롤러가 거절한다.',
      ],
      note: '파티션을 줄이려면 새 토픽을 만들어 옮기는 수밖에 없다.',
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --alter --topic orders --partitions 6`, note: '성공하면 아무것도 출력하지 않는다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --topic orders | head -n 1`, output: 'Topic: orders\tTopicId: 6ioZkR2tTumQ77kREAoF6A\tPartitionCount: 6\tReplicationFactor: 3\tConfigs: min.insync.replicas=1' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --alter --topic orders --partitions 2`,
            note: '줄이기는 거절된다. 같은 내용의 ERROR 로그 줄이 뒤따르고 종료 코드는 1이다',
            output: 'Error while executing topic command : The topic orders currently has 6 partition(s); 2 would not be an increase.\n[2026-12-18 15:29:13,649] ERROR org.apache.kafka.common.errors.InvalidPartitionsException: The topic orders currently has 6 partition(s); 2 would not be an increase.\n (org.apache.kafka.tools.TopicCommand)',
          },
        ],
        check: 'PartitionCount가 6이 되고, 2로 줄이는 명령은 Error while executing topic command로 끝나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'CreatePartitions', description: '파티션 수를 6으로 늘려 달라고 요청한다' },
        { id: 'e2', time: '0.05s', from: 'quorum', to: 'topic', kind: 'control', label: '+P3 · P4 · P5', description: '빈 파티션 셋이 새로 생긴다. 기존 데이터는 옮겨지지 않는다', apply: { nodes: { topic: { sublabel: '파티션 6 · 복제 3', items: parts(6, 3) } } } },
        { id: 'e3', time: '1s', from: 'mac', to: 'quorum', kind: 'request', label: 'partitions 2', description: '파티션을 2로 줄여 달라고 요청한다' },
        { id: 'e4', time: '1.01s', from: 'quorum', to: 'mac', kind: 'error', label: 'InvalidPartitions', description: '파티션 수는 늘릴 수만 있어 컨트롤러가 거절한다' },
      ],
    },
    {
      id: 'config',
      title: '토픽 설정 바꾸기',
      detail: [
        '토픽 설정은 브로커 기본값을 토픽 단위로 덮어쓴다. kafka-configs --alter --add-config로 orders의 retention.ms를 하루(86400000)로 바꾼다. 브로커를 재시작하지 않아도 바로 적용된다.',
        '--describe는 이 토픽에 동적으로 적은 설정만 보여 준다. min.insync.replicas는 토픽이 아니라 클러스터 수준에 적혀 있어 여기에는 나오지 않는다. synonyms에는 이 값이 어디서 왔는지가 우선순위 순서로 나온다. 토픽 설정이 먼저고, 없으면 브로커 설정, 마지막이 기본값이다. --delete-config로 지우면 다시 브로커 기본값(log.retention.hours=168, 7일)을 따른다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-configs.sh ${BS} --entity-type topics --entity-name orders --alter --add-config retention.ms=86400000`, output: 'Completed updating config for topic orders.' },
          {
            cmd: `${T}/kafka-configs.sh ${BS} --entity-type topics --entity-name orders --describe`,
            note: 'retention.ms는 브로커 쪽에 따로 적힌 값이 없어 synonyms에 토픽 설정 하나만 나온다',
            output: 'Dynamic configs for topic orders are:\n  retention.ms=86400000 sensitive=false synonyms={DYNAMIC_TOPIC_CONFIG:retention.ms=86400000}',
          },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --topic orders | head -n 1`, output: 'Topic: orders\tTopicId: 6ioZkR2tTumQ77kREAoF6A\tPartitionCount: 6\tReplicationFactor: 3\tConfigs: min.insync.replicas=1,retention.ms=86400000' },
          { cmd: `${T}/kafka-configs.sh ${BS} --entity-type topics --entity-name orders --alter --delete-config retention.ms`, output: 'Completed updating config for topic orders.' },
        ],
        check: 'describe의 Configs에 retention.ms=86400000이 보였다가, delete-config 뒤에는 min.insync.replicas=1만 남으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'IncrementalAlterConfigs', description: 'orders의 retention.ms를 하루로 바꾼다' },
        { id: 'e2', time: '0.02s', from: 'quorum', to: 'quorum', kind: 'data', label: 'ConfigRecord', description: '설정 변경도 메타데이터 로그에 기록되고 모든 브로커에 퍼진다', apply: { nodes: { quorum: { items: [{ id: 't', label: 'TopicRecord orders' }, { id: 'c', label: 'retention.ms=1일', tone: 'new' }] } } } },
        { id: 'e3', time: '0.05s', from: 'quorum', to: 'topic', kind: 'control', label: '즉시 적용', description: '브로커 재시작 없이 다음 리텐션 검사부터 하루 기준으로 지운다', apply: { nodes: { topic: { sublabel: '파티션 6 · 보관 1일' } } } },
        { id: 'e4', time: '5s', from: 'mac', to: 'quorum', kind: 'request', label: 'delete-config', description: '토픽 설정을 지워 브로커 기본값 7일로 되돌린다', apply: { nodes: { topic: { sublabel: '파티션 6 · 복제 3' }, quorum: { items: [{ id: 't', label: 'TopicRecord orders' }] } } } },
      ],
    },
    {
      id: 'delete',
      title: '토픽 지우기',
      detail: [
        '--delete로 토픽을 지운다. 컨트롤러가 메타데이터에서 토픽을 지우고, 브로커들은 파티션 디렉터리 이름에 -delete를 붙였다가 잠시 뒤 실제로 지운다. 성공하면 아무것도 출력하지 않는다.',
        '토픽 삭제는 되돌릴 수 없다. 운영에서는 delete.topic.enable=false로 막아 두기도 한다. 이 장의 정리 명령은 --if-exists를 붙여 이미 지웠어도 오류가 나지 않게 했다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --delete --topic orders`, note: '성공하면 아무것도 출력하지 않는다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --list`, note: '지운 토픽이 사라졌다. 출력이 비어 있으면 된다' },
        ],
        check: '--list 출력에 orders가 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'DeleteTopics', description: 'orders 삭제를 요청한다' },
        { id: 'e2', time: '0.02s', from: 'quorum', to: 'quorum', kind: 'data', label: 'RemoveTopicRecord', description: '메타데이터 로그에 삭제를 기록한다', apply: { nodes: { quorum: { items: [{ id: 'r', label: 'RemoveTopic orders', tone: 'expired' }] } } } },
        { id: 'e3', time: '0.1s', from: 'quorum', to: 'topic', kind: 'control', label: '디렉터리 삭제', description: '브로커들이 파티션 디렉터리를 지운다', apply: { nodes: { topic: { status: 'removed' } }, edges: { 'k1-topic': { hidden: true }, 'k2-topic': { hidden: true }, 'k3-topic': { hidden: true } } } },
      ],
    },
  ],
  summary: {
    points: [
      '토픽을 만들 때 파티션 수와 복제 계수를 명시한다. 파티션 수는 컨슈머 병렬도의 상한이다.',
      'describe의 Replicas는 사본 목록, Isr는 리더를 따라잡은 사본이다. 첫째 Replicas가 선호 리더다.',
      '파티션은 늘릴 수만 있고, 늘리면 키와 파티션의 대응이 바뀐다.',
      '토픽 설정은 kafka-configs로 재시작 없이 바꾸고, 지우면 브로커 기본값으로 돌아간다.',
    ],
    commands: [
      'kafka-topics.sh --bootstrap-server kafka-1:19092 --create --topic <t> --partitions 3 --replication-factor 3',
      'kafka-topics.sh --bootstrap-server kafka-1:19092 --alter --topic <t> --partitions 6',
      'kafka-configs.sh --bootstrap-server kafka-1:19092 --entity-type topics --entity-name <t> --alter --add-config retention.ms=86400000',
    ],
  },
}

export default lesson
