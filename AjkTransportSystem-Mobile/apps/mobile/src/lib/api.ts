import { createSessionClient, loadSavedServer } from '@azadmove/app-core';

// Default server: EXPO_PUBLIC_API_URL from .env at build time - the AJK Transport
// API's mobile base (ending in /m). 10.0.2.2 is the host PC as seen from the
// Android emulator. On a phone, the address can also be changed in the app
// (sign-in screen → "Server: … · Change").
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:5080/m';
export const SERVER_KEY = 'ajk.server';

/** The one signed-in connection (REST + SignalR) used by the whole app. */
export const client = createSessionClient({ baseUrl: API_URL, timeoutMs: 10000 });

/** REST client: adds the access token and refreshes it when it expires. */
export const api = client.api;

/** resolves once a server address saved on this phone (if any) is applied */
export const serverReady = loadSavedServer(client, SERVER_KEY);
