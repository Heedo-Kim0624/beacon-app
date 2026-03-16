import { BleManager } from 'react-native-ble-plx';
import { PermissionsAndroid, Platform } from 'react-native';

let managerInstance = null;

export function getBleManager() {
  if (!managerInstance) {
    managerInstance = new BleManager();
  }
  return managerInstance;
}

export async function requestPermissions() {
  if (Platform.OS !== 'android') return true;

  const apiLevel = Platform.Version;

  if (apiLevel >= 31) {
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);

    return (
      results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED &&
      results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED &&
      results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED
    );
  } else {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
}

export function startScan(deviceName, onDeviceFound, onError) {
  const manager = getBleManager();

  manager.startDeviceScan(
    null,
    {
      allowDuplicates: true,
      scanMode: 2,
    },
    (error, device) => {
      if (error) {
        if (onError) onError(error);
        return;
      }
      if (device && device.name === deviceName) {
        onDeviceFound(device);
      }
    }
  );
}

export function stopScan() {
  const manager = getBleManager();
  manager.stopDeviceScan();
}

export function destroyManager() {
  if (managerInstance) {
    managerInstance.destroy();
    managerInstance = null;
  }
}
