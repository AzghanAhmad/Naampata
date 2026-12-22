import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../core/providers.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/settings_repository.dart';
import '../domain/settings_models.dart';

final settingsRepositoryProvider = Provider<SettingsRepository>(
  (ref) => SettingsRepository(ref.watch(apiClientProvider)),
);

final sessionsProvider = FutureProvider<List<SessionInfo>>((ref) {
  ref.watch(currentUserProvider);
  return ref.watch(settingsRepositoryProvider).sessions();
});

class ActivityNotifier extends PagedNotifier<ActivityEntry> {
  @override
  Future<PagedState<ActivityEntry>> build() {
    ref.watch(currentUserProvider);
    return super.build();
  }

  @override
  Future<Paged<ActivityEntry>> fetchPage(int page) =>
      ref.read(settingsRepositoryProvider).activity(page: page);
}

final activityProvider = AsyncNotifierProvider<ActivityNotifier, PagedState<ActivityEntry>>(
  ActivityNotifier.new,
);

/// Notification preferences with optimistic toggles.
class PreferencesNotifier extends AsyncNotifier<List<NotificationPreference>> {
  @override
  Future<List<NotificationPreference>> build() {
    ref.watch(currentUserProvider);
    return ref.read(settingsRepositoryProvider).preferences();
  }

  /// Updates one category. Throws on failure after restoring the old value.
  Future<void> setPref(NotificationPreference p, {bool? inApp, bool? email}) async {
    if (p.locked) return;
    final before = state.value;
    if (before == null) return;
    final next = p.copyWith(inApp: inApp, email: email);
    state = AsyncData([for (final x in before) x.category == p.category ? next : x]);
    try {
      await ref
          .read(settingsRepositoryProvider)
          .setPreference(p.category, inApp: next.inApp, email: next.email);
    } catch (_) {
      state = AsyncData(before);
      rethrow;
    }
  }
}

final notificationPrefsProvider =
    AsyncNotifierProvider<PreferencesNotifier, List<NotificationPreference>>(
      PreferencesNotifier.new,
    );
