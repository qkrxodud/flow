import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const PERF = (topic: string, props = '') =>
  `${T}/kafka-producer-perf-test.sh ${BS} --topic ${topic} --num-records 100000 --record-size 1000 --throughput -1${props ? ` --command-property ${props}` : ''}`

const lesson: Lesson = {
  id: 'kafka-lab-12-perf-batching',
  category: 'kafka-lab',
  order: 12,
  section: 'Part4. 성능과 운영',
  title: '배치·압축 성능 테스트',
  subtitle: 'kafka-producer-perf-test로 linger.ms, batch.size, compression.type을 바꿔 가며 처리량과 지연, 디스크 크기를 비교한다',
  related: ['kafka-batching-compression', 'kafka-acks', 'kafka-produce-consume'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터 kafka-lab이 떠 있을 것 (apache/kafka:4.4.0)', 'Docker Desktop 디스크 여유 3GB 이상 (테스트 토픽이 복제본 셋씩 쌓인다)', '실습 폴더 ~/kafka-lab/12-perf-batching'],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --topic 'perf-.*'`],
  },
  intro: {
    problem: '레코드를 하나씩 바로 보내면 요청 수가 레코드 수만큼 늘어 네트워크와 브로커가 요청 처리에 시간을 다 쓴다. 반대로 너무 오래 모으면 지연이 늘어난다. 감으로 정하면 둘 다 놓친다.',
    why: [
      '프로듀서는 파티션별 배치 버퍼에 레코드를 모았다가, batch.size(기본 16384바이트)가 차거나 linger.ms(카프카 4.0부터 기본 5ms)가 지나면 보낸다. 압축은 배치 단위로 하므로 배치가 클수록 압축도 잘 된다.',
      '카프카에 들어 있는 kafka-producer-perf-test와 kafka-consumer-perf-test로 설정을 바꿔 가며 숫자로 비교한다. 결과는 맥의 CPU와 Docker Desktop에 준 자원에 따라 크게 다르므로, 절대값보다 설정 사이의 차이를 본다.',
      'Apache Kafka 4.4.0의 perf-test 도구로 실습한다. 레코드는 1000바이트, 내용은 도구가 만드는 무작위 대문자다.',
    ],
    goals: ['기본 설정으로 처리량과 지연을 잰다', 'linger.ms와 batch.size를 키워 차이를 본다', 'lz4, zstd 압축의 처리량을 비교한다', '압축이 디스크 크기에 주는 효과를 본다', '컨슈머 쪽 처리량을 잰다'],
  },
  nodes: [
    { id: 'net', label: 'kafka-lab', kind: 'network', x: 620, y: 400, w: 740, h: 360, sublabel: '브로커 3대', status: 'idle' },
    { id: 'perfP', label: 'producer-perf', kind: 'producer', x: 110, y: 120, w: 180, sublabel: '1000B × 10만', status: 'hidden' },
    { id: 'acc', label: '배치 버퍼', kind: 'producer', x: 380, y: 120, w: 220, sublabel: 'batch · linger', status: 'hidden', items: [] },
    { id: 'leader', label: '파티션 리더', kind: 'broker', x: 460, y: 330, w: 220, sublabel: 'acks=all', status: 'hidden' },
    { id: 'log', label: '토픽 로그', kind: 'partition', x: 790, y: 330, w: 280, sublabel: 'perf-*', status: 'hidden', items: [] },
    { id: 'result', label: '측정 결과', kind: 'file', x: 790, y: 120, w: 280, sublabel: 'records/sec · 지연', items: [] },
    { id: 'perfC', label: 'consumer-perf', kind: 'consumer', x: 460, y: 500, w: 220, sublabel: '10만 건 읽기', status: 'hidden' },
  ],
  edges: [
    { id: 'p-acc', from: 'perfP', to: 'acc', hidden: true },
    { id: 'acc-leader', from: 'acc', to: 'leader', label: 'ProduceRequest', hidden: true },
    { id: 'leader-log', from: 'leader', to: 'log', hidden: true },
    { id: 'log-c', from: 'log', to: 'perfC', hidden: true },
    { id: 'c-leader', from: 'perfC', to: 'leader', label: 'Fetch', hidden: true },
  ],
  steps: [
    {
      id: 'baseline',
      title: '기본 설정으로 재기',
      detail: [
        '토픽 perf-base를 만들고, 1000바이트 레코드 10만 건을 --throughput -1(제한 없음)로 보낸다. 프로듀서 설정은 기본값 그대로다(acks=all, linger.ms=5, batch.size=16384, 압축 없음).',
        '도구는 몇 초마다 구간 통계를 찍고, 끝에 전체 결과 한 줄을 찍는다. 마지막 줄의 records/sec, MB/sec, 평균·최대 지연, 50·95·99·99.9 백분위 지연을 적어 둔다. 숫자는 환경마다 다르다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/12-perf-batching && cd ~/kafka-lab/12-perf-batching', note: '실습 폴더로 이동한다. 결과를 적어 둘 메모 파일을 여기에 두면 좋다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic perf-base --partitions 3`, output: 'Created topic perf-base.' },
          {
            cmd: PERF('perf-base'),
            note: '마지막 줄이 전체 결과다. 아래 숫자는 형식 예시다',
            output: '57421 records sent, 11484.2 records/sec (10.95 MB/sec), 1932.4 ms avg latency, 2810.0 ms max latency.\n100000 records sent, 13227.513228 records/sec (12.61 MB/sec), 1786.12 ms avg latency, 2810.00 ms max latency, 1745 ms 50th, 2580 ms 95th, 2702 ms 99th, 2791 ms 99.9th.',
          },
        ],
        check: '마지막 줄에 100000 records sent와 백분위 지연이 나오면 된다. 그 줄을 메모해 둔다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'perfP', to: 'acc', kind: 'data', label: '레코드', description: '레코드를 파티션별 배치 버퍼에 넣는다. 16KB가 차거나 5ms가 지나면 배치가 준비된다', apply: { nodes: { perfP: { status: 'running' }, acc: { status: 'idle', items: [{ id: 'b', label: '배치 ≤16KB · 5ms' }] } }, edges: { 'p-acc': { hidden: false } } } },
        { id: 'e2', time: '0.01s', from: 'acc', to: 'leader', kind: 'message', label: 'ProduceRequest', description: '배치를 파티션 리더에 보낸다. acks=all이라 ISR 복제가 끝나야 응답이 온다', apply: { nodes: { leader: { status: 'running' } }, edges: { 'acc-leader': { hidden: false } } } },
        { id: 'e3', time: '0.02s', from: 'leader', to: 'log', kind: 'data', label: 'append', description: '로그에 붙고 팔로워 둘이 복제한다', apply: { nodes: { log: { status: 'idle', items: [{ id: 'base', label: 'perf-base · 압축 없음' }] } }, edges: { 'leader-log': { hidden: false } } } },
        { id: 'e4', time: '8s', from: 'perfP', to: 'result', kind: 'data', label: '전체 결과', description: '처리량과 지연 백분위를 기준값으로 적어 둔다', apply: { nodes: { result: { items: [{ id: 'r1', label: '기본 · 기준값' }] } } } },
      ],
    },
    {
      id: 'batching',
      title: 'linger.ms와 batch.size 키우기',
      detail: [
        'linger.ms를 50으로, batch.size를 256KB로 키운다. 배치 하나에 레코드가 더 많이 담기므로 같은 양을 더 적은 요청으로 보낸다. 브로커의 요청 처리와 복제 왕복이 줄어 처리량이 오르는 경우가 많다.',
        '대신 한가할 때는 레코드가 최대 50ms까지 기다린다. 지금처럼 쉬지 않고 밀어 넣는 테스트에서는 배치가 금방 차서 linger까지 기다리지 않으므로, 지연이 오히려 줄기도 한다. 부하 모양에 따라 결과가 다르다는 점이 핵심이다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic perf-batch --partitions 3`, output: 'Created topic perf-batch.' },
          {
            cmd: PERF('perf-batch', 'linger.ms=50 batch.size=262144'),
            note: '마지막 줄을 기본 설정 결과와 비교한다. 아래 숫자는 형식 예시다',
            output: '100000 records sent, 61050.061050 records/sec (58.22 MB/sec), 313.56 ms avg latency, 563.00 ms max latency, 334 ms 50th, 513 ms 95th, 553 ms 99th, 560 ms 99.9th.',
          },
        ],
        check: '기본 설정보다 records/sec가 늘었는지, 평균 지연이 어떻게 바뀌었는지 비교하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'perfP', to: 'acc', kind: 'data', label: '레코드', description: '배치 한도가 256KB, 기다림이 50ms로 늘었다', apply: { nodes: { acc: { items: [{ id: 'b', label: '배치 ≤256KB · 50ms', tone: 'new' }] } } } },
        { id: 'e2', time: '0.05s', from: 'acc', to: 'leader', kind: 'message', label: '큰 배치', description: '요청 하나가 레코드를 훨씬 많이 담아 요청 수가 준다' },
        { id: 'e3', time: '6s', from: 'perfP', to: 'result', kind: 'data', label: '비교', description: '처리량과 지연을 기준값과 비교한다', apply: { nodes: { result: { items: [{ id: 'r1', label: '기본 · 기준값' }, { id: 'r2', label: '큰 배치', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'compression',
      title: 'lz4와 zstd 압축',
      detail: [
        '같은 배치 설정에 compression.type을 lz4, zstd로 바꿔 각각 다른 토픽에 보낸다. 압축은 프로듀서가 배치 단위로 하고, 브로커는 토픽의 compression.type이 기본값 producer면 압축된 배치를 풀지 않고 그대로 저장한다.',
        '압축하면 네트워크와 복제로 오가는 바이트가 줄어 처리량이 오를 수 있지만, 프로듀서 CPU를 더 쓴다. lz4는 빠르고, zstd는 더 많이 줄이는 대신 CPU를 조금 더 쓴다.',
      ],
      note: 'lz4와 zstd는 네이티브 라이브러리를 불러온다. 그래서 Java 25가 restricted method 경고 네 줄을 찍는다. 결과에는 영향이 없다.',
      lab: {
        commands: [
          { cmd: `for t in perf-lz4 perf-zstd; do ${T}/kafka-topics.sh ${BS} --create --topic $t --partitions 3; done`, output: 'Created topic perf-lz4.\nCreated topic perf-zstd.' },
          {
            cmd: PERF('perf-lz4', 'linger.ms=50 batch.size=262144 compression.type=lz4'),
            note: '맨 위에 WARNING 네 줄이 먼저 찍힌다(아래 note 참고). 마지막 줄이 결과다',
            output: 'WARNING: A restricted method in java.lang.System has been called\nWARNING: java.lang.System::loadLibrary has been called by net.jpountz.util.Native in an unnamed module (file:/opt/kafka/libs/lz4-java-1.11.2.jar)\nWARNING: Use --enable-native-access=ALL-UNNAMED to avoid a warning for callers in this module\nWARNING: Restricted methods will be blocked in a future release unless native access is enabled\n\n100000 records sent, 46576.618537 records/sec (44.42 MB/sec), 169.29 ms avg latency, 965.00 ms max latency, 164 ms 50th, 273 ms 95th, 329 ms 99th, 354 ms 99.9th.',
          },
          {
            cmd: PERF('perf-zstd', 'linger.ms=50 batch.size=262144 compression.type=zstd'),
            note: '이번에는 zstd-jni 이름이 든 WARNING 네 줄이 먼저 찍힌다',
            output: 'WARNING: A restricted method in java.lang.System has been called\nWARNING: java.lang.System::loadLibrary has been called by com.github.luben.zstd.util.Native$1 in an unnamed module (file:/opt/kafka/libs/zstd-jni-1.5.7-17.jar)\nWARNING: Use --enable-native-access=ALL-UNNAMED to avoid a warning for callers in this module\nWARNING: Restricted methods will be blocked in a future release unless native access is enabled\n\n100000 records sent, 75987.841945 records/sec (72.47 MB/sec), 20.01 ms avg latency, 282.00 ms max latency, 13 ms 50th, 52 ms 95th, 94 ms 99th, 99 ms 99.9th.',
          },
        ],
        check: '세 결과(큰 배치, lz4, zstd)의 records/sec와 MB/sec를 나란히 적어 비교하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'acc', to: 'acc', kind: 'control', label: '배치 압축', description: '배치가 준비되면 프로듀서가 통째로 압축한다', apply: { nodes: { acc: { items: [{ id: 'b', label: '배치 ≤256KB · 50ms' }, { id: 'c', label: 'lz4 / zstd', tone: 'new' }] } } } },
        { id: 'e2', time: '0.05s', from: 'acc', to: 'leader', kind: 'message', label: '압축 배치', description: '압축된 배치가 그대로 리더와 팔로워로 간다' },
        {
          id: 'e3',
          time: '0.06s',
          from: 'leader',
          to: 'log',
          kind: 'data',
          label: '그대로 저장',
          description: '토픽 compression.type이 producer라 브로커는 다시 압축하지 않는다',
          apply: { nodes: { log: { items: [{ id: 'base', label: 'perf-base · 압축 없음' }, { id: 'lz4', label: 'perf-lz4', tone: 'new' }, { id: 'zstd', label: 'perf-zstd', tone: 'new' }] } } },
        },
        { id: 'e4', time: '12s', from: 'perfP', to: 'result', kind: 'data', label: '비교', description: '압축 방식별 처리량을 적는다', apply: { nodes: { result: { items: [{ id: 'r1', label: '기본 · 기준값' }, { id: 'r2', label: '큰 배치' }, { id: 'r3', label: 'lz4 · zstd', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'disk',
      title: '디스크 크기 비교',
      detail: [
        '같은 10만 건이 토픽마다 디스크를 얼마나 쓰는지 본다. 복제 계수가 3이라 kafka-1에도 모든 파티션의 복제본이 있으므로, kafka-1의 로그 디렉터리에서 토픽별 크기를 잰다.',
        '도구가 만드는 레코드는 무작위 대문자라 같은 바이트열이 잘 반복되지 않는다. 반복을 찾아 줄이는 lz4는 크게 줄지 않고, 엔트로피 부호화까지 하는 zstd가 더 많이 줄인다. 실제 JSON 로그처럼 반복이 많은 데이터에서는 둘 다 훨씬 많이 준다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker exec kafka-1 sh -c 'for t in perf-batch perf-lz4 perf-zstd; do du -sck /tmp/kraft-combined-logs/$t-* | tail -1 | sed \"s/total/$t/\"; done'",
            note: '토픽마다 파티션 셋의 합계를 KB로 본다. 숫자는 예시다',
            output: '98696\tperf-batch\n98544\tperf-lz4\n60464\tperf-zstd',
          },
          {
            cmd: `${T}/kafka-log-dirs.sh ${BS} --describe --broker-list 1 --topic-list perf-zstd`,
            note: '같은 정보를 JSON 한 줄로 본다. partition마다 size(바이트)가 있다',
            output: 'Querying brokers for log directories information\nReceived log directory information from brokers 1\n{"brokers":[{"broker":1,"logDirs":[{"partitions":[{"partition":"perf-zstd-0","size":22020376,"offsetLag":0,"isFuture":false},{"partition":"perf-zstd-1","size":18025453,"offsetLag":0,"isFuture":false},{"partition":"perf-zstd-2","size":21802731,"offsetLag":0,"isFuture":false}],"error":null,"logDir":"/tmp/kraft-combined-logs"}]}],"version":1}',
          },
        ],
        check: 'perf-zstd가 perf-batch보다 작으면 된다. lz4는 거의 차이가 없을 수 있다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'result', to: 'log', kind: 'request', label: 'du · log-dirs', description: 'kafka-1의 로그 디렉터리에서 토픽별 파티션 크기를 잰다', apply: { nodes: { log: { items: [{ id: 'batch', label: 'perf-batch · 96MB' }, { id: 'lz4', label: 'perf-lz4 · 96MB' }, { id: 'zstd', label: 'perf-zstd · 59MB', tone: 'committed' }] } } } },
        { id: 'e2', time: '1s', from: 'log', to: 'result', kind: 'data', label: 'batch 96MB · zstd 59MB', description: '무작위 대문자라 lz4는 거의 줄지 않고 zstd는 40%쯤 줄인다. 압축은 복제본 셋 모두에서 공간을 줄인다', apply: { nodes: { result: { items: [{ id: 'r2', label: '큰 배치' }, { id: 'r3', label: 'lz4 · zstd' }, { id: 'r4', label: '디스크 batch 96 · zstd 59MB', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'consumer',
      title: '컨슈머 처리량 재기',
      detail: [
        'kafka-consumer-perf-test는 지정한 건수를 다 읽을 때까지 걸린 시간을 재서 MB/sec와 nMsg.sec를 찍는다. 압축된 토픽은 컨슈머가 배치를 풀면서 읽는다.',
        '결과 줄의 rebalance.time.ms는 그룹에 합류하는 데 걸린 시간, fetch.time.ms는 실제로 가져오는 데 걸린 시간이다. fetch.MB.sec가 합류 시간을 뺀 순수한 읽기 속도다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-consumer-perf-test.sh ${BS} --topic perf-zstd --num-records 100000`,
            note: '첫 줄이 열 이름, 마지막 줄이 결과다. zstd 배치를 풀 때도 경고 네 줄이 그 사이에 찍힌다. 숫자는 형식 예시다',
            output: 'start.time, end.time, data.consumed.in.MB, MB.sec, data.consumed.in.nMsg, nMsg.sec, rebalance.time.ms, fetch.time.ms, fetch.MB.sec, fetch.nMsg.sec\nWARNING: A restricted method in java.lang.System has been called\nWARNING: java.lang.System::loadLibrary has been called by com.github.luben.zstd.util.Native$1 in an unnamed module (file:/opt/kafka/libs/zstd-jni-1.5.7-17.jar)\nWARNING: Use --enable-native-access=ALL-UNNAMED to avoid a warning for callers in this module\nWARNING: Restricted methods will be blocked in a future release unless native access is enabled\n\n2026-12-18 06:40:51:772, 2026-12-18 06:40:52:471, 95.3674, 136.4341, 100000, 143061.5165, 261, 438, 217.7339, 228310.5023',
          },
          {
            cmd: `${T}/kafka-consumer-perf-test.sh ${BS} --topic perf-batch --num-records 100000 --hide-header`,
            note: '압축 없는 토픽과 비교한다. --hide-header라 결과 한 줄만 나온다',
            output: '2026-12-18 06:40:54:060, 2026-12-18 06:40:54:687, 95.3674, 152.1012, 100000, 159489.6332, 224, 403, 236.6438, 248138.9578',
          },
        ],
        check: '두 토픽의 fetch.MB.sec와 fetch.nMsg.sec를 비교하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'perfC', to: 'leader', kind: 'request', label: 'JoinGroup · Fetch', description: '그룹에 합류한 뒤 세 파티션의 리더에 Fetch를 보낸다', apply: { nodes: { perfC: { status: 'running' } }, edges: { 'c-leader': { hidden: false } } } },
        { id: 'e2', time: '3s', from: 'log', to: 'perfC', kind: 'message', label: '압축 배치', description: '리더가 로그의 압축 배치를 그대로 돌려주고, 컨슈머가 풀면서 읽는다', apply: { edges: { 'log-c': { hidden: false } } } },
        { id: 'e3', time: '5s', from: 'perfC', to: 'result', kind: 'data', label: 'MB/sec', description: '읽기 처리량을 적는다', apply: { nodes: { result: { items: [{ id: 'r3', label: 'lz4 · zstd' }, { id: 'r4', label: '디스크 크기' }, { id: 'r5', label: '컨슈머 처리량', tone: 'new' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'linger.ms와 batch.size를 키우면 요청 수가 줄어 처리량이 오르기 쉽다. 한가할 때의 지연은 늘 수 있다.',
      '압축은 프로듀서가 배치 단위로 하고, 브로커는 압축된 배치를 그대로 저장하고 복제한다.',
      '압축률은 데이터 모양에 달렸다. 반복이 적은 데이터는 lz4로 거의 줄지 않는다.',
      'perf-test 숫자는 환경마다 다르다. 같은 환경에서 설정만 바꿔 차이를 본다.',
    ],
    commands: [
      'kafka-producer-perf-test.sh --bootstrap-server <bs> --topic <t> --num-records N --record-size B --throughput -1 --command-property k=v ...',
      'kafka-consumer-perf-test.sh --bootstrap-server <bs> --topic <t> --num-records N',
      'kafka-log-dirs.sh --bootstrap-server <bs> --describe --topic-list <t>',
    ],
  },
}

export default lesson
