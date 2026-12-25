import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Pundi',
  slug: 'pundi',
  version: '1.0.0',
  scheme: 'pundi',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.pundi.app',
    supportsTablet: false,
    infoPlist: {
      NSCameraUsageDescription:
        'Pundi captures receipt, item, or context photos as visual proof for expenses.',
      NSPhotoLibraryUsageDescription:
        'Pundi selects photos from your library as visual proof for expenses.',
    },
  },
  android: {
    package: 'com.pundi.app',
    permissions: ['android.permission.CAMERA', 'android.permission.READ_MEDIA_IMAGES'],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    [
      'expo-camera',
      {
        cameraPermission:
          'Pundi uses the camera to capture mandatory expense proof and scan receipts.',
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission: 'Pundi needs camera access to capture visual expense proof.',
        photosPermission: 'Pundi needs photo library access to attach visual expense proof.',
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
  },
};

export default config;
