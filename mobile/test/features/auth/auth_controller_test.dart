import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/routing/redirect.dart';
import 'package:naampata_mobile/core/storage/token_store.dart';
import 'package:naampata_mobile/features/auth/data/auth_repository.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';

import '../../helpers/fakes.dart';

ProviderContainer containerFor(Harness h) {
  final c = ProviderContainer(
    retry: (_, _) => null,
    overrides: [
      authRepositoryProvider.overrideWithValue(
        AuthRepository(api: h.api, tokens: h.tokens, refresher: h.refresher),
      ),
    ],
  );
  addTearDown(c.dispose);
  return c;
}

ResponseBody refreshOk() => ok({'accessToken': 'new', 'refreshToken': 'r2', 'expiresIn': 900});

void main() {
  test('no stored refresh token -> guest, no network call', () async {
    final h = Harness((o) async => throw StateError('no calls expected'));
    final c = containerFor(h);
    final s = await c.read(authControllerProvider.future);
    expect(s, isA<AuthGuest>());
    expect(h.adapter.requests, isEmpty);
  });

  test('stored session -> refresh, persist, GET /users/me -> authenticated', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return refreshOk();
      expect(o.path, '/users/me');
      expect(o.headers['Authorization'], 'Bearer new');
      return ok(userJson());
    });
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    final s = await c.read(authControllerProvider.future);
    expect(s, isA<AuthAuthenticated>());
    final user = (s as AuthAuthenticated).user;
    expect(user.firstName, 'Ada');
    expect(user.email, 'ada@example.com');
    expect(h.secure.data[TokenStore.refreshKey], 'r2');
    expect(c.read(isSignedInProvider), isTrue);
  });

  test('refresh 401 wipes storage -> guest', () async {
    final h = Harness((o) async => errorBody(401, 'UNAUTHORIZED', 'Your session has ended.'));
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    expect(await c.read(authControllerProvider.future), isA<AuthGuest>());
    expect(h.secure.data, isEmpty);
  });

  test('refresh 403 wipes storage -> guest', () async {
    final h = Harness((o) async => errorBody(403, 'FORBIDDEN', 'Suspended'));
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    expect(await c.read(authControllerProvider.future), isA<AuthGuest>());
    expect(h.secure.data, isEmpty);
  });

  test('network failure keeps the stored session and shows offline state', () async {
    var online = false;
    final h = Harness((o) async {
      if (!online) throw DioException.connectionError(requestOptions: o, reason: 'offline');
      if (o.path == '/auth/refresh') return refreshOk();
      return ok(userJson());
    });
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    final first = await c.read(authControllerProvider.future);
    expect(first, isA<AuthSessionOffline>());
    expect(h.secure.data[TokenStore.refreshKey], 'r1', reason: 'not wiped');
    expect(c.read(isSignedInProvider), isFalse);

    // Back online: Retry restores the user.
    online = true;
    await c.read(authControllerProvider.notifier).retryRestore();
    expect(c.read(authStateProvider), isA<AuthAuthenticated>());
  });

  test('network failure on /users/me (after a good refresh) keeps the session too', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') return refreshOk();
      throw DioException.connectionError(requestOptions: o, reason: 'offline');
    });
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    expect(await c.read(authControllerProvider.future), isA<AuthSessionOffline>());
    expect(h.secure.data[TokenStore.refreshKey], 'r2');
  });

  test('forced session end (refresh refused mid-session) drops to guest', () async {
    var sessionEnded = false;
    final h = Harness((o) async {
      if (o.path == '/auth/refresh') {
        return sessionEnded ? errorBody(401, 'UNAUTHORIZED', 'ended') : refreshOk();
      }
      if (o.path == '/users/me') return ok(userJson());
      return errorBody(401, 'UNAUTHORIZED', 'Unauthorized');
    });
    h.secure.data[TokenStore.refreshKey] = 'r1';
    final c = containerFor(h);
    c.listen(authControllerProvider, (_, _) {});
    expect(await c.read(authControllerProvider.future), isA<AuthAuthenticated>());

    sessionEnded = true;
    await expectLater(h.api.get('/anything'), throwsA(isA<Object>()));
    await Future<void>.delayed(Duration.zero);
    expect(c.read(authStateProvider), isA<AuthGuest>());
    expect(h.secure.data, isEmpty);
  });

  test('login stores tokens, loads /users/me, and sign-out wipes', () async {
    final h = Harness((o) async {
      switch (o.path) {
        case '/auth/login':
          expect(o.data, {'email': 'ada@example.com', 'password': 'pw-12345'});
          return ok({'accessToken': 'a1', 'refreshToken': 'rr1', 'expiresIn': 900, 'user': {}});
        case '/users/me':
          expect(o.headers['Authorization'], 'Bearer a1');
          return ok(userJson());
        case '/auth/logout':
          return ok({'message': 'ok'});
      }
      throw StateError(o.path);
    });
    final c = containerFor(h);
    await c.read(authControllerProvider.future);
    final ctrl = c.read(authControllerProvider.notifier);
    await ctrl.signIn(' Ada@Example.com ', 'pw-12345');
    expect(c.read(currentUserProvider)?.firstName, 'Ada');
    expect(h.secure.data[TokenStore.refreshKey], 'rr1');

    await ctrl.signOut();
    expect(c.read(authStateProvider), isA<AuthGuest>());
    expect(h.secure.data, isEmpty);
    expect(h.adapter.count('/auth/logout'), 1);
  });

  test('sign-out still wipes locally when the server is unreachable', () async {
    final h = Harness((o) async {
      if (o.path == '/auth/logout') {
        throw DioException.connectionError(requestOptions: o, reason: 'offline');
      }
      return ok(userJson());
    });
    await h.signInWith();
    final c = containerFor(h);
    await c.read(authControllerProvider.future);
    await c.read(authControllerProvider.notifier).signOut();
    expect(h.tokens.hasRefreshToken, isFalse);
  });

  group('router redirect', () {
    const seen = true;
    String? r(AuthState a, String loc, {bool onboarding = seen}) =>
        appRedirect(a, Uri.parse(loc), onboardingSeen: onboarding);

    test('unknown -> splash remembering the target', () {
      expect(r(const AuthUnknown(), '/business/x'), '/splash?from=%2Fbusiness%2Fx');
      expect(r(const AuthUnknown(), '/splash'), isNull);
    });
    test('after restore the splash goes to the remembered target or home', () {
      expect(r(const AuthGuest(), '/splash?from=%2Fsearch'), '/search');
      expect(r(const AuthGuest(), '/splash'), '/home');
      expect(r(const AuthGuest(), '/splash', onboarding: false), '/welcome');
      expect(r(const AuthSessionOffline('x'), '/splash'), isNull);
    });
    test('guests: tab roots open, protected subtrees ask to sign in and come back', () {
      expect(r(const AuthGuest(), '/saved'), isNull);
      expect(r(const AuthGuest(), '/profile'), isNull);
      expect(r(const AuthGuest(), '/home'), isNull);
      expect(r(const AuthGuest(), '/profile/edit'), '/login?returnTo=%2Fprofile%2Fedit');
      expect(r(const AuthGuest(), '/chat/42'), '/login?returnTo=%2Fchat%2F42');
      expect(r(const AuthGuest(), '/requests'), '/login?returnTo=%2Frequests');
    });
    test('signed in users bounce off auth pages to returnTo, never off-site', () {
      final signed = AuthAuthenticated(AppUser.fromJson(userJson()));
      expect(r(signed, '/login'), '/home');
      expect(r(signed, '/login?returnTo=%2Fchat%2F42'), '/chat/42');
      expect(r(signed, '/register?returnTo=https%3A%2F%2Fevil.com'), '/home');
      expect(r(signed, '/register?returnTo=%2F%2Fevil.com'), '/home');
      expect(r(signed, '/chat/42'), isNull);
    });
    test('offline stored session cannot open protected pages (retry on splash)', () {
      expect(r(const AuthSessionOffline('x'), '/chat/1'), '/splash?from=%2Fchat%2F1');
      expect(r(const AuthSessionOffline('x'), '/home'), isNull);
    });
  });
}
