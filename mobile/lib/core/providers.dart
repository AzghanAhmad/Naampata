import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'config/app_config.dart';
import 'network/api_client.dart';
import 'network/token_refresher.dart';
import 'storage/app_prefs.dart';
import 'storage/token_store.dart';

/// Overridden in `main()` with the real values.
final appConfigProvider = Provider<AppConfig>((ref) => AppConfig.fromEnvironment());

/// Overridden in `main()` after `SharedPreferences.getInstance()`.
final sharedPreferencesProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('sharedPreferencesProvider not overridden'),
);

final appPrefsProvider = Provider<AppPrefs>(
  (ref) => AppPrefs(ref.watch(sharedPreferencesProvider)),
);

final secureStoreProvider = Provider<SecureKeyValueStore>((ref) => FlutterSecureKeyValueStore());

final tokenStoreProvider = Provider<TokenStore>(
  (ref) => TokenStore(ref.watch(secureStoreProvider)),
);

/// Optional override point for tests (fake HTTP adapter).
final httpAdapterProvider = Provider<HttpClientAdapter?>((ref) => null);

final tokenRefresherProvider = Provider<TokenRefresher>((ref) {
  final config = ref.watch(appConfigProvider);
  final refresher = TokenRefresher(
    dio: ApiClient.createDio(config, adapter: ref.watch(httpAdapterProvider)),
    tokens: ref.watch(tokenStoreProvider),
  );
  ref.onDispose(refresher.dispose);
  return refresher;
});

/// Repositories depend on this. Never use Dio directly.
final apiClientProvider = Provider<ApiClient>((ref) {
  final config = ref.watch(appConfigProvider);
  final prefs = ref.watch(appPrefsProvider);
  return ApiClient(
    dio: ApiClient.createDio(config, adapter: ref.watch(httpAdapterProvider)),
    tokens: ref.watch(tokenStoreProvider),
    refresher: ref.watch(tokenRefresherProvider),
    viewerKey: () => prefs.viewerKey,
    logRequests: !config.isProd,
  );
});

/// Raw connectivity changes. Override in tests.
final connectivityStreamProvider = StreamProvider<bool>((ref) async* {
  final connectivity = Connectivity();
  bool online(List<ConnectivityResult> r) => r.any((e) => e != ConnectivityResult.none);
  yield online(await connectivity.checkConnectivity());
  yield* connectivity.onConnectivityChanged.map(online);
});

/// `true` unless the device is known to be offline. Use it to block actions
/// that need the internet and say so plainly (never queue silently).
final isOnlineProvider = Provider<bool>(
  (ref) => ref.watch(connectivityStreamProvider).value ?? true,
);
