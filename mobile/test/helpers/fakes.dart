import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:naampata_mobile/core/config/app_config.dart';
import 'package:naampata_mobile/core/network/api_client.dart';
import 'package:naampata_mobile/core/network/token_refresher.dart';
import 'package:naampata_mobile/core/storage/token_store.dart';
import 'package:flutter/foundation.dart';

class FakeSecureStore implements SecureKeyValueStore {
  final Map<String, String> data = {};
  bool failReads = false;

  @override
  Future<String?> read(String key) async {
    if (failReads) throw Exception('keystore corrupt');
    return data[key];
  }

  @override
  Future<void> write(String key, String value) async => data[key] = value;

  @override
  Future<void> delete(String key) async => data.remove(key);
}

typedef FakeHandler = Future<ResponseBody> Function(RequestOptions options);

class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);
  FakeHandler handler;
  final List<RequestOptions> requests = [];

  int count(String path) => requests.where((r) => r.path == path).length;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonBody(int status, Object body) => ResponseBody.fromString(
  jsonEncode(body),
  status,
  headers: {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  },
);

ResponseBody ok(Object? data, {Map<String, dynamic>? meta}) =>
    jsonBody(200, {'success': true, 'data': data, 'meta': ?meta});

ResponseBody errorBody(int status, String code, String message, {Object? details}) =>
    jsonBody(status, {
      'success': false,
      'error': {'statusCode': status, 'code': code, 'message': message, 'details': ?details},
      'path': '/x',
      'timestamp': '2026-01-01T00:00:00Z',
    });

AppConfig testConfig() => AppConfig.resolve(
  envName: 'dev',
  apiHost: 'http://test.local',
  siteUrl: 'https://naampata.com',
  appVersion: '1.0.0',
  platform: TargetPlatform.android,
);

/// Wires store + refresher + client on one fake adapter.
class Harness {
  Harness(FakeHandler handler) : adapter = FakeAdapter(handler) {
    final config = testConfig();
    tokens = TokenStore(secure);
    refresher = TokenRefresher(
      dio: ApiClient.createDio(config, adapter: adapter),
      tokens: tokens,
    );
    api = ApiClient(
      dio: ApiClient.createDio(config, adapter: adapter),
      tokens: tokens,
      refresher: refresher,
      viewerKey: () => 'viewer-123',
    );
  }

  final FakeAdapter adapter;
  final FakeSecureStore secure = FakeSecureStore();
  late final TokenStore tokens;
  late final TokenRefresher refresher;
  late final ApiClient api;

  int signedOutEvents = 0;

  StreamSubscription<void> listenSignedOut() =>
      refresher.onSignedOut.listen((_) => signedOutEvents++);

  Future<void> signInWith({String access = 'old', String refresh = 'r1', int expiresIn = 900}) =>
      tokens.saveSession(accessToken: access, refreshToken: refresh, expiresInSeconds: expiresIn);
}

Map<String, dynamic> userJson({
  String status = 'ACTIVE',
  bool verified = true,
  String firstName = 'Ada',
}) => {
  'id': 'u1',
  'email': 'ada@example.com',
  'emailVerified': verified,
  'signInMethods': ['EMAIL'],
  'firstName': firstName,
  'lastName': 'Lovelace',
  'displayName': '$firstName L.',
  'countryCode': 'PK',
  'countryChangeAvailableAt': null,
  'phone': null,
  'status': status,
  'marketingOptIn': false,
  'createdAt': '2026-01-01T00:00:00.000Z',
  'profile': {'avatarUrl': null, 'bio': null, 'timeZone': 'Asia/Karachi'},
  'roles': <String>[],
  'permissions': <String>[],
  'business': null,
};
