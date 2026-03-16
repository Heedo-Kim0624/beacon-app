import { File, Paths } from 'expo-file-system/next';
import * as Sharing from 'expo-sharing';

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}_${h}${min}`;
}

function escapeCSVField(value) {
  if (value === null || value === undefined || value === '') return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || /^[=+\-@\t]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeFileName(name) {
  return name.replace(/[^A-Za-z0-9_-]/g, '_').substring(0, 30);
}

export function generateCSV(accountId, beaconId, rssiData) {
  const header = 'account_id,beacon_id,rssi,timestamp,status\n';
  const rows = rssiData
    .map((d) =>
      [accountId, beaconId, d.rssi, d.timestamp, d.status]
        .map(escapeCSVField)
        .join(',')
    )
    .join('\n');
  return header + rows;
}

export async function exportAndShare(accountId, beaconId, rssiData) {
  if (!rssiData || rssiData.length === 0) {
    throw new Error('NO_DATA');
  }

  const csvContent = generateCSV(accountId, beaconId, rssiData);
  const safeAccountId = sanitizeFileName(accountId);
  const safeBeaconId = sanitizeFileName(beaconId);
  const fileName = `attendance_${safeAccountId}_${safeBeaconId}_${formatDate(new Date())}.csv`;
  const file = new File(Paths.document, fileName);
  file.create();
  file.write(csvContent);
  const filePath = file.uri;

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('SHARE_UNAVAILABLE');
  }

  try {
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/csv',
      dialogTitle: '근무 기록 공유',
    });
  } catch (_) {
    // 사용자가 공유를 취소한 경우 — 정상 동작으로 처리
  }

  return filePath;
}
