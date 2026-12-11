# Java 코딩 컨벤션

`payment-challenge` 저장소(Spring Boot 4.1, Java 17, Gradle 멀티 모듈)의 코드에서 관찰한 규칙입니다. 규칙마다 근거 파일을 달았고, 경로는 그 저장소 루트 기준입니다. 관찰이 아니라 이 문서가 더한 것은 **권장**으로 표시합니다.

새 코드는 먼저 주변 코드에 맞춥니다. 이 문서는 주변 코드가 없거나 둘이 다를 때 기준으로 씁니다.

## 1. 패키지와 레이어

모듈마다 `com.example.<모듈>` 아래에 레이어 패키지 다섯 개를 두고, 그 아래를 업무 단위(`payment`, `coupon`, `outbox` …)로 나눕니다.

| 패키지 | 들어가는 것 | 근거 |
| --- | --- | --- |
| `presentation.<업무>` | `@RestController`, Kafka 리스너, 요청·응답 DTO(`dto/`) | `src/main/java/com/example/payment/presentation/payment/PaymentController.java` |
| `application.<업무>` | 유스케이스 서비스, 트랜잭션 경계, 스케줄러, 커맨드·결과 DTO(`dto/`) | `src/main/java/com/example/payment/application/payment/` |
| `domain.<업무>` | 엔티티, 상태 enum, 저장소·외부 시스템 인터페이스 | `src/main/java/com/example/payment/domain/payment/` |
| `domain.error` | `ErrorCode`, `ErrorType`, 공통 예외, `exception/` 아래 개별 예외 | `src/main/java/com/example/payment/domain/error/` |
| `infrastructure.<기술>.<업무>` | JPA·JDBC 어댑터, HTTP 클라이언트, Kafka 송신, 지표 | `src/main/java/com/example/payment/infrastructure/` |
| `global.config`, `global.error` | 설정 빈, `@ConfigurationProperties`, 전역 예외 처리 | `src/main/java/com/example/payment/global/` |

- 의존 방향은 presentation → application → domain ← infrastructure 입니다. `domain` 에는 `org.springframework` import 가 하나도 없고(JPA 애너테이션 `jakarta.persistence` 는 씀), `application` 은 `infrastructure`·`presentation` 을 import 하지 않습니다. 근거: `src/main/java/com/example/payment/domain/**`, `application/**` import 전수.
- 저장소와 외부 시스템은 `domain` 에 인터페이스로 두고(`PaymentRepository`, `PaymentGateway`, `PaymentEventSender`), `infrastructure` 가 구현합니다. 근거: `domain/payment/PaymentRepository.java`, `infrastructure/persistence/payment/PaymentRepositoryAdapter.java`.
- Spring Data 인터페이스는 `SpringData<엔티티>Repository` 이름으로 패키지 전용(`interface`, public 아님)으로 두고, `<엔티티>RepositoryAdapter` 가 감쌉니다. 바깥에서는 도메인 인터페이스만 씁니다. 근거: `infrastructure/persistence/payment/SpringDataPaymentRepository.java`.
- HTTP 상태 코드는 웹 계층만 압니다. 도메인은 `ErrorType` 까지만 정하고 `GlobalExceptionHandler.statusOf` 가 HTTP 로 바꿉니다. 근거: `domain/error/ErrorType.java`, `global/error/GlobalExceptionHandler.java`.

## 2. 이름

- 클래스 접미사: `*Controller`, `*Service`(유스케이스 진입점), `*Recorder`(트랜잭션 하나를 맡는 빈), `*Scheduler`, `*Properties`, `*Config`, `*RepositoryAdapter`, `*Exception`. 근거: `application/payment/` 파일 목록.
- DTO 접미사는 계층으로 나눕니다. presentation 은 `*Request`/`*Response`, application 은 `*Command`(입력)/`*Result`(출력). 근거: `presentation/payment/dto/`, `application/payment/dto/`.
- 변환 메서드: 요청 → 커맨드는 요청 쪽 인스턴스 메서드 `toCommand()`, 결과 → 응답은 정적 팩터리 `from(...)`, 오류 코드 → 응답은 `of(...)`. 근거: `PreparePaymentRequest.java`, `PaymentResponse.java`, `global/error/dto/ErrorResponse.java`.
- 엔티티 생성은 업무 이름의 정적 팩터리(`Payment.create`, `Payment.order`)로 합니다. 근거: `domain/payment/Payment.java`.
- 상태 확인 메서드는 업무 질문으로 이름 짓습니다(`isAwaitingApprovalResult`, `holdsApproval`, `refuses`). 근거: `domain/payment/PaymentStatus.java`.
- `var` 는 쓰지 않습니다(main·test 모두 0건).

## 3. 클래스와 메서드

- 의존성 주입은 `private final` 필드 + `@RequiredArgsConstructor` 입니다. main 에 `@Autowired` 는 없습니다. 근거: `PaymentController.java`, `PaymentPrepareService.java`.
- null 검사는 `Objects.isNull` / `Objects.nonNull` 로 씁니다(`== null`, `!= null` 은 main·test 모두 0건). 근거: `PreparePaymentCommand.java`, `PaymentStatus.java`.
- 현재 시각은 주입한 `Clock` 에서 얻습니다. main 에 `Instant.now()` 직접 호출은 없습니다. 근거: `application/payment/PaymentCancelRecorder.java`.
- 외부 호출(PG, 재고 서비스)은 트랜잭션 밖에서 합니다. 트랜잭션은 `*Recorder` 빈에 두고 `*Service` 가 그 사이에서 외부를 부릅니다. 같은 클래스 안 호출에는 `@Transactional` 이 적용되지 않아 빈을 나눕니다. 이유: 외부 답을 기다리는 동안 DB 연결을 붙잡지 않기 위해. 근거: `PaymentConfirmService.java`, `PaymentPrepareRecorder.java`.
- `@Transactional` 은 메서드에 붙이고, 읽기만 하면 `readOnly = true` 를 씁니다. 근거: `PaymentPrepareRecorder.java`.
- 상태 전이는 enum 안의 허용 표(`EnumMap`)로 관리하고, 표에 없는 전이는 예외로 거부합니다. 근거: `domain/payment/PaymentStatus.java`.
- 설정값은 `@ConfigurationProperties` 클래스에 `private final` 필드로 묶고 `@Getter @RequiredArgsConstructor` 로 생성자 바인딩합니다. 시간은 `Duration` 으로 받습니다. 근거: `global/config/PgProperties.java`.

## 4. 주석과 언어

- 주석은 한국어로, 무엇보다 **왜** 를 적습니다(이유, 결정, 버린 대안). 클래스 Javadoc 에 그 클래스가 지키는 규칙을 문장으로 적습니다. 근거: `PaymentConfirmService.java`, `PaymentPrepareService.java`.
- 로그 메시지, 예외 상세 메시지, 클라이언트 오류 메시지는 영어 문장입니다. 근거: `ErrorCode.java`, `application/payment/PaymentOutboxRelay.java`.
- 로그에 개인·주문 식별 정보를 남기지 않습니다. 업무 예외는 오류 코드와 예외 클래스 이름만 기록합니다. 근거: `GlobalExceptionHandler.java` 클래스 주석.
- 권장: payment-challenge 의 "N장 결정 M" 같은 이력 주석은 책 원고용입니다. 새 프로젝트에서는 결정 ID(ADR, `R<번호>`)를 가리키는 식으로 바꿉니다.

## 5. 예외 처리

- 업무 예외는 모두 공통 추상 클래스(`PaymentChallengeException extends RuntimeException`)를 상속하고 `ErrorCode` 하나를 듭니다. 근거: `domain/error/PaymentChallengeException.java`.
- 예외 하나에 클래스 하나, 위치는 `domain/error/exception/`, 이름은 `<상황>Exception` 입니다. 생성자는 업무 식별자(예: `orderId`)를 받아 상세 메시지를 만듭니다. 근거: `domain/error/exception/PaymentNotFoundException.java`.
- `ErrorCode` 는 서버 오류 코드의 단일 목록입니다. 항목마다 `ErrorType` 과 클라이언트 메시지를 갖고, 위에 한 줄 주석으로 언제 나는지 적습니다. 근거: `domain/error/ErrorCode.java`.
- 오류 응답 모양은 `{code, message}` 하나이고, `@RestControllerAdvice` 한 곳에서 만듭니다. 알 수 없는 예외는 500 + `INTERNAL_ERROR` 로 답하고 내부 사정은 로그에만 남깁니다. 근거: `global/error/GlobalExceptionHandler.java`.
- 거절처럼 예상한 결과는 예외가 아니라 반환값으로 돌려줍니다. 예외로 알리면 거절 기록까지 롤백되기 때문입니다. 근거: `PaymentConfirmService.java` 클래스 주석, `domain/payment/PaymentGateway.java`.
- 입력 검증은 Bean Validation(`@Valid`, `@NotNull`)을 쓰지 않고 도메인 팩터리·메서드에서 업무 예외로 거부합니다(main 0건). 근거: `Payment.create`.

## 6. DTO 와 엔티티

- DTO 는 모두 `record` 입니다(요청, 응답, 커맨드, 결과, 오류 응답). 근거: `presentation/payment/dto/`, `application/payment/dto/`.
- 엔티티는 클래스로 두고 다음 형태를 지킵니다. 근거: `domain/payment/Payment.java`.
  - `@Getter` + `@NoArgsConstructor(access = AccessLevel.PROTECTED)`.
  - 생성자는 `private` 에 `@Builder(access = AccessLevel.PRIVATE)` 를 붙이고, 바깥에는 정적 팩터리만 엽니다.
  - setter 는 없습니다. 상태는 업무 메서드(`authenticate`, `cancel` …)로만 바꿉니다.
  - 컬렉션 필드는 `@Getter(AccessLevel.NONE)` 로 막고 필요한 계산만 메서드로 엽니다.
  - `@Column` 에 `name`, `nullable`, `length`/`precision` 을 적고 바뀌면 안 되는 칸은 `updatable = false` 입니다. enum 은 `@Enumerated(EnumType.STRING)`.
  - 금액은 `BigDecimal`(`precision = 19, scale = 2`), 시각은 `Instant` 입니다.
- 엔티티를 컨트롤러 밖으로 내보내지 않습니다. application 이 `*Result.from(entity)` 로 바꿔 돌려줍니다. 근거: `application/payment/dto/PaymentResult.java`.

## 7. Lombok

루트 `lombok.config`: `config.stopBubbling = true`, `lombok.addLombokGeneratedAnnotation = true`(생성 코드를 JaCoCo 집계에서 뺌).

| 쓴다 | 쓰지 않는다(main 0건) |
| --- | --- |
| `@RequiredArgsConstructor`, `@Getter`, `@Builder(access = PRIVATE)`, `@NoArgsConstructor(access = PROTECTED)`, `@Slf4j` | `@Setter`, `@Data`, `@AllArgsConstructor`, `@Value`, `@ToString`, `@EqualsAndHashCode` |

값 객체가 필요하면 Lombok 대신 `record` 를 씁니다.

## 8. 테스트

### 이름

payment-challenge 는 영어 camelCase 메서드 이름 + 한국어 `@DisplayName` 문장입니다(`@DisplayName` 646건). 근거: `src/test/java/com/example/payment/domain/payment/PaymentOrderTest.java`.

```java
@Test
@DisplayName("쿠폰도 포인트도 쓰지 않으면 결제 금액은 상품가 합이다")
void amountWithoutDiscountsIsPrice() { … }
```

이 템플릿은 `docs/SDD-PROMPT.md` 의 ID 규칙을 따릅니다. 권장:

- spec·domain ID(`AC<n>.<m>`, `R<n>`)를 검증하는 테스트는 메서드 이름을 `ac1_2_같은_쿠폰을_두_번_받지_못한다`, `r4_...` 형식으로 씁니다. ID 접두사는 소문자, 점은 `_` 로 바꿉니다.
- 메서드 이름이 이미 문장이므로 `@DisplayName` 은 생략해도 됩니다. 붙인다면 같은 문장에 ID 를 앞에 둡니다(`"AC1.2 같은 쿠폰을 두 번 받지 못한다"`).
- ID 가 없는 테스트(헬퍼 검증, 회귀 테스트)는 payment-challenge 방식(camelCase + `@DisplayName`)을 따릅니다.

### 구조

- 테스트 클래스는 main 과 같은 패키지에 `<대상>Test` 로 둡니다. 근거: `src/test/java/com/example/payment/domain/payment/`.
- 단언은 AssertJ(`assertThat`, `assertThatThrownBy`, `catchThrowable`)만 씁니다. Mockito 는 쓰지 않고, 외부 시스템은 실제 서버(Mock PG, Testcontainers MySQL·Kafka)를 띄웁니다. 근거: `ConfirmRequestCheckContract.java`, `TestcontainersConfiguration.java`, `MockPgServer.java`.
- 준비·실행·확인은 빈 줄로 나눕니다. `// given` 주석은 일부(14파일)만 씁니다.
- 테스트 클래스·메서드·필드는 패키지 전용(public 없음)이고, 테스트에서는 필드 `@Autowired` 를 씁니다. 근거: `ConfirmRequestCheckContract.java`.
- 구현이 여럿인 규칙은 추상 `*Contract` 클래스에 테스트를 두고, 구현마다 `*Test` 가 상속해 진입점 하나(`abstract ... confirm(...)`)만 연결합니다. 근거: `ConfirmRequestCheckContract.java`, `WaitForFirstConfirmTest.java`.
- 계약을 일부러 못 지키는 비교 구현은 `@Tag("known-failing")` 를 달아 기본 `test` 에서 빼고 `knownFailingTest` 로 돌립니다. 측정은 `@Tag("<주제>-measurement")` 로 따로 돕니다. 근거: `build.gradle` 의 `excludeTags`, `SkipLockedOutboxRelayTest.java`.
- 주기 작업(스케줄러)은 테스트 동안 시스템 속성으로 끄고 테스트가 직접 부릅니다. 근거: `build.gradle` 의 `systemProperty 'payment.*.enabled', 'false'`.
- 금액 비교는 `isEqualByComparingTo` 를 씁니다(`BigDecimal` 자릿수 차이 무시). 근거: `PaymentOrderTest.java`.

## 9. 빌드

- Gradle Groovy DSL, Java toolchain 17, Spring Boot 플러그인 + `io.spring.dependency-management`. 하위 모듈은 루트와 같은 `plugins`/`java`/`configurations` 블록을 반복합니다. 근거: `build.gradle`, `*/build.gradle`.
- Lombok 은 `compileOnly` + `annotationProcessor`(테스트도 `testCompileOnly` + `testAnnotationProcessor`).
- 의존성을 더할 때 위에 이유 주석을 한 줄 답니다. 근거: `build.gradle` 의 `// 12장 결정 4: …`.
- 커버리지는 JaCoCo, 최소 0.90 을 `check` 에 걸어 둡니다. 애플리케이션 진입 클래스는 집계에서 뺍니다. 근거: `build.gradle` 의 `jacocoTestCoverageVerification`.
- Java 는 공백 4칸, Gradle 파일은 탭 들여쓰기입니다. 줄 길이 제한은 없습니다(120자 넘는 줄이 많음).

## 10. 도구로 옮길 것 (제안)

문서보다 도구가 확실히 지키는 규칙입니다. 빌드 파일은 만들지 않았고 제안만 적습니다.

| 규칙 | 도구 |
| --- | --- |
| 레이어 의존 방향, `SpringData*Repository` 패키지 전용, domain 에 Spring import 금지 | ArchUnit 테스트 |
| `@Setter`·`@Data`·`@AllArgsConstructor` 금지 | `lombok.config` 의 `lombok.setter.flagUsage = error` 등 |
| `== null`/`!= null`, `Instant.now()`, main 의 `@Autowired`, `var` 금지 | Checkstyle `RegexpSinglelineJava` 또는 Error Prone |
| 들여쓰기, import 순서(static 먼저 → 나머지 알파벳순) | Spotless(+ `.editorconfig`) |
| 커버리지 0.90 | 이미 JaCoCo 로 강제 |
| SDD ID 테스트 이름 형식(`^(ac\d+_\d+|r\d+)_`) | ArchUnit 으로 `@Test` 메서드 이름 검사(ID 테스트만 대상이라 범위 정의가 먼저 필요) |
