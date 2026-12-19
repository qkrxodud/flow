import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const PRODUCE = (acks: string, text: string) =>
  `echo "${text}" | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic acks-test --request-required-acks ${acks}`

const lesson: Lesson = {
  id: 'kafka-lab-09-acks-min-isr',
  category: 'kafka-lab',
  order: 9,
  section: 'Part3. 신뢰성',
  title: 'acks와 min.insync.replicas',
  subtitle: 'ISR을 한 개로 줄여 acks=all 쓰기가 NOT_ENOUGH_REPLICAS로 거절되고 acks=1은 통과하는 차이를 직접 본다',
  related: ['kafka-acks', 'kafka-replication-isr', 'kafka-delivery-semantics'],
  lab: {
    prerequisites: [
      '2장의 3브로커 클러스터가 떠 있을 것 (kafka-1, kafka-2, kafka-3 모두 Up)',
      '8장에서 본 ISR과 리더 이동',
      'Apache Kafka 4.4.0 (apache/kafka:4.4.0)',
      '실습 폴더 ~/kafka-lab/09-acks-min-isr',
    ],
    cleanup: ['docker start kafka-3', `${T}/kafka-topics.sh ${BS} --delete --topic acks-test`],
  },
  intro: {
    problem: '프로듀서가 "보냈다"고 믿은 레코드가 리더 혼자만 가진 채 리더가 죽으면, 그 레코드는 사라진다. 얼마나 많은 복제본이 받아야 성공으로 칠지 정하지 않으면 손실 여부를 알 수 없다.',
    why: [
      '프로듀서의 acks는 리더가 언제 성공을 응답할지 정한다. acks=1은 리더가 자기 로그에 쓰면 응답하고, acks=all(-1)은 ISR 전체가 받은 뒤 응답한다. 카프카 3.0부터 acks=all이 기본값이다.',
      '그런데 ISR이 리더 하나로 줄면 acks=all도 리더 하나만 받으면 성공이 된다. min.insync.replicas는 acks=all 쓰기에 필요한 ISR의 최소 크기다. ISR이 이보다 작으면 리더가 쓰기를 거절한다(NOT_ENOUGH_REPLICAS). acks=1이나 acks=0 쓰기에는 적용되지 않는다.',
      '이 장은 Apache Kafka 4.4.0의 3브로커 클러스터(2장)에서 실습한다. 콘솔 프로듀서의 --request-required-acks 기본값은 -1(all)이다.',
    ],
    goals: ['복제본 둘, min.insync.replicas=2인 토픽을 만든다', '브로커 하나를 멈춰 ISR을 하나로 줄인다', 'acks=all은 거절되고 acks=1은 통과한다', '브로커를 되살리면 acks=all이 다시 통과한다'],
  },
  nodes: [
    { id: 'net', label: '도커 네트워크', kind: 'network', x: 600, y: 400, w: 760, h: 360, sublabel: 'kafka-lab_default' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker CLI' },
    { id: 'quorum', label: '메타데이터 쿼럼', kind: 'controller', x: 600, y: 110, w: 260, sublabel: 'voters 1, 2, 3' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 120, y: 330, w: 180, sublabel: 'acks=all', status: 'hidden' },
    { id: 'k1', label: 'kafka-1', kind: 'broker', x: 380, y: 330, w: 220, sublabel: 'acks-test-0 리더', status: 'running', items: [] },
    { id: 'k2', label: 'kafka-2', kind: 'broker', x: 620, y: 480, w: 200, sublabel: '복제본 없음', status: 'running' },
    { id: 'k3', label: 'kafka-3', kind: 'broker', x: 840, y: 330, w: 220, sublabel: 'acks-test-0 팔로워', status: 'running', items: [] },
  ],
  edges: [
    { id: 'k1-quorum', from: 'k1', to: 'quorum', dashed: true },
    { id: 'k2-quorum', from: 'k2', to: 'quorum', dashed: true },
    { id: 'k3-quorum', from: 'k3', to: 'quorum', dashed: true },
    { id: 'producer-k1', from: 'producer', to: 'k1', hidden: true },
    { id: 'k1-k3', from: 'k1', to: 'k3', label: 'fetch', hidden: true },
  ],
  steps: [
    {
      id: 'topic',
      title: '복제본 둘, 최소 ISR 둘',
      detail: [
        '--replica-assignment 1:3은 파티션 하나의 복제본을 브로커 1과 3에 둔다. 첫째인 1이 리더다. 복제본 위치를 고정해야 어느 브로커를 멈출지 정확히 고를 수 있다.',
        'min.insync.replicas=2는 acks=all 쓰기에 ISR 두 개가 필요하다는 뜻이다. 복제본이 둘뿐이니 하나만 죽어도 acks=all 쓰기가 막힌다.',
        '운영에서는 흔히 복제 계수 3, min.insync.replicas=2로 둔다. 그러면 브로커 하나가 죽어도 acks=all 쓰기가 계속된다.',
        '옵션 없이 만든 토픽은 클러스터 수준 기본값 min.insync.replicas=1을 따른다. ELR이 켜진 Kafka 4.x에서는 컨트롤러가 이 값을 클러스터 수준 동적 설정으로 적어 두어 3장 describe의 Configs에도 보였다. 이 값으로는 ISR이 리더 하나뿐이어도 acks=all이 통과한다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/09-acks-min-isr && cd ~/kafka-lab/09-acks-min-isr', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic acks-test --replica-assignment 1:3 --config min.insync.replicas=2`, output: 'Created topic acks-test.' },
          {
            cmd: `${T}/kafka-topics.sh ${BS} --describe --topic acks-test`,
            note: 'TopicId는 실행마다 다르다',
            output: 'Topic: acks-test\tTopicId: P2v8kXwTQ6yR0bN4mL1sZa\tPartitionCount: 1\tReplicationFactor: 2\tConfigs: min.insync.replicas=2\n\tTopic: acks-test\tPartition: 0\tLeader: 1\tReplicas: 1,3\tIsr: 1,3\tElr: \tLastKnownElr: ',
          },
          { cmd: PRODUCE('all', 'first'), note: 'ISR이 둘이라 acks=all이 통과한다. 성공하면 아무것도 출력하지 않는다' },
        ],
        check: 'Replicas와 Isr가 1,3이고 Configs에 min.insync.replicas=2가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'quorum', kind: 'request', label: 'CreateTopics', description: '복제본을 브로커 1과 3에 두고 min.insync.replicas=2를 건다', apply: { nodes: { k1: { status: 'leader', items: [{ id: 'isr', label: 'ISR 1,3' }] }, k3: { status: 'follower' } }, edges: { 'k1-k3': { hidden: false } } } },
        { id: 'e2', time: '1s', from: 'producer', to: 'k1', kind: 'message', label: 'acks=all', description: '리더 1이 쓰고 팔로워 3이 가져갈 때까지 기다린다', apply: { nodes: { producer: { status: 'running' } }, edges: { 'producer-k1': { hidden: false } } } },
        { id: 'e3', time: '1.01s', from: 'k3', to: 'k1', kind: 'replicate', label: 'fetch', description: 'ISR 둘이 모두 받아 하이 워터마크가 오른다' },
        { id: 'e4', time: '1.02s', from: 'k1', to: 'producer', kind: 'ack', label: '성공', description: 'ISR 2개 ≥ min.insync.replicas 2라 성공을 응답한다', apply: { nodes: { k1: { items: [{ id: 'isr', label: 'ISR 1,3' }, { id: 'r0', label: '#0 first', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'shrink',
      title: '팔로워를 멈춰 ISR을 하나로',
      detail: [
        'kafka-3을 멈추면 컨트롤러가 node 3을 ISR에서 뺀다. 이제 ISR은 리더 1 하나다. 리더는 살아 있으므로 파티션은 여전히 온라인이다.',
        '왜 브로커 둘(2와 3)을 멈추지 않을까. 셋 모두 메타데이터 쿼럼의 투표자라, 둘이 멈추면 과반이 무너져 컨트롤러가 ISR 변경조차 기록하지 못한다. 그래서 복제본을 1과 3에만 두고 3 하나만 멈춘다.',
      ],
      note: '카프카 4.x는 ELR(Eligible Leader Replicas, KIP-966)이 기본으로 켜져 있다. ISR이 min.insync.replicas보다 작아지면 빠진 복제본이 Elr 열에 기록되고, 그동안 하이 워터마크가 오르지 않는다. 데이터를 다 가진 복제본을 나중에 리더 후보로 쓰기 위한 장치다.',
      lab: {
        commands: [
          { cmd: 'docker stop kafka-3', output: 'kafka-3' },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --topic acks-test | grep Isr`, note: 'Isr가 1 하나로 줄고 node 3이 Elr로 옮겨졌는지 본다', output: '\tTopic: acks-test\tPartition: 0\tLeader: 1\tReplicas: 1,3\tIsr: 1\tElr: 3\tLastKnownElr: ' },
        ],
        check: 'Leader는 1 그대로이고 Isr가 1, Elr가 3이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k3', kind: 'command', label: 'docker stop', description: 'kafka-3에 SIGTERM을 보낸다' },
        { id: 'e2', time: '0.1s', from: 'k3', to: 'quorum', kind: 'control', label: 'controlled shutdown', description: 'kafka-3이 컨트롤러에 종료를 알리고 멈춘다', apply: { nodes: { k3: { status: 'stopped' } }, edges: { 'k1-k3': { hidden: true }, 'k3-quorum': { hidden: true } } } },
        { id: 'e3', time: '0.3s', from: 'quorum', to: 'k1', kind: 'control', label: 'ISR → 1', description: '컨트롤러가 node 3을 ISR에서 빼고 Elr에 기록한다. ISR은 리더 1만 남는다', apply: { nodes: { k1: { items: [{ id: 'isr', label: 'ISR 1 · Elr 3', tone: 'warn' }, { id: 'r0', label: '#0 first' }] } } } },
      ],
    },
    {
      id: 'reject',
      title: 'acks=all은 거절된다',
      detail: [
        'acks=all로 보내면 리더가 ISR 크기(1)를 min.insync.replicas(2)와 비교하고, 로그에 쓰지 않은 채 NOT_ENOUGH_REPLICAS로 응답한다.',
        '이 오류는 재시도할 수 있는(retriable) 오류라 프로듀서는 곧바로 포기하지 않고 다시 보낸다. 콘솔 프로듀서는 재시도 횟수가 기본 3번(--message-send-max-retries)이라 몇 번 경고를 찍은 뒤 오류로 끝난다. 일반 프로듀서는 retries가 사실상 무한이라 delivery.timeout.ms(기본 120초)까지 재시도한다.',
      ],
      lab: {
        commands: [
          {
            cmd: PRODUCE('all', 'second'),
            note: '시각과 correlation id는 다르다. 경고 줄 다음에 ERROR 줄이 나온다',
            output:
              '[2026-12-18 07:21:05,114] WARN [Producer clientId=console-producer] Got error produce response with correlation id 6 on topic-partition acks-test-0, retrying (2 attempts left). Error: NOT_ENOUGH_REPLICAS (org.apache.kafka.clients.producer.internals.Sender)\n...\n[2026-12-18 07:21:05,452] ERROR Error when sending message to topic acks-test with key: null, value: 6 bytes with error: (org.apache.kafka.clients.producer.internals.ErrorLoggingCallback)\norg.apache.kafka.common.errors.NotEnoughReplicasException: Messages are rejected since there are fewer in-sync replicas than required.',
          },
        ],
        check: 'NotEnoughReplicasException으로 끝나면 된다. 레코드는 로그에 쓰이지 않았다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'k1', kind: 'message', label: 'acks=all', description: '"second"를 acks=all로 보낸다' },
        { id: 'e2', time: '0.01s', from: 'k1', to: 'producer', kind: 'error', label: 'NOT_ENOUGH_REPLICAS', description: 'ISR 1 < min.insync.replicas 2라 쓰지 않고 거절한다' },
        { id: 'e3', time: '0.35s', from: 'producer', to: 'producer', kind: 'error', label: '재시도 3회 실패', description: '세 번 다시 보내도 같은 응답이라 콘솔 프로듀서가 오류를 찍고 끝난다', apply: { nodes: { producer: { status: 'error' } } } },
      ],
    },
    {
      id: 'acks1',
      title: 'acks=1은 통과한다',
      detail: [
        'acks=1은 리더가 자기 로그에 쓰면 바로 응답하고 min.insync.replicas를 보지 않는다. 그래서 지금도 성공한다.',
        '대가가 있다. 이 레코드는 리더 1 하나에만 있다. 리더가 지금 디스크째 사라지면 이 레코드도 사라진다. acks=1은 가용성을, acks=all과 min.insync.replicas는 내구성을 우선한다.',
        '게다가 카프카 4.x에서는 ISR이 min.insync.replicas보다 작은 동안 하이 워터마크가 오르지 않는다(ELR). 그래서 third는 리더 로그에 저장됐지만 컨슈머에게는 아직 보이지 않는다. 지금 읽으면 first만 나오고 시간 초과로 끝난다. ISR이 회복된 뒤에 읽는다.',
      ],
      lab: {
        commands: [
          { cmd: PRODUCE('1', 'third'), note: '성공하면 아무것도 출력하지 않는다' },
          {
            cmd: `${T}/kafka-console-consumer.sh ${BS} --topic acks-test --from-beginning --timeout-ms 5000`,
            note: '하이 워터마크가 멈춰 있어 first만 읽히고 5초 뒤 TimeoutException 줄과 함께 끝난다. 맨 위 KIP-848 안내 줄은 오류가 아니다',
            output: 'The consumer rebalance protocol (KIP-848) is production-ready! Set group.protocol=consumer to try it out. See https://kafka.apache.org/documentation/#consumer_rebalance_protocol\nfirst\n[2026-12-18 07:21:30,188] ERROR Error processing message, terminating consumer process:  (org.apache.kafka.tools.consumer.ConsoleConsumer)\norg.apache.kafka.common.errors.TimeoutException\nProcessed a total of 1 messages',
          },
        ],
        check: '프로듀서는 성공했지만 컨슈머에는 first만 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'k1', kind: 'message', label: 'acks=1', description: '"third"를 acks=1로 보낸다', apply: { nodes: { producer: { status: 'running', sublabel: 'acks=1' } } } },
        { id: 'e2', time: '0.01s', from: 'k1', to: 'producer', kind: 'ack', label: '성공', description: '리더가 자기 로그에 쓰자마자 응답한다. 복제본은 리더 하나뿐이다', apply: { nodes: { k1: { items: [{ id: 'isr', label: 'ISR 1 · Elr 3', tone: 'warn' }, { id: 'r0', label: '#0 first' }, { id: 'r1', label: '#1 third', tone: 'warn' }] } } } },
        { id: 'e3', time: '1s', from: 'k1', to: 'k1', kind: 'control', label: 'HW 그대로', description: 'ISR 1 < min.insync.replicas 2라 하이 워터마크가 1에 머문다. third는 저장됐지만 아직 읽을 수 없다' },
      ],
    },
    {
      id: 'recover',
      title: '되살리면 다시 통과',
      detail: [
        'kafka-3을 다시 띄우면 팔로워로서 빠진 레코드(third)를 가져가고, 따라잡으면 ISR로 돌아온다. ISR이 둘이 되면 하이 워터마크가 다시 올라 third가 컨슈머에게 보이고, acks=all 쓰기도 다시 통과한다.',
        '마지막으로 이 장의 토픽을 지운다. 다음 장도 브로커 셋이 모두 떠 있어야 하므로 docker ps로 확인한다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker start kafka-3', output: 'kafka-3' },
          { cmd: `${T}/kafka-topics.sh ${BS} --describe --topic acks-test | grep Isr`, note: '십여 초 뒤에 실행한다', output: '\tTopic: acks-test\tPartition: 0\tLeader: 1\tReplicas: 1,3\tIsr: 1,3\tElr: \tLastKnownElr: ' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic acks-test --from-beginning --max-messages 2`, note: '이제 third까지 보인다. acks=all로 거절된 second는 없다', output: 'first\nthird\nProcessed a total of 2 messages' },
          { cmd: PRODUCE('all', 'fourth'), note: '이번에는 오류 없이 끝난다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --delete --topic acks-test`, note: '이 장의 토픽을 지운다' },
        ],
        check: 'Isr가 1,3으로 돌아오고, third가 읽히며, acks=all 쓰기가 오류 없이 끝나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'k3', kind: 'command', label: 'docker start', description: 'kafka-3을 다시 띄운다', apply: { nodes: { k3: { status: 'follower' } }, edges: { 'k1-k3': { hidden: false }, 'k3-quorum': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'k3', to: 'k1', kind: 'replicate', label: 'fetch #1', description: '빠진 third를 가져가 따라잡는다' },
        { id: 'e3', time: '6s', from: 'k1', to: 'quorum', kind: 'control', label: 'ISR → 1,3', description: '리더가 node 3을 ISR에 다시 넣는다. 하이 워터마크가 올라 third가 보이게 된다', apply: { nodes: { k1: { items: [{ id: 'isr', label: 'ISR 1,3', tone: 'committed' }, { id: 'r0', label: '#0 first' }, { id: 'r1', label: '#1 third' }] } } } },
        { id: 'e4', time: '10s', from: 'producer', to: 'k1', kind: 'message', label: 'acks=all', description: 'ISR 2개라 acks=all 쓰기가 다시 통과한다', apply: { nodes: { producer: { status: 'running', sublabel: 'acks=all' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'acks=1은 리더가 쓰면 응답하고, acks=all은 ISR 전체가 받은 뒤 응답한다. 3.0부터 acks=all이 기본이다.',
      'min.insync.replicas는 acks=all 쓰기에 필요한 ISR 최소 크기다. 모자라면 리더가 NOT_ENOUGH_REPLICAS로 거절한다.',
      'NOT_ENOUGH_REPLICAS는 재시도 가능한 오류라 프로듀서가 delivery.timeout.ms까지 다시 보낸다.',
      'acks=1은 ISR이 하나여도 통과하지만, 그 레코드는 리더 한 곳에만 있고, 카프카 4.x에서는 ISR이 회복될 때까지 컨슈머에게 보이지 않는다.',
      '복제 계수 3, min.insync.replicas=2, acks=all이 브로커 하나의 장애를 견디는 흔한 조합이다.',
    ],
    commands: [
      'kafka-topics.sh --bootstrap-server kafka-1:19092 --create --topic <t> --replica-assignment 1:3 --config min.insync.replicas=2',
      'kafka-console-producer.sh --bootstrap-server kafka-1:19092 --topic <t> --request-required-acks all',
    ],
  },
}

export default lesson
