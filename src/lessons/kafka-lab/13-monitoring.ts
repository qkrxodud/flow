import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const JMX = (host: string, object: string, attrs: string) =>
  `docker exec kafka-1 /opt/kafka/bin/kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://${host}:9101/jmxrmi --object-name ${object} --attributes ${attrs} --report-format properties --one-time true`

const UI_RUN = `docker run -d --name kafka-ui --network kafka-lab_default -p 8080:8080 \\
  -e KAFKA_CLUSTERS_0_NAME=lab \\
  -e KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS=kafka-1:19092,kafka-2:19092,kafka-3:19092 \\
  -e KAFKA_CLUSTERS_0_METRICS_PORT=9101 \\
  kafbat/kafka-ui:v1.5.1`

const lesson: Lesson = {
  id: 'kafka-lab-13-monitoring',
  category: 'kafka-lab',
  order: 13,
  section: 'Part4. 성능과 운영',
  title: '모니터링',
  subtitle: 'kafbat UI로 브로커·토픽·컨슈머 랙을 보고, JMX 지표를 kafka-jmx로 직접 읽은 뒤 브로커 하나를 멈춰 경보 신호를 확인한다',
  related: ['kafka-consumer-lag', 'kafka-replication-isr', 'kafka-consumer-group'],
  lab: {
    prerequisites: [
      '2장의 3브로커 클러스터 kafka-lab이 떠 있을 것 (apache/kafka:4.4.0, compose에 KAFKA_JMX_PORT=9101이 들어 있다)',
      '맥의 8080 포트가 비어 있을 것',
      '터미널 탭 2개 (트래픽 단계에서 perf 프로듀서를 새 탭에서 1분 동안 돌린다)',
      '실습 폴더 ~/kafka-lab/13-monitoring',
    ],
    cleanup: [
      'docker rm -f kafka-ui',
      `${T}/kafka-topics.sh ${BS} --delete --topic mon-demo`,
      '# 카프카 실습을 모두 마쳤다면 클러스터도 지운다: cd ~/kafka-lab/02-cluster && docker compose down',
    ],
  },
  intro: {
    problem: '카프카는 문제가 생겨도 한동안 조용히 돈다. 복제본 하나가 뒤처지거나 컨슈머가 밀려도 프로듀서와 컨슈머는 오류 없이 계속 일하다가, 브로커가 하나 더 죽거나 리텐션이 지나간 뒤에야 데이터 손실로 드러난다.',
    why: [
      '브로커는 상태를 JMX MBean으로 내놓는다. 복제가 덜 된 파티션 수(UnderReplicatedPartitions), 활성 컨트롤러 수(ActiveControllerCount), 초당 유입 메시지(MessagesInPerSec) 같은 값을 주기적으로 읽어 경보를 건다. 컨슈머 랙은 그룹의 커밋 오프셋과 로그 끝 오프셋의 차이로 본다.',
      'UI 도구로는 지금도 유지되는 kafbat/kafka-ui v1.5.1(2026-11-20)을 쓴다. 널리 쓰이던 provectus/kafka-ui는 2024년 4월 v0.7.2 이후 릴리스가 없어 사실상 멈췄고, 그 개발자들이 이어 가는 커뮤니티 포크가 kafbat이다. JMX 포트를 알려 주면 브로커 지표도 함께 보여 준다.',
      'Apache Kafka 4.4.0에 든 kafka-jmx.sh(JmxTool)로 같은 지표를 CLI에서도 읽는다. 운영에서는 이 값을 Prometheus JMX Exporter 같은 수집기로 모아 대시보드와 경보를 만든다.',
    ],
    goals: ['kafbat UI를 클러스터 네트워크에 붙여 띄운다', '토픽에 트래픽을 흘리고 컨슈머 랙을 만든다', 'UI에서 브로커, 토픽, 컨슈머 랙을 읽는다', 'kafka-jmx로 핵심 JMX 지표를 읽는다', '브로커를 멈춰 UnderReplicatedPartitions가 오르는 것을 본다'],
  },
  nodes: [
    { id: 'net', label: 'kafka-lab', kind: 'network', x: 600, y: 410, w: 780, h: 360, sublabel: 'kafka-lab_default', status: 'idle' },
    { id: 'browser', label: '브라우저', kind: 'client', x: 110, y: 90, sublabel: 'localhost:8080' },
    { id: 'term', label: '맥 터미널', kind: 'client', x: 110, y: 250, w: 170, sublabel: 'docker CLI' },
    { id: 'ui', label: 'kafbat UI', kind: 'monitor', x: 380, y: 90, w: 220, sublabel: 'kafka-ui v1.5.1', status: 'hidden', items: [] },
    { id: 'jmx', label: 'kafka-jmx', kind: 'monitor', x: 700, y: 90, w: 220, sublabel: 'JmxTool · 9101', status: 'hidden', items: [] },
    { id: 'k1', label: 'kafka-1', kind: 'broker', x: 340, y: 330, w: 200, sublabel: 'JMX :9101', status: 'running' },
    { id: 'k2', label: 'kafka-2', kind: 'broker', x: 600, y: 330, w: 200, sublabel: 'JMX :9101', status: 'running' },
    { id: 'k3', label: 'kafka-3', kind: 'broker', x: 860, y: 330, w: 200, sublabel: 'JMX :9101', status: 'running' },
    { id: 'perf', label: 'producer-perf', kind: 'producer', x: 340, y: 500, w: 200, sublabel: '초당 1000건', status: 'hidden' },
    { id: 'group', label: 'mon-group', kind: 'consumer', x: 740, y: 500, w: 240, sublabel: '컨슈머 그룹', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'browser-ui', from: 'browser', to: 'ui', label: 'HTTP', hidden: true },
    { id: 'ui-k1', from: 'ui', to: 'k1', label: 'Admin · JMX', dashed: true, hidden: true },
    { id: 'ui-k2', from: 'ui', to: 'k2', dashed: true, hidden: true },
    { id: 'ui-k3', from: 'ui', to: 'k3', dashed: true, hidden: true },
    { id: 'jmx-k1', from: 'jmx', to: 'k1', label: 'RMI', dashed: true, hidden: true },
    { id: 'perf-k1', from: 'perf', to: 'k1', hidden: true },
    { id: 'k2-group', from: 'k2', to: 'group', hidden: true },
  ],
  steps: [
    {
      id: 'ui',
      title: 'kafbat UI 띄우기',
      detail: [
        'UI 컨테이너를 2장의 compose가 만든 네트워크 kafka-lab_default에 붙여 띄운다. 같은 네트워크라 브로커를 kafka-1:19092 같은 이름으로 부르고, 각 브로커의 JMX 포트 9101에도 닿는다.',
        '2장의 compose에 이미 KAFKA_JMX_PORT=9101과 KAFKA_JMX_HOSTNAME=kafka-N을 넣어 두었다. 이미지의 시작 스크립트가 이 값으로 원격 JMX를 켠다. KAFKA_CLUSTERS_0_METRICS_PORT만 주면 kafbat은 기본 지표 수집 방식인 JMX로 브로커 지표를 읽는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/13-monitoring && cd ~/kafka-lab/13-monitoring', note: '실습 폴더로 이동한다' },
          { cmd: UI_RUN, note: '이미지를 받아 띄운다. 처음이면 pull 진행 줄이 먼저 나오고, 마지막 줄은 64자 컨테이너 ID다', output: "Unable to find image 'kafbat/kafka-ui:v1.5.1' locally\nv1.5.1: Pulling from kafbat/kafka-ui\n...\nStatus: Downloaded newer image for kafbat/kafka-ui:v1.5.1\n9c4e2f1a7b3d5e8f0a1b2c3d4e5f60718293a4b5c6d7e8f9012a3b4c5d6e7f80" },
          { cmd: 'open http://localhost:8080', note: '20초쯤 뒤에 브라우저로 연다' },
        ],
        check: '대시보드에 클러스터 lab이 online으로 보이고 Brokers가 3이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'term', to: 'ui', kind: 'command', label: 'docker run', description: 'kafbat UI 컨테이너가 kafka-lab_default 네트워크에 붙어 뜬다', apply: { nodes: { ui: { status: 'running' } } } },
        {
          id: 'e2',
          time: '15s',
          from: 'ui',
          to: 'k1',
          kind: 'request',
          label: 'Admin API',
          description: '부트스트랩 서버로 클러스터 메타데이터를 읽고, 브로커마다 JMX 9101에 붙는다',
          apply: { edges: { 'ui-k1': { hidden: false }, 'ui-k2': { hidden: false }, 'ui-k3': { hidden: false } }, nodes: { ui: { items: [{ id: 'b', label: 'Brokers 3 · online', tone: 'committed' }] } } },
        },
        { id: 'e3', time: '20s', from: 'browser', to: 'ui', kind: 'request', label: 'localhost:8080', description: '맥의 브라우저로 대시보드를 연다', apply: { edges: { 'browser-ui': { hidden: false } } } },
      ],
    },
    {
      id: 'traffic',
      title: '트래픽과 컨슈머 랙 만들기',
      detail: [
        '볼거리가 있도록 토픽 mon-demo에 초당 1000건씩 1분 동안 흘린다. 이 명령은 1분 동안 터미널을 잡고 있으므로 새 터미널 탭에서 돌린다.',
        '그동안 컨슈머 그룹 mon-group이 2000건만 읽고 끝나게 한다. 그룹은 읽은 위치를 커밋하고 사라지므로, 로그 끝 오프셋과의 차이가 랙으로 남고 프로듀서가 계속 쓰는 동안 커진다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic mon-demo`, output: 'Created topic mon-demo.' },
          { cmd: `${T}/kafka-producer-perf-test.sh ${BS} --topic mon-demo --num-records 60000 --record-size 200 --throughput 1000`, note: '새 터미널 탭에서 돌린다. 1분쯤 걸린다' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic mon-demo --group mon-group --from-beginning --max-messages 2000 > /dev/null`, note: '원래 터미널에서 돌린다. 2000건을 읽고 끝난다. 실행할 때 stderr에 KIP-848 안내 줄(The consumer rebalance protocol (KIP-848) is production-ready! ...)이 찍히는데 오류가 아니다' },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group mon-group`,
            note: '파티션마다 CURRENT-OFFSET, LOG-END-OFFSET, LAG 열을 본다. 첫 줄의 활성 멤버 없음 안내는 stderr로 나온다. 숫자는 실행 시점마다 다르다',
            output: "Consumer group 'mon-group' has no active members.\n\nGROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID\nmon-group       mon-demo        0          402             1368            966             -               -               -\nmon-group       mon-demo        1          347             1256            909             -               -               -\nmon-group       mon-demo        2          1251            1670            419             -               -               -",
          },
        ],
        check: 'LAG 열의 값이 0보다 크고, 몇 초 뒤 다시 실행하면 더 커지면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'perf', to: 'k1', kind: 'message', label: '1000건/s', description: 'perf 프로듀서가 초당 1000건씩 mon-demo에 쓴다', apply: { nodes: { perf: { status: 'running' } }, edges: { 'perf-k1': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'k2', to: 'group', kind: 'message', label: '2000건', description: 'mon-group이 2000건을 읽고 오프셋을 커밋한 뒤 끝난다', apply: { nodes: { group: { status: 'running', items: [{ id: 'c', label: '커밋 2000' }] } }, edges: { 'k2-group': { hidden: false } } } },
        { id: 'e3', time: '30s', from: 'group', to: 'group', kind: 'control', label: '랙 증가', description: '그룹은 멈췄고 로그 끝은 계속 늘어 랙이 커진다', apply: { nodes: { group: { status: 'stopped', items: [{ id: 'c', label: '커밋 2000' }, { id: 'l', label: '랙 28000', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'read',
      title: 'UI에서 상태 읽기',
      detail: [
        'Brokers 화면에서 브로커 셋과 활성 컨트롤러를 본다. 브로커를 누르면 JMX에서 읽은 지표와 로그 디렉터리 크기가 나온다. Topics 화면의 mon-demo에서는 파티션별 리더, 복제본, ISR과 초당 유입량을 본다.',
        'Consumers 화면의 mon-group은 상태가 EMPTY(활성 멤버 없음)이고, 파티션별 랙이 보인다. 운영에서 가장 먼저 보는 숫자가 이 랙이다. 계속 늘면 컨슈머가 유입을 못 따라가는 것이다.',
      ],
      lab: {
        commands: [
          { cmd: 'open http://localhost:8080/ui/clusters/lab/consumer-groups', note: 'UI의 Consumers 화면을 바로 연다. 메뉴에서 들어가도 된다' },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group mon-group --state`,
            note: '같은 그룹의 상태를 CLI로 본다. 멤버가 없어 ASSIGNMENT-STRATEGY는 -다',
            output: "Consumer group 'mon-group' has no active members.\n\nGROUP           COORDINATOR (ID)          ASSIGNMENT-STRATEGY  STATE                #MEMBERS\nmon-group       kafka-3:19092  (3)        -                    Empty                0",
          },
        ],
        check: 'CLI의 STATE가 Empty, #MEMBERS가 0이고, UI의 mon-group 랙이 CLI의 LAG 합계와 비슷하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'ui', kind: 'request', label: 'Brokers · Topics', description: '브로커 셋, 활성 컨트롤러, 토픽의 파티션과 ISR을 본다', apply: { nodes: { ui: { items: [{ id: 'b', label: 'Brokers 3 · online' }, { id: 't', label: 'mon-demo · ISR 3/3' }] } } } },
        { id: 'e2', time: '5s', from: 'ui', to: 'k1', kind: 'request', label: 'ListOffsets', description: 'UI가 그룹의 커밋 오프셋과 로그 끝 오프셋을 읽어 랙을 계산한다' },
        { id: 'e3', time: '5s', from: 'ui', to: 'browser', kind: 'response', label: '랙', description: 'Consumers 화면에 mon-group의 파티션별 랙이 나온다', apply: { nodes: { ui: { items: [{ id: 'b', label: 'Brokers 3 · online' }, { id: 't', label: 'mon-demo · ISR 3/3' }, { id: 'g', label: 'mon-group 랙', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'jmx',
      title: 'JMX 지표를 직접 읽기',
      detail: [
        'kafka-jmx.sh는 JMX URL과 MBean 이름을 받아 속성 값을 찍는다. --one-time true면 한 번만 읽고 끝나고, --report-format properties면 키=값 줄로 나온다. 연결 안내 한 줄은 표준 오류로 나온다.',
        '경보에 쓰는 대표 지표는 셋이다. UnderReplicatedPartitions는 0이어야 하고, ActiveControllerCount는 클러스터 전체에서 합이 정확히 1이어야 하며, MessagesInPerSec는 평소 유입량의 기준선이 된다.',
      ],
      lab: {
        commands: [
          {
            cmd: JMX('kafka-1', 'kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions', 'Value'),
            note: 'time 값은 실행 시각(밀리초)이다',
            output: 'Trying to connect to JMX url: service:jmx:rmi:///jndi/rmi://kafka-1:9101/jmxrmi\ntime=1797593615198\nkafka.server:type=ReplicaManager,name=UnderReplicatedPartitions:Value=0',
          },
          {
            cmd: `for h in kafka-1 kafka-2 kafka-3; do ${JMX('$h', 'kafka.controller:type=KafkaController,name=ActiveControllerCount', 'Value')} 2>/dev/null | grep Value; done`,
            note: '세 노드 중 지금의 리더 컨트롤러만 1이다',
            output: 'kafka.controller:type=KafkaController,name=ActiveControllerCount:Value=0\nkafka.controller:type=KafkaController,name=ActiveControllerCount:Value=1\nkafka.controller:type=KafkaController,name=ActiveControllerCount:Value=0',
          },
          {
            cmd: `${JMX('kafka-1', 'kafka.server:type=BrokerTopicMetrics,name=MessagesInPerSec', 'Count,OneMinuteRate')} 2>/dev/null`,
            note: 'Count는 브로커 시작 뒤 kafka-1이 리더로 받은 누적 건수, OneMinuteRate는 최근 1분의 초당 건수를 지수 가중 평균한 값이다. 값은 실행 시점마다 다르다',
            output: 'time=1797593620473\nkafka.server:type=BrokerTopicMetrics,name=MessagesInPerSec:Count=20043\nkafka.server:type=BrokerTopicMetrics,name=MessagesInPerSec:OneMinuteRate=312.0060493236761',
          },
        ],
        check: 'UnderReplicatedPartitions가 0이고, ActiveControllerCount의 합이 1이고, MessagesInPerSec의 Count가 0보다 크면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'jmx', to: 'k1', kind: 'request', label: 'RMI :9101', description: 'JmxTool이 kafka-1의 JMX에 붙는다', apply: { nodes: { jmx: { status: 'running' } }, edges: { 'jmx-k1': { hidden: false } } } },
        { id: 'e2', time: '0.2s', from: 'k1', to: 'jmx', kind: 'response', label: 'URP 0', description: '복제가 덜 된 파티션이 없다', apply: { nodes: { jmx: { items: [{ id: 'u', label: 'URP 0', tone: 'committed' }] } } } },
        { id: 'e3', time: '1s', from: 'k2', to: 'jmx', kind: 'response', label: '예: kafka-2 · Active 1', description: '리더 컨트롤러인 노드만 1을 돌려준다. 어느 노드가 리더인지는 실행마다 다르다', apply: { nodes: { jmx: { items: [{ id: 'u', label: 'URP 0', tone: 'committed' }, { id: 'a', label: '활성 컨트롤러 합 1' }] } } } },
      ],
    },
    {
      id: 'alert',
      title: '브로커를 멈춰 경보 신호 보기',
      detail: [
        'kafka-3을 멈추면 그 브로커에 복제본이 있던 파티션의 ISR이 2로 줄어, 리더 쪽에서 UnderReplicatedPartitions가 0보다 커진다.',
        'docker stop은 정상 종료라 컨트롤러가 곧바로 kafka-3을 ISR에서 뺀다. 갑자기 죽은 경우에는 broker.session.timeout.ms(기본 9초)나 replica.lag.time.max.ms(기본 30초)가 지나야 빠진다.',
        '실제 운영이라면 이 순간 경보가 울려야 한다. UI의 Brokers 화면에서도 브로커가 둘로 준다.',
        'kafka-3을 다시 띄우면 팔로워가 리더를 따라잡아 ISR에 돌아오고 지표가 0으로 내려간다. 따라잡는 동안의 시간이 곧 다시 위험에 노출된 시간이다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker stop kafka-3', output: 'kafka-3' },
          { cmd: `sleep 10 && ${JMX('kafka-1', 'kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions', 'Value')} 2>/dev/null | grep Value`, note: '값은 kafka-1이 리더인 파티션 수에 따라 다르다. __consumer_offsets 같은 내부 토픽 파티션도 센다. 0이면 몇 초 뒤 다시 읽는다', output: 'kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions:Value=34' },
          { cmd: 'docker start kafka-3', output: 'kafka-3' },
          { cmd: `sleep 20 && ${JMX('kafka-1', 'kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions', 'Value')} 2>/dev/null | grep Value`, output: 'kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions:Value=0' },
        ],
        check: '멈춘 동안 Value가 0보다 컸다가, 다시 띄운 뒤 0으로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'k3', to: 'k3', kind: 'error', label: 'docker stop', description: 'kafka-3이 멈춘다', apply: { nodes: { k3: { status: 'stopped' } }, edges: { 'ui-k3': { hidden: true } } } },
        { id: 'e2', time: '1s', from: 'k1', to: 'k1', kind: 'control', label: 'ISR 축소', description: '정상 종료라 컨트롤러가 kafka-3을 곧바로 ISR에서 뺀다', apply: { nodes: { k1: { sublabel: 'URP > 0' } } } },
        { id: 'e3', time: '10s', from: 'k1', to: 'jmx', kind: 'response', label: 'URP > 0', description: 'UnderReplicatedPartitions가 0보다 커진다. 경보 조건이다', apply: { nodes: { jmx: { items: [{ id: 'u', label: 'URP > 0', tone: 'warn' }, { id: 'a', label: '활성 컨트롤러 합 1' }] }, ui: { items: [{ id: 'b', label: 'Brokers 2 · 1 offline', tone: 'warn' }] } } } },
        { id: 'e4', time: '15s', from: 'k3', to: 'k1', kind: 'replicate', label: '따라잡기', description: 'kafka-3이 다시 떠서 리더에게서 밀린 레코드를 가져온다', apply: { nodes: { k3: { status: 'running' } }, edges: { 'ui-k3': { hidden: false } } } },
        { id: 'e5', time: '35s', from: 'k1', to: 'jmx', kind: 'response', label: 'URP 0', description: 'ISR에 돌아와 지표가 0이 된다', apply: { nodes: { k1: { sublabel: 'JMX :9101' }, jmx: { items: [{ id: 'u', label: 'URP 0', tone: 'committed' }, { id: 'a', label: '활성 컨트롤러 합 1' }] }, ui: { items: [{ id: 'b', label: 'Brokers 3 · online', tone: 'committed' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'kafbat/kafka-ui는 지금 유지되는 커뮤니티 UI다. 클러스터 네트워크에 붙이고 JMX 포트를 알려 주면 브로커 지표까지 보여 준다.',
      '경보의 기본은 UnderReplicatedPartitions가 0, ActiveControllerCount 합이 1, OfflinePartitionsCount가 0인지 보는 것이다.',
      '컨슈머 랙은 커밋 오프셋과 로그 끝 오프셋의 차이다. 계속 늘면 처리량이 유입을 못 따라가는 것이다.',
      'kafka-jmx.sh로 같은 MBean을 CLI에서 읽을 수 있다. 운영에서는 수집기로 모아 대시보드와 경보를 만든다.',
    ],
    commands: [
      'docker run -d --name kafka-ui --network kafka-lab_default -p 8080:8080 -e KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS=kafka-1:19092 kafbat/kafka-ui:v1.5.1',
      'kafka-jmx.sh --jmx-url service:jmx:rmi:///jndi/rmi://<host>:9101/jmxrmi --object-name <mbean> --one-time true',
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --describe --group <group>',
    ],
  },
}

export default lesson
