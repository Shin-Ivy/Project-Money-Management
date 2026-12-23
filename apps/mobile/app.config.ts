import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'CashJournal',
  slug: 'cash-journal',
  version: '1.0.0',
  scheme: 'cashjournal',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.cashjournal.app',
    supportsTablet: false,
    infoPlist: {
      NSCameraUsageDescription: 'CashJournal captures receipt, item, or context photos as expense proof.',
      NSPhotoLibraryUsageDescription:
        'CashJournal selects photos from your library as visual proof for expenses.',
    },
  },
  android: {
    package: 'com.cashjournal.app',
    permissions: ['android.permission.CAMERA', 'android.permission.READ_MEDIA_IMAGES'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-image-picker',
      {
        cameraPermission: 'CashJournal needs camera access to capture visual expense proof.',
        photosPermission: 'CashJournal needs photo library access to attach visual expense proof.',
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
  },
};

export default config;
