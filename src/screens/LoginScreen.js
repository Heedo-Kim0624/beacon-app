import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'beacon_account';
const ID_REGEX = /^[A-Za-z0-9_-]{1,30}$/;
const NAME_MAX_LENGTH = 30;

export default function LoginScreen({ navigation }) {
  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [beaconId, setBeaconId] = useState('');

  useEffect(() => {
    loadAccount();
  }, []);

  async function loadAccount() {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      if (data) {
        const account = JSON.parse(data);
        setName(account.name || '');
        setAccountId(account.accountId || '');
        setBeaconId(account.beaconId || '');
      }
    } catch (_) {
      // 저장된 계정이 없거나 파싱 실패 시 빈 상태로 시작
    }
  }

  async function handleSubmit() {
    const trimmedName = name.trim();
    const trimmedAccountId = accountId.trim();
    const trimmedBeaconId = beaconId.trim();

    if (!trimmedName) {
      Alert.alert('입력 오류', '이름을 입력해주세요.');
      return;
    }
    if (trimmedName.length > NAME_MAX_LENGTH) {
      Alert.alert('입력 오류', `이름은 ${NAME_MAX_LENGTH}자 이내로 입력해주세요.`);
      return;
    }
    if (!ID_REGEX.test(trimmedAccountId)) {
      Alert.alert('입력 오류', '사원번호는 영문, 숫자, 하이픈, 밑줄만 허용됩니다 (1~30자).');
      return;
    }
    if (!ID_REGEX.test(trimmedBeaconId)) {
      Alert.alert('입력 오류', '비콘 인식번호는 영문, 숫자, 하이픈, 밑줄만 허용됩니다 (1~30자).');
      return;
    }

    const account = {
      name: trimmedName,
      accountId: trimmedAccountId,
      beaconId: trimmedBeaconId,
    };

    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(account));
      navigation.navigate('Work', { account });
    } catch (_) {
      Alert.alert('오류', '계정 정보 저장에 실패했습니다.');
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>비콘 근태관리</Text>
          <Text style={styles.subtitle}>
            계정을 설정하고 비콘을 연결하세요
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>계정 정보</Text>
          <Text style={styles.label}>이름</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="홍길동"
            placeholderTextColor="#999"
            maxLength={NAME_MAX_LENGTH}
            accessibilityLabel="이름 입력"
          />
          <Text style={styles.label}>사원번호</Text>
          <TextInput
            style={styles.input}
            value={accountId}
            onChangeText={setAccountId}
            placeholder="EMP001"
            placeholderTextColor="#999"
            autoCapitalize="characters"
            maxLength={30}
            accessibilityLabel="사원번호 입력"
          />
          <Text style={styles.hint}>
            영문, 숫자, 하이픈, 밑줄만 허용 (최대 30자)
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>비콘 설정</Text>
          <Text style={styles.label}>비콘 인식번호</Text>
          <TextInput
            style={styles.input}
            value={beaconId}
            onChangeText={setBeaconId}
            placeholder="nRF5U"
            placeholderTextColor="#999"
            maxLength={30}
            accessibilityLabel="비콘 인식번호 입력"
          />
          <Text style={styles.hint}>
            nRF Connect Desktop의 Device Name과 동일하게 입력
          </Text>
        </View>

        <TouchableOpacity
          style={styles.button}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityLabel="근무 화면으로 이동"
        >
          <Text style={styles.buttonText}>근무 화면으로</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    padding: 24,
    paddingTop: 60,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1a73e8',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    color: '#555',
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fafafa',
    color: '#333',
  },
  hint: {
    fontSize: 11,
    color: '#999',
    marginTop: 6,
  },
  button: {
    backgroundColor: '#1a73e8',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    elevation: 3,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});
