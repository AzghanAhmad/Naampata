import 'package:flutter_test/flutter_test.dart';
import 'package:naampata_mobile/core/storage/token_store.dart';

import '../helpers/fakes.dart';

void main() {
  test('persists ONLY the refresh token; access token stays in memory', () async {
    final secure = FakeSecureStore();
    final store = TokenStore(secure);
    await store.init();
    expect(store.hasRefreshToken, isFalse);

    await store.saveSession(accessToken: 'acc', refreshToken: 'ref', expiresInSeconds: 900);
    expect(secure.data, {TokenStore.refreshKey: 'ref'});
    expect(secure.data.values, isNot(contains('acc')));
    expect(store.accessToken, 'acc');
    expect(store.hasFreshAccessToken(), isTrue);
  });

  test('a new store (app restart) restores the refresh token but no access token', () async {
    final secure = FakeSecureStore();
    await TokenStore(secure)
        .saveSession(accessToken: 'acc', refreshToken: 'ref', expiresInSeconds: 900);
    final restarted = TokenStore(secure);
    await restarted.init();
    expect(restarted.refreshToken, 'ref');
    expect(restarted.accessToken, isNull);
    expect(restarted.hasFreshAccessToken(), isFalse);
  });

  test('expiry honours the skew', () async {
    var now = DateTime(2026, 1, 1, 12);
    final store = TokenStore(FakeSecureStore(), clock: () => now);
    await store.saveSession(accessToken: 'a', refreshToken: 'r', expiresInSeconds: 60);
    expect(store.hasFreshAccessToken(), isTrue);
    now = now.add(const Duration(seconds: 45));
    expect(store.hasFreshAccessToken(), isFalse); // within 20 s of expiry
    expect(store.hasFreshAccessToken(skew: Duration.zero), isTrue);
    now = now.add(const Duration(seconds: 30));
    expect(store.hasFreshAccessToken(skew: Duration.zero), isFalse);
  });

  test('clear wipes memory and storage', () async {
    final secure = FakeSecureStore();
    final store = TokenStore(secure);
    await store.saveSession(accessToken: 'a', refreshToken: 'r', expiresInSeconds: 60);
    await store.clear();
    expect(store.accessToken, isNull);
    expect(store.refreshToken, isNull);
    expect(secure.data, isEmpty);
  });

  test('a corrupt keystore starts signed out instead of crashing', () async {
    final secure = FakeSecureStore()..failReads = true;
    final store = TokenStore(secure);
    await store.init();
    expect(store.hasRefreshToken, isFalse);
  });
}
