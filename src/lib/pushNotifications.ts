import { Capacitor } from '@capacitor/core';
import {
  PushNotifications,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import { backendOrigin } from './mobileNetwork.ts';
import { authFetch } from './firebase.ts';

let initialized = false;

export interface ForegroundPushPayload {
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}

export async function initializePushNotifications(
  onForegroundNotification?: (payload: ForegroundPushPayload) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  if (initialized) {
    return;
  }

  backendOrigin();
  const permissions = await PushNotifications.checkPermissions();
  let receive = permissions.receive;
  if (receive === 'prompt' || receive === 'prompt-with-rationale') {
    const requested = await PushNotifications.requestPermissions();
    receive = requested.receive;
  }
  if (receive !== 'granted') {
    throw new Error('Push notification permission was not granted.');
  }

  if (Capacitor.getPlatform() === 'android') {
    await PushNotifications.createChannel({
      id: 'default',
      name: 'Personal AI Assistant',
      importance: 4,
      visibility: 0,
    });
  }

  await PushNotifications.removeAllListeners();

  await PushNotifications.addListener('registration', async (token: Token) => {
    try {
      const response = await authFetch('/api/mobile/push-token', {
        method: 'POST',
        body: JSON.stringify({
          token: token.value,
          platform: Capacitor.getPlatform(),
        }),
      });
      if (!response.ok) throw new Error(`Push token registration failed (HTTP ${response.status})`);
    } catch (error) {
      console.error('Failed to upload push token', error);
    }
  });

  await PushNotifications.addListener('registrationError', (error) => {
    console.error('Push registration error', error);
  });

  await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
    onForegroundNotification?.({
      title: notification.title,
      body: notification.body,
      data: (notification.data || {}) as Record<string, unknown>,
    });
  });

  await PushNotifications.addListener('pushNotificationActionPerformed', (event) => {
    onForegroundNotification?.({
      title: event.notification?.title,
      body: event.notification?.body,
      data: (event.notification?.data || {}) as Record<string, unknown>,
    });
  });

  await PushNotifications.register();
  initialized = true;
}
