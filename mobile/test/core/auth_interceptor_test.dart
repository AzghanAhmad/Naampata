import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/errors/api_exception.dart';
import 'package:naampata_mobile/core/network/api_client.dart';
import 'package:naampata_mobile/core/storage/token_store.dart';

import '../helpers/fakes.dart';

ResponseBody refreshOk([String access = 'new', String refresh = 'r2']) =>
    ok({'accessToken': access, 'refreshToken': refresh, 'expiresIn': 900});

void main() {
  test('401 -> ONE refresh shared by concurrent calls -> each retried once', () async {
    late Harness h;
    h = Harness((o) async {
      if (o.path == '/auth/refresh') {
        await Future<void>.delayed(const Duration(milliseconds: 30));
        expect(o.data, {'refreshToken': 'r1'});
        return refreshOk();
      }
      if (o.headers['Authorization'] == 'Bearer old') {
        return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
      }
      // The new refresh token must already be persisted when we retry.
      expect(h.secure.data[TokenStore.refreshKey], 'r2');
      expect(o.headers['Authorization'], 'Bearer new');
      return ok({'path': o.path});
    });
    await h.signInWith();

    final results = await Future.wait([h.api.get('/a'), h.api.get('/b'), h.api.get('/c')]);

    expect(results.map((r) => (r! as Map)['path']), ['/a', '/b', '/c']);
    expect(h.adapter.count('/auth/refresh'), 1);
    for (final p in ['/a', '/b', '/c']) {
      expect(h.adapter.count(p), 2, reason: '$p: first try + one retry');
    }
    expect(h.tokens.refreshToken, 'r2');
    expect(h.tokens.accessToken, 'new');
  });

  test('retries only once: a second 401 is final (no loop)', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return refreshOk();
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    await h.signInWith();
    await expectLater(
      h.api.get('/me'),
      throwsA(isA<ApiException>().having((e) => e.statusCode, 'status', 401)),
    );
    expect(h.adapter.count('/me'), 2);
    expect(h.adapter.count('/auth/refresh'), 1);
    // Refresh itself succeeded, so the session is NOT wiped by a plain 401.
    expect(h.tokens.hasRefreshToken, isTrue);
  });

  test('refresh refused (401) clears the session and emits signed-out', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') {
        return errorBody(401, 'UNAUTHORIZED', 'Your session has ended. Sign in again.');
      }
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    final sub = h.listenSignedOut();
    await h.signInWith();

    await expectLater(
      h.api.get('/me'),
      throwsA(isA<ApiException>().having((e) => e.isSessionEnded, 'sessionEnded', true)),
    );
    await Future<void>.delayed(Duration.zero);
    expect(h.signedOutEvents, 1);
    expect(h.tokens.refreshToken, isNull);
    expect(h.tokens.accessToken, isNull);
    expect(h.secure.data, isEmpty);
    await sub.cancel();
  });

  test('refresh 403 also ends the session', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return errorBody(403, 'FORBIDDEN', 'Account suspended');
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    await h.signInWith();
    await expectLater(h.api.get('/me'), throwsA(isA<ApiException>()));
    expect(h.tokens.hasRefreshToken, isFalse);
  });

  test('network failure during refresh does NOT sign out', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') {
        throw DioException.connectionError(requestOptions: o, reason: 'offline');
      }
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    final sub = h.listenSignedOut();
    await h.signInWith();

    await expectLater(
      h.api.get('/me'),
      throwsA(isA<ApiException>().having((e) => e.isNetwork, 'network', true)),
    );
    await Future<void>.delayed(Duration.zero);
    expect(h.signedOutEvents, 0);
    expect(h.tokens.refreshToken, 'r1');
    expect(h.secure.data[TokenStore.refreshKey], 'r1');
    await sub.cancel();
  });

  test('5xx during refresh keeps the session as well', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return errorBody(503, 'SERVICE_UNAVAILABLE', 'down');
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    await h.signInWith();
    await expectLater(
      h.api.get('/me'),
      throwsA(isA<ApiException>().having((e) => e.statusCode, 'status', 503)),
    );
    expect(h.tokens.hasRefreshToken, isTrue);
  });

  test('proactive refresh when the access token is about to expire', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return refreshOk();
      expect(o.headers['Authorization'], 'Bearer new');
      return ok('fine');
    });
    await h.signInWith(expiresIn: 5); // inside the 20 s skew
    expect(await h.api.get('/me'), 'fine');
    expect(h.adapter.count('/auth/refresh'), 1);
    expect(h.adapter.count('/me'), 1, reason: 'no 401 round trip needed');
  });

  test('public (none) and optional calls never refresh on 401', () async {
    final h = Harness((o) async => errorBody(401, 'UNAUTHORIZED', 'Unauthorized'));
    await h.signInWith();
    await expectLater(h.api.get('/p', auth: AuthMode.none), throwsA(isA<ApiException>()));
    await expectLater(h.api.get('/o', auth: AuthMode.optional), throwsA(isA<ApiException>()));
    expect(h.adapter.count('/auth/refresh'), 0);
  });

  test('guest (no refresh token): 401 is just an error, nothing wiped or emitted', () async {
    final h = Harness((o) async => errorBody(401, 'UNAUTHORIZED', 'Unauthorized'));
    final sub = h.listenSignedOut();
    await expectLater(h.api.get('/me'), throwsA(isA<ApiException>()));
    await Future<void>.delayed(Duration.zero);
    expect(h.signedOutEvents, 0);
    expect(h.adapter.count('/auth/refresh'), 0);
    await sub.cancel();
  });

  test('refresher is single-flight directly', () async {
    final completer = Completer<void>();
    final h = Harness((o) async {
      await completer.future;
      return refreshOk();
    });
    await h.signInWith();
    final a = h.refresher.refresh();
    final b = h.refresher.refresh();
    expect(identical(a, b), isTrue);
    completer.complete();
    expect(await a, 'new');
    expect(h.adapter.count('/auth/refresh'), 1);
    expect(h.refresher.isRefreshing, isFalse);
  });
}
