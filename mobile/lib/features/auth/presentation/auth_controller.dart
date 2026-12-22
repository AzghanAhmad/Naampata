import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../data/auth_repository.dart';
import '../domain/auth_models.dart';

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepository(
    api: ref.watch(apiClientProvider),
    tokens: ref.watch(tokenStoreProvider),
    refresher: ref.watch(tokenRefresherProvider),
  ),
);

/// Session state.
sealed class AuthState {
  const AuthState();
}

/// Restoring the session on launch.
class AuthUnknown extends AuthState {
  const AuthUnknown();
}

class AuthGuest extends AuthState {
  const AuthGuest();
}

class AuthAuthenticated extends AuthState {
  const AuthAuthenticated(this.user);
  final AppUser user;
}

/// A stored session exists but the server could not be reached. The session
/// is kept (never signed out on network trouble); the UI offers Retry.
class AuthSessionOffline extends AuthState {
  const AuthSessionOffline(this.reason);
  final Object reason;
}

/// Owns the session. `state` is an `AsyncValue<AuthState>`: loading while
/// restoring on launch (router shows the splash), then always data.
class AuthController extends AsyncNotifier<AuthState> {
  bool _restoring = true;

  AuthRepository get _repo => ref.read(authRepositoryProvider);

  @override
  Future<AuthState> build() async {
    final sub = _repo.onSessionEnded.listen((_) {
      // Forced end (refresh refused). Ignore during initial restore: the
      // restore result already says guest.
      if (!_restoring) state = const AsyncData(AuthGuest());
    });
    ref.onDispose(sub.cancel);
    return _restore();
  }

  Future<AuthState> _restore() async {
    _restoring = true;
    try {
      final result = await _repo.restoreSession();
      return switch (result) {
        RestoredGuest() => const AuthGuest(),
        RestoredUser(:final user) => AuthAuthenticated(user),
        RestoredOffline(:final reason) => AuthSessionOffline(reason),
      };
    } catch (e) {
      return AuthSessionOffline(e);
    } finally {
      _restoring = false;
    }
  }

  /// Retry after [AuthSessionOffline].
  Future<void> retryRestore() async {
    state = const AsyncLoading<AuthState>();
    state = AsyncData(await _restore());
  }

  /// Email + password. Throws [ApiException]; the screen shows the message.
  Future<void> signIn(String email, String password) async {
    final user = await _repo.login(email: email, password: password);
    state = AsyncData(AuthAuthenticated(user));
  }

  /// Registration step 2: the emailed code signs the user in.
  Future<void> completeRegistration({required String challengeId, required String code}) async {
    final user = await _repo.verifyCode(challengeId: challengeId, code: code);
    state = AsyncData(AuthAuthenticated(user));
  }

  Future<void> signOut() async {
    await _repo.logout();
    state = const AsyncData(AuthGuest());
  }

  Future<void> signOutEverywhere() async {
    await _repo.logoutAll();
    state = const AsyncData(AuthGuest());
  }

  /// Reloads `GET /users/me` (e.g. after a profile change).
  Future<void> refreshUser() async {
    try {
      final user = await _repo.me();
      state = AsyncData(AuthAuthenticated(user));
    } on ApiException catch (e) {
      if (e.isSessionEnded || e.isUnauthorized) {
        state = const AsyncData(AuthGuest());
      }
      // Connectivity errors: keep the current user.
    }
  }

  /// Publish an updated account you already have (e.g. `PATCH /users/me`).
  void updateUser(AppUser user) => state = AsyncData(AuthAuthenticated(user));
}

final authControllerProvider = AsyncNotifierProvider<AuthController, AuthState>(AuthController.new);

/// Convenience: the effective [AuthState] (unknown while restoring).
final authStateProvider = Provider<AuthState>(
  (ref) => ref.watch(authControllerProvider).value ?? const AuthUnknown(),
);

/// Signed-in account or null. Watch this from user-scoped providers so they
/// reset on sign-out / account switch.
final currentUserProvider = Provider<AppUser?>((ref) {
  final s = ref.watch(authStateProvider);
  return s is AuthAuthenticated ? s.user : null;
});

final isSignedInProvider = Provider<bool>((ref) => ref.watch(currentUserProvider) != null);
