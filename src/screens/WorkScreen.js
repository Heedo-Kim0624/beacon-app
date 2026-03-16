import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  AppState,
} from 'react-native';
import { requestPermissions, startScan, stopScan, destroyManager } from '../utils/BLEService';
import { exportAndShare } from '../utils/CSVExport';

const DEBOUNCE_MS = 900;
const LOST_THRESHOLD_MS = 3000;
const SCAN_RESTART_MS = 25000;

function getSignalInfo(rssi) {
  if (rssi === null) return { color: '#aaa', label: '신호 없음' };
  if (rssi > -50) return { color: '#4CAF50', label: '매우 가까움' };
  if (rssi > -70) return { color: '#2196F3', label: '가까움' };
  if (rssi > -85) return { color: '#FFC107', label: '보통' };
  return { color: '#F44336', label: '멀리 있음' };
}

function formatElapsed(seconds) {
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatTime(dateStr) {
  if (!dateStr) return '--:--:--';
  const d = new Date(dateStr);
  return d.toLocaleTimeString('ko-KR', { hour12: false });
}

export default function WorkScreen({ route, navigation }) {
  const account = route.params?.account;

  // route.params 가드
  if (!account) {
    return (
      <View style={styles.container}>
        <Text style={styles.statusLabel}>계정 정보가 없습니다.</Text>
        <TouchableOpacity
          style={[styles.actionButton, styles.startButton]}
          onPress={() => navigation.navigate('Login')}
          accessibilityRole="button"
          accessibilityLabel="로그인 화면으로 이동"
        >
          <Text style={styles.actionButtonText}>로그인 화면으로</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const [isWorking, setIsWorking] = useState(false);
  const [currentRSSI, setCurrentRSSI] = useState(null);
  const [signalStatus, setSignalStatus] = useState('idle');
  const [elapsedTime, setElapsedTime] = useState(0);
  const [dataCount, setDataCount] = useState(0);
  const [lastDetected, setLastDetected] = useState(null);

  const rssiDataRef = useRef([]);
  const isWorkingRef = useRef(false);
  const lastRSSITimeRef = useRef(0);
  const scanRestartRef = useRef(null);
  const scanRestartTimeoutRef = useRef(null);
  const appStateTimeoutRef = useRef(null);
  const timerRef = useRef(null);
  const lostCheckRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);

  const onDeviceFound = useCallback((device) => {
    if (!isWorkingRef.current) return;

    const now = Date.now();
    if (now - lastRSSITimeRef.current < DEBOUNCE_MS) return;

    lastRSSITimeRef.current = now;
    const timestamp = new Date().toISOString();
    const rssi = device.rssi;

    rssiDataRef.current.push({ rssi, timestamp, status: 'detected' });

    setCurrentRSSI(rssi);
    setSignalStatus('detected');
    setDataCount(rssiDataRef.current.length);
    setLastDetected(timestamp);
  }, []);

  const onScanError = useCallback((error) => {
    if (isWorkingRef.current) {
      setSignalStatus('lost');
    }
  }, []);

  function cleanupAllTimers() {
    stopScan();
    if (timerRef.current) clearInterval(timerRef.current);
    if (scanRestartRef.current) clearInterval(scanRestartRef.current);
    if (lostCheckRef.current) clearInterval(lostCheckRef.current);
    if (scanRestartTimeoutRef.current) clearTimeout(scanRestartTimeoutRef.current);
    if (appStateTimeoutRef.current) clearTimeout(appStateTimeoutRef.current);
    timerRef.current = null;
    scanRestartRef.current = null;
    lostCheckRef.current = null;
    scanRestartTimeoutRef.current = null;
    appStateTimeoutRef.current = null;
  }

  function beginScanning() {
    startScan(account.beaconId, onDeviceFound, onScanError);

    scanRestartRef.current = setInterval(() => {
      if (!isWorkingRef.current) return;
      stopScan();
      scanRestartTimeoutRef.current = setTimeout(() => {
        if (isWorkingRef.current) {
          startScan(account.beaconId, onDeviceFound, onScanError);
        }
      }, 200);
    }, SCAN_RESTART_MS);
  }

  function startLostDetection() {
    lostCheckRef.current = setInterval(() => {
      if (!isWorkingRef.current) return;

      const now = Date.now();
      if (lastRSSITimeRef.current > 0 && now - lastRSSITimeRef.current > LOST_THRESHOLD_MS) {
        const timestamp = new Date().toISOString();
        rssiDataRef.current.push({ rssi: '', timestamp, status: 'lost' });

        setCurrentRSSI(null);
        setSignalStatus('lost');
        setDataCount(rssiDataRef.current.length);
      }
    }, 1000);
  }

  async function handleStartWork() {
    const granted = await requestPermissions();
    if (!granted) {
      Alert.alert('권한 필요', 'BLE 스캔을 위해 블루투스 및 위치 권한이 필요합니다.');
      return;
    }

    isWorkingRef.current = true;
    setIsWorking(true);
    setElapsedTime(0);
    setDataCount(0);
    setCurrentRSSI(null);
    setSignalStatus('idle');
    setLastDetected(null);
    rssiDataRef.current = [];
    lastRSSITimeRef.current = 0;

    timerRef.current = setInterval(() => {
      setElapsedTime((prev) => prev + 1);
    }, 1000);

    beginScanning();
    startLostDetection();
  }

  async function doExportCSV() {
    if (rssiDataRef.current.length === 0) {
      Alert.alert('알림', '수집된 데이터가 없습니다.');
      return;
    }
    try {
      await exportAndShare(account.accountId, account.beaconId, rssiDataRef.current);
    } catch (e) {
      const msg = e.message === 'NO_DATA'
        ? '내보낼 데이터가 없습니다.'
        : e.message === 'SHARE_UNAVAILABLE'
          ? '공유 기능을 사용할 수 없습니다.'
          : `오류: ${e.message}`;
      Alert.alert('내보내기 오류', msg);
    }
  }

  function handleStopWork() {
    Alert.alert('근무 종료', '근무를 종료하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      {
        text: '종료',
        style: 'destructive',
        onPress: async () => {
          isWorkingRef.current = false;
          setIsWorking(false);
          cleanupAllTimers();
          await doExportCSV();
        },
      },
    ]);
  }

  function handleReset() {
    if (isWorking) {
      Alert.alert('알림', '근무 중에는 초기화할 수 없습니다.');
      return;
    }
    Alert.alert('기록 초기화', '수집된 데이터와 타이머를 초기화하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      {
        text: '초기화',
        style: 'destructive',
        onPress: () => {
          rssiDataRef.current = [];
          lastRSSITimeRef.current = 0;
          setElapsedTime(0);
          setDataCount(0);
          setCurrentRSSI(null);
          setSignalStatus('idle');
          setLastDetected(null);
        },
      },
    ]);
  }

  // AppState 리스너 (포그라운드 복귀 시 스캔 재시작)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === 'active' &&
        isWorkingRef.current
      ) {
        stopScan();
        appStateTimeoutRef.current = setTimeout(() => {
          if (isWorkingRef.current) {
            startScan(account.beaconId, onDeviceFound, onScanError);
          }
        }, 500);
      }
      appStateRef.current = nextState;
    });

    return () => subscription.remove();
  }, [account.beaconId, onDeviceFound, onScanError]);

  // 컴포넌트 언마운트 시 정리
  useEffect(() => {
    return () => {
      isWorkingRef.current = false;
      cleanupAllTimers();
      destroyManager();
    };
  }, []);

  const signalInfo = getSignalInfo(currentRSSI);

  return (
    <View style={styles.container}>
      {/* 상단 정보 */}
      <View style={styles.infoBar}>
        <View>
          <Text style={styles.infoName}>{account.name}</Text>
          <Text style={styles.infoSub}>{account.accountId}</Text>
        </View>
        <View style={styles.infoRight}>
          <Text style={styles.infoLabel}>비콘</Text>
          <Text style={styles.infoSub}>{account.beaconId}</Text>
        </View>
      </View>

      {/* 근무 상태 */}
      <View style={styles.statusSection}>
        <Text style={styles.statusLabel}>
          {isWorking ? '근무 중' : '대기 중'}
        </Text>
        <Text style={styles.timer}>{formatElapsed(elapsedTime)}</Text>
      </View>

      {/* RSSI 표시 */}
      <View style={styles.rssiSection}>
        <View style={[styles.rssiDot, { backgroundColor: signalInfo.color }]} />
        <Text style={styles.rssiValue}>
          {currentRSSI !== null ? `${currentRSSI} dBm` : '-- dBm'}
        </Text>
        <Text style={[styles.rssiLabel, { color: signalInfo.color }]}>
          {signalStatus === 'lost' ? '신호 유실 — 재연결 시도 중' : signalInfo.label}
        </Text>
      </View>

      {/* 데이터 통계 */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>수집 데이터</Text>
          <Text style={styles.statValue}>{dataCount.toLocaleString()}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>마지막 수신</Text>
          <Text style={styles.statValue}>{formatTime(lastDetected)}</Text>
        </View>
      </View>

      {/* 시작/종료 버튼 */}
      <TouchableOpacity
        style={[
          styles.actionButton,
          isWorking ? styles.stopButton : styles.startButton,
        ]}
        onPress={isWorking ? handleStopWork : handleStartWork}
        accessibilityRole="button"
        accessibilityLabel={isWorking ? '근무 종료' : '근무 시작'}
      >
        <Text style={styles.actionButtonText}>
          {isWorking ? '근무 종료' : '근무 시작'}
        </Text>
      </TouchableOpacity>

      {/* 하단 버튼 행: CSV 내보내기 + 초기화 */}
      {!isWorking && dataCount > 0 && (
        <View style={styles.bottomRow}>
          <TouchableOpacity
            style={[styles.secondaryButton, styles.exportButton]}
            onPress={doExportCSV}
            accessibilityRole="button"
            accessibilityLabel="CSV 내보내기"
          >
            <Text style={styles.secondaryButtonText}>CSV 내보내기</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.secondaryButton, styles.resetButton]}
            onPress={handleReset}
            accessibilityRole="button"
            accessibilityLabel="기록 초기화"
          >
            <Text style={styles.secondaryButtonText}>기록 초기화</Text>
          </TouchableOpacity>
        </View>
      )}
      {!isWorking && dataCount === 0 && (
        <TouchableOpacity
          style={[styles.secondaryButton, styles.resetButton, { marginTop: 12 }]}
          onPress={handleReset}
          accessibilityRole="button"
          accessibilityLabel="기록 초기화"
        >
          <Text style={styles.secondaryButtonText}>기록 초기화</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
    paddingTop: 50,
  },
  infoBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  infoRight: {
    alignItems: 'flex-end',
  },
  infoName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  infoSub: {
    fontSize: 13,
    color: '#888',
    marginTop: 2,
  },
  infoLabel: {
    fontSize: 13,
    color: '#888',
  },
  statusSection: {
    alignItems: 'center',
    marginTop: 24,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  statusLabel: {
    fontSize: 16,
    color: '#555',
    marginBottom: 8,
  },
  timer: {
    fontSize: 40,
    fontWeight: '300',
    color: '#333',
    fontVariant: ['tabular-nums'],
  },
  rssiSection: {
    alignItems: 'center',
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  rssiDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginBottom: 12,
  },
  rssiValue: {
    fontSize: 28,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  rssiLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 16,
    gap: 12,
  },
  statItem: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  statLabel: {
    fontSize: 12,
    color: '#888',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  actionButton: {
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 24,
    elevation: 3,
  },
  startButton: {
    backgroundColor: '#1a73e8',
  },
  stopButton: {
    backgroundColor: '#F44336',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    elevation: 2,
  },
  exportButton: {
    backgroundColor: '#1a73e8',
  },
  resetButton: {
    backgroundColor: '#757575',
  },
  secondaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
