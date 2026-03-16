# 비콘 근태관리 Android 앱

BLE 비콘(nRF52840)의 RSSI 신호를 활용한 스마트 근태관리 시스템.
직원이 비콘 근처에서 근무 시작/종료를 기록하고, 수집된 RSSI 데이터를 CSV로 내보내 근무 기록을 증빙합니다.

---

## 주요 기능

| 기능 | 설명 |
|------|------|
| 계정 설정 | 이름, 사원번호 입력 및 로컬 저장 |
| 비콘 연결 | 비콘 Device Name 등록 후 BLE 자동 스캔 |
| 실시간 RSSI 표시 | 신호 강도 수치 및 색상 인디케이터 |
| 근무 기록 | 근무 시작/종료, 매초 RSSI 수집 |
| 신호 유실 대응 | 3초 무응답 시 lost 기록, 복귀 시 자동 재감지 |
| CSV 내보내기 | 근무 데이터를 CSV 파일로 생성 후 카카오톡/구글 드라이브 등으로 공유 |
| 기록 초기화 | 현재 세션 데이터 초기화 버튼 |

---

## 기술 스택

| 항목 | 기술 |
|------|------|
| 프레임워크 | React Native (Expo SDK 55, prebuild) |
| BLE 라이브러리 | react-native-ble-plx 3.x |
| 네비게이션 | @react-navigation/native-stack |
| 로컬 저장 | @react-native-async-storage/async-storage |
| 파일 시스템 | expo-file-system (next API) |
| 외부 공유 | expo-sharing |
| 빌드 | Android Gradle (EAS 미사용, 로컬 빌드) |

---

## 비콘 사양

| 항목 | 값 |
|------|------|
| 하드웨어 | nRF52840 DK |
| 설정 도구 | nRF Connect Desktop |
| Device Name | nRF5U |
| Advertising Type | Non-connectable (스캔 전용) |
| Advertising Interval | 200ms |
| 통신 방식 | BLE 광고 스캔 (연결 불필요) |

---

## 프로젝트 구조

```
beacon-app/
├── App.js                    # 앱 진입점, 네비게이션 설정
├── app.json                  # Expo 설정, Android 권한 선언
├── package.json
├── index.js
├── src/
│   ├── screens/
│   │   ├── LoginScreen.js    # 화면 1: 계정/비콘 설정
│   │   └── WorkScreen.js     # 화면 2: 근무 기록 메인
│   └── utils/
│       ├── BLEService.js     # BLE 스캔 서비스 (권한, 재시작, 유실 감지)
│       └── CSVExport.js      # CSV 생성 및 공유
├── assets/                   # 앱 아이콘
└── android/                  # 네이티브 Android 프로젝트
```

---

## 데이터 흐름

```
[비콘 nRF5U]  BLE 광고 (200ms)
      │
      ▼
[BLEService.js]  Device Name 필터링
      │
      ▼
[WorkScreen.js]  900ms 디바운싱 → RSSI 기록
      │
      ▼
[rssiDataRef]  { rssi, timestamp, status }
      │
      ▼
[CSVExport.js]  근무 종료 시 CSV 변환 → 공유
```

---

## 설치 및 실행

### 사전 요구사항

- Node.js 18 이상
- Android Studio (SDK Tools)
- Android 실기기 + USB 디버깅 활성화
- nRF52840 비콘 (nRF Connect Desktop으로 광고 설정)

> **중요:** Android BLE 스캔은 **위치 서비스(GPS)** 가 켜져 있어야 동작합니다.

### 개발 환경 실행

```bash
# 의존성 설치
npm install

# Android 네이티브 프로젝트 생성 (최초 1회)
npx expo prebuild --platform android

# 실기기에 빌드 & 실행
npx expo run:android
```

### APK 빌드 (EAS 미사용)

```bash
cd android
./gradlew assembleRelease
# 출력: android/app/build/outputs/apk/release/app-release.apk
```

---

## CSV 출력 형식

```csv
account_id,beacon_id,rssi,timestamp,status
EMP001,nRF5U,-45,2025-03-11T09:00:00.000Z,detected
EMP001,nRF5U,-52,2025-03-11T09:00:01.000Z,detected
EMP001,nRF5U,0,2025-03-11T09:00:03.000Z,lost
EMP001,nRF5U,-55,2025-03-11T09:00:05.000Z,detected
```

**파일명 규칙:** `attendance_{사원번호}_{비콘ID}_{날짜}_{시간}.csv`

| 컬럼 | 설명 |
|------|------|
| account_id | 사원번호 |
| beacon_id | 비콘 Device Name |
| rssi | 수신 신호 강도 (dBm). 0이면 신호 없음 |
| timestamp | ISO 8601 UTC |
| status | `detected` (수신) / `lost` (유실) |

---

## RSSI 신호 강도 기준

| RSSI | 색상 | 의미 |
|------|------|------|
| > -50 dBm | 초록 | 매우 가까움 |
| -50 ~ -70 | 파랑 | 가까움 |
| -70 ~ -85 | 노랑 | 보통 |
| < -85 dBm | 빨강 | 멀리 있음 |
| 없음 | 회색 | 신호 없음 |

---

## BLE 핵심 동작

### Android 30초 스캔 제한 우회
Android OS는 배터리 보호를 위해 약 30초 후 BLE 스캔을 자동 중지합니다.
**25초 주기 스캔 재시작**으로 끊김 없이 지속 스캔합니다.

### 신호 유실 감지
3초 이상 RSSI 수신 없으면 `lost` 상태로 전환, 재감지 시 자동 복구.

### 권한 (Android 12+)
- `BLUETOOTH_SCAN`
- `BLUETOOTH_CONNECT`
- `ACCESS_FINE_LOCATION`

---

## 알려진 제한사항

| 제한 | 설명 | 향후 계획 |
|------|------|----------|
| 포그라운드 전용 | 백그라운드 전환 시 스캔 중지 가능 | Android Foreground Service |
| 앱 종료 시 데이터 유실 | 강제종료 시 미저장 데이터 손실 | 주기적 AsyncStorage 백업 |
| 단일 비콘 | 한 번에 하나의 비콘만 추적 | 다중 비콘 지원 |
| 비콘 수동 운영 | nRF Connect Desktop 광고 설정 필요 | 독립 펌웨어 플래싱 |

---

## 테스트 체크리스트

```
□ 앱 설치 및 실행 확인
□ 계정 정보 입력 및 저장 확인
□ 비콘 인식번호 입력 (nRF5U)
□ 근무 시작 → 권한 팝업 허용
□ RSSI 값 실시간 표시 확인 (-40 ~ -80 범위)
□ 비콘에서 멀어졌을 때 "신호 유실" 표시 확인
□ 비콘에 다시 가까이 갔을 때 자동 복구 확인
□ 근무 종료 → CSV 생성 확인
□ CSV 공유 (카카오톡 또는 드라이브) 확인
□ CSV 파일 내용 정상 여부 확인
□ 앱 재실행 시 계정 정보 자동 로드 확인
```

---

## 라이선스

Private — 테스트 목적 전용
