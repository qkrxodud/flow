import type { Lesson } from '../types'

const EXEC = 'docker exec kafka-single /opt/kafka/bin'

const lesson: Lesson = {
  id: 'kafka-lab-01-kraft-single',
  category: 'kafka-lab',
  order: 1,
  section: 'Part1. 클러스터 띄우기',
  title: 'KRaft 단일 브로커',
  subtitle: '공식 apache/kafka 이미지로 브로커 겸 컨트롤러 하나를 띄운다. 메타데이터 쿼럼을 확인하고 첫 메시지를 주고받는다',
  related: ['kafka-why', 'kafka-produce-consume', 'kafka-replication-isr'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 이상 (Docker Engine 29.10), 메모리 4GB 이상 할당', '맥의 9092 포트가 비어 있을 것', '실습 폴더 ~/kafka-lab/01-kraft-single'],
    cleanup: ['docker rm -f kafka-single'],
  },
  intro: {
    problem: '카프카를 처음 띄우려면 예전에는 ZooKeeper 앙상블을 먼저 세우고 브로커를 거기에 붙여야 했다. 프로세스가 둘이라 설정도, 장애 지점도 두 배였다.',
    why: [
      '카프카 4.0부터 ZooKeeper가 완전히 빠지고 KRaft만 남았다. 컨트롤러가 Raft 합의로 클러스터 메타데이터를 내부 토픽 __cluster_metadata에 직접 기록한다. 그래서 프로세스 하나가 브로커와 컨트롤러 역할을 함께 맡을 수 있다(combined 모드).',
      '공식 이미지 apache/kafka는 설정 없이 실행해도 노드 ID 1인 combined 노드로 뜬다. 브로커는 9092, 컨트롤러는 9093에서 듣는다.',
      '이 트랙은 Apache Kafka 4.4.0(apache/kafka:4.4.0, Java 25 JRE 기반, arm64 지원)과 Docker Desktop 4.103.0으로 실습한다.',
    ],
    goals: ['컨테이너 하나로 KRaft 브로커를 띄운다', '이미지의 기본 server.properties에서 역할과 리스너를 읽는다', 'kafka-metadata-quorum으로 쿼럼 리더를 확인한다', '토픽을 만들고 메시지를 보내고 받는다'],
  },
  nodes: [
    { id: 'box', label: 'kafka-single', kind: 'host', x: 620, y: 400, w: 700, h: 340, sublabel: '컨테이너 · node.id=1', status: 'hidden' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker CLI' },
    { id: 'hub', label: 'Docker Hub', kind: 'registry', x: 380, y: 90, w: 200, sublabel: 'apache/kafka:4.4.0' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 120, y: 380, w: 180, status: 'hidden' },
    { id: 'consumer', label: '콘솔 컨슈머', kind: 'consumer', x: 120, y: 520, w: 180, status: 'hidden' },
    { id: 'controller', label: '컨트롤러', kind: 'controller', x: 440, y: 330, w: 220, sublabel: 'CONTROLLER :9093', status: 'hidden', items: [] },
    { id: 'broker', label: '브로커', kind: 'broker', x: 440, y: 490, w: 220, sublabel: 'PLAINTEXT :9092', status: 'hidden' },
    { id: 'part', label: 'hello-0', kind: 'partition', x: 790, y: 490, w: 230, sublabel: '토픽 hello · 파티션 0', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'mac-hub', from: 'mac', to: 'hub', label: 'pull', dashed: true },
    { id: 'ctrl-broker', from: 'controller', to: 'broker', label: '메타데이터', dashed: true, hidden: true },
    { id: 'broker-part', from: 'broker', to: 'part', hidden: true },
    { id: 'producer-broker', from: 'producer', to: 'broker', hidden: true },
    { id: 'broker-consumer', from: 'broker', to: 'consumer', hidden: true },
  ],
  steps: [
    {
      id: 'run',
      title: '컨테이너 하나로 띄우기',
      detail: [
        'docker run 한 줄로 브로커를 띄운다. 환경 변수를 주지 않으면 이미지에 든 기본 설정(/etc/kafka/docker/server.properties)이 /opt/kafka/config/server.properties로 복사되어 쓰인다.',
        '시작 스크립트는 먼저 kafka-storage format으로 로그 디렉터리를 포맷하고 클러스터 ID를 적은 뒤 브로커를 시작한다. 컨트롤러가 먼저 뜨고 그다음 브로커가 뜬다. 로그에 Kafka Server started가 보이면 준비된 것이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/01-kraft-single && cd ~/kafka-lab/01-kraft-single', note: '실습 폴더로 이동한다' },
          {
            cmd: 'docker run -d --name kafka-single -p 9092:9092 apache/kafka:4.4.0',
            note: '이미지를 받아 백그라운드로 띄운다. 이미지가 이미 있으면 컨테이너 ID 한 줄만 나온다',
            output: "Unable to find image 'apache/kafka:4.4.0' locally\n4.4.0: Pulling from apache/kafka\n...\nStatus: Downloaded newer image for apache/kafka:4.4.0\n3f9a1c7e5b2d4a6f8e0c1b3d5f7a9c2e4b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a",
          },
          { cmd: 'docker logs kafka-single 2>&1 | grep "Kafka Server started"', note: '몇 초 뒤에 실행한다. 아무것도 안 나오면 조금 더 기다린다', output: '[2026-12-18 06:10:21,532] INFO [KafkaRaftServer nodeId=1] Kafka Server started (kafka.server.KafkaRaftServer)' },
        ],
        check: 'docker ps에 kafka-single이 Up이고 로그에 Kafka Server started가 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'hub', kind: 'request', label: 'pull', description: 'apache/kafka:4.4.0 이미지를 받는다. arm64 맥은 arm64 이미지를 받는다' },
        { id: 'e2', time: '20s', from: 'hub', to: 'mac', kind: 'data', label: '이미지', description: '이미지가 내려오고 컨테이너 kafka-single이 만들어진다', apply: { nodes: { box: { status: 'idle' } } } },
        { id: 'e3', time: '21s', from: 'controller', to: 'controller', kind: 'control', label: 'storage format', description: '로그 디렉터리를 포맷하고 컨트롤러가 먼저 뜬다', apply: { nodes: { controller: { status: 'running' } } } },
        { id: 'e4', time: '23s', from: 'controller', to: 'broker', kind: 'control', label: 'Kafka Server started', description: '브로커가 컨트롤러에서 메타데이터를 받아 9092에서 요청을 받기 시작한다', apply: { nodes: { broker: { status: 'running' } }, edges: { 'ctrl-broker': { hidden: false } } } },
      ],
    },
    {
      id: 'config',
      title: '기본 설정 읽기',
      detail: [
        'process.roles=broker,controller가 이 노드가 두 역할을 함께 맡는 combined 모드라는 뜻이다. 운영에서는 컨트롤러를 따로 두는 경우가 많지만, 실습에는 combined가 간단하다.',
        'listeners는 두 개다. PLAINTEXT :9092는 클라이언트와 브로커 간 통신, CONTROLLER :9093은 컨트롤러 쿼럼 통신이다. advertised.listeners는 클라이언트에게 "나에게는 이 주소로 오라"고 알려 주는 값이라 localhost:9092다. 맥에서 -p 9092:9092로 이 포트를 열었으므로 맥의 클라이언트도 붙을 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker exec kafka-single grep -E "^(process.roles|node.id|controller.quorum.voters|listeners|advertised.listeners|log.dirs|num.partitions)=" /opt/kafka/config/server.properties',
            output: 'process.roles=broker,controller\nnode.id=1\ncontroller.quorum.voters=1@localhost:9093\nlisteners=PLAINTEXT://:9092,CONTROLLER://:9093\nadvertised.listeners=PLAINTEXT://localhost:9092\nlog.dirs=/tmp/kraft-combined-logs\nnum.partitions=1',
          },
          { cmd: 'docker exec kafka-single ls /tmp/kraft-combined-logs', note: '포맷된 로그 디렉터리. __cluster_metadata-0이 KRaft 메타데이터 로그다', output: '__cluster_metadata-0\ncleaner-offset-checkpoint\nlog-start-offset-checkpoint\nmeta.properties\nrecovery-point-offset-checkpoint\nreplication-offset-checkpoint' },
        ],
        check: 'process.roles가 broker,controller이고 __cluster_metadata-0 폴더가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'box', kind: 'command', label: 'docker exec grep', description: '컨테이너 안의 server.properties에서 핵심 설정을 읽는다' },
        { id: 'e2', time: '0.1s', from: 'box', to: 'mac', kind: 'response', label: '설정 7줄', description: 'process.roles, listeners, log.dirs 같은 설정 줄이 맥 터미널로 돌아온다' },
        { id: 'e3', time: '1s', from: 'controller', to: 'controller', kind: 'control', label: 'CONTROLLER :9093', description: '컨트롤러 리스너. 투표자는 자기 자신 하나(1@localhost:9093)다', apply: { nodes: { controller: { items: [{ id: 'm', label: '__cluster_metadata', tone: 'cached' }] } } } },
        { id: 'e4', time: '2s', from: 'broker', to: 'broker', kind: 'control', label: 'PLAINTEXT :9092', description: '클라이언트가 붙는 리스너. 광고 주소는 localhost:9092다', apply: { nodes: { broker: { sublabel: 'PLAINTEXT :9092 · localhost' } } } },
      ],
    },
    {
      id: 'quorum',
      title: '메타데이터 쿼럼 확인',
      detail: [
        'kafka-metadata-quorum은 컨트롤러 쿼럼의 상태를 보여 준다. 투표자가 1번 하나뿐이라 1번이 리더다. HighWatermark는 메타데이터 로그에서 쿼럼 과반이 확정한 위치다.',
        '투표자가 하나면 그 노드가 죽는 순간 메타데이터를 바꿀 수 없다. 리더 선출도 토픽 생성도 멈춘다. 다음 장에서 투표자 셋으로 늘리는 이유다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${EXEC}/kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status`,
            note: 'ClusterId와 HighWatermark는 실행마다 다르다. 정적 투표자(controller.quorum.voters)라 directoryId는 보이지 않는다',
            output:
              'ClusterId:              5L6g3nShT-eMCtK--X86sw\nLeaderId:               1\nLeaderEpoch:            1\nHighWatermark:          132\nMaxFollowerLag:         0\nMaxFollowerLagTimeMs:   0\nCurrentVoters:          [{"id": 1, "endpoints": ["CONTROLLER://localhost:9093"]}]\nCurrentObservers:       []',
          },
        ],
        check: 'LeaderId가 1이고 CurrentVoters에 id 1 하나만 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'broker', kind: 'request', label: 'DescribeQuorum', description: '도구가 --bootstrap-server로 받은 브로커에 쿼럼 상태를 묻는다' },
        { id: 'e1b', time: '0.005s', from: 'broker', to: 'controller', kind: 'request', label: '전달', description: '브로커는 쿼럼 상태를 모르므로 요청을 리더 컨트롤러에 넘긴다' },
        { id: 'e2', time: '0.01s', from: 'controller', to: 'mac', kind: 'response', label: 'LeaderId 1', description: '투표자 1번이 혼자 리더다', apply: { nodes: { controller: { sublabel: '리더 · epoch 1' } } } },
      ],
    },
    {
      id: 'message',
      title: '첫 토픽과 메시지',
      detail: [
        '토픽 hello를 파티션 1개로 만든다. 토픽 생성 요청은 컨트롤러가 메타데이터 로그에 기록하고, 브로커가 그 기록을 받아 파티션 hello-0의 로그 디렉터리를 만든다.',
        '콘솔 프로듀서가 표준 입력의 한 줄을 레코드 하나로 보낸다. 콘솔 컨슈머는 --from-beginning으로 오프셋 0부터 읽는다. 도구는 docker exec로 컨테이너 안에서 돌리므로 localhost:9092로 붙는다.',
      ],
      lab: {
        commands: [
          { cmd: `${EXEC}/kafka-topics.sh --bootstrap-server localhost:9092 --create --topic hello --partitions 1`, output: 'Created topic hello.' },
          { cmd: `printf 'hello kafka\\nsecond message\\n' | docker exec -i kafka-single /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic hello`, note: '두 줄을 레코드 두 개로 보낸다. 성공하면 아무것도 출력하지 않는다' },
          { cmd: `${EXEC}/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic hello --from-beginning --max-messages 2`, note: '실행할 때마다 stderr에 KIP-848 안내(The consumer rebalance protocol (KIP-848) is production-ready! ...)가 한 줄 찍히는데, 오류가 아니다', output: 'hello kafka\nsecond message\nProcessed a total of 2 messages' },
        ],
        check: '보낸 두 줄이 그대로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'controller', kind: 'request', label: 'CreateTopics', description: '토픽 생성이 컨트롤러로 가서 메타데이터 로그에 기록된다' },
        { id: 'e2', time: '0.05s', from: 'controller', to: 'broker', kind: 'control', label: 'TopicRecord', description: '브로커가 새 메타데이터를 받아 hello-0 파티션을 만들고 리더가 된다', apply: { nodes: { part: { status: 'idle' } }, edges: { 'broker-part': { hidden: false } } } },
        { id: 'e3', time: '2s', from: 'producer', to: 'broker', kind: 'message', label: '레코드 2개', description: '콘솔 프로듀서가 두 줄을 보낸다', apply: { nodes: { producer: { status: 'running' } }, edges: { 'producer-broker': { hidden: false } } } },
        { id: 'e4', time: '2s', from: 'broker', to: 'part', kind: 'data', label: 'append', description: '오프셋 0, 1로 로그 끝에 붙는다', apply: { nodes: { part: { items: [{ id: 'o0', label: '#0 hello kafka', tone: 'new' }, { id: 'o1', label: '#1 second message', tone: 'new' }] } } } },
        { id: 'e5', time: '5s', from: 'broker', to: 'consumer', kind: 'message', label: '#0 · #1', description: '콘솔 컨슈머가 오프셋 0부터 두 건을 받고 끝난다', apply: { nodes: { consumer: { status: 'running' } }, edges: { 'broker-consumer': { hidden: false } } } },
      ],
    },
    {
      id: 'cleanup',
      title: '정리하고 다음 장으로',
      detail: [
        '단일 브로커는 구조를 보기에는 좋지만 복제가 없다. 파티션의 복제본이 하나뿐이라 이 컨테이너가 죽으면 데이터도 서비스도 함께 멈춘다.',
        '다음 장은 노드 셋으로 클러스터를 만든다. 포트가 겹치지는 않지만 자원을 아끼려고 이 컨테이너는 지운다. 로그 디렉터리가 컨테이너 안(/tmp)에 있어서 컨테이너를 지우면 데이터도 사라진다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker rm -f kafka-single', output: 'kafka-single' },
          { cmd: 'docker ps -a --filter name=kafka-single', output: 'CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES' },
        ],
        check: '머리글만 나오면 지워진 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'box', kind: 'command', label: 'docker rm -f', description: '컨테이너를 멈추고 지운다. 안의 로그 디렉터리도 함께 사라진다' },
        {
          id: 'e2',
          time: '1s',
          from: 'box',
          to: 'box',
          kind: 'control',
          label: '삭제',
          description: '브로커, 컨트롤러, 파티션이 모두 사라진다',
          apply: {
            nodes: { box: { status: 'removed' }, controller: { status: 'removed' }, broker: { status: 'removed' }, part: { status: 'removed' }, producer: { status: 'hidden' }, consumer: { status: 'hidden' } },
            edges: { 'producer-broker': { hidden: true }, 'broker-consumer': { hidden: true } },
          },
        },
      ],
    },
  ],
  summary: {
    points: [
      '카프카 4.x는 ZooKeeper 없이 KRaft로만 돈다. 컨트롤러가 메타데이터를 __cluster_metadata 로그에 Raft로 기록한다.',
      'apache/kafka 이미지는 설정 없이 combined 모드(broker,controller) 노드 하나로 뜬다.',
      'listeners는 실제로 듣는 주소, advertised.listeners는 클라이언트에게 알려 주는 주소다.',
      '투표자가 하나인 쿼럼은 그 노드가 죽으면 메타데이터를 바꿀 수 없다.',
    ],
    commands: [
      'docker run -d --name kafka-single -p 9092:9092 apache/kafka:4.4.0',
      'kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status',
      'kafka-topics.sh --bootstrap-server localhost:9092 --create --topic <topic>',
    ],
  },
}

export default lesson
