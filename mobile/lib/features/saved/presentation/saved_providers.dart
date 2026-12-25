import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/presentation/auth_controller.dart';
import '../../businesses/presentation/business_providers.dart';
import '../../following/domain/following_models.dart';
import '../../listings/presentation/listings_providers.dart';
import '../data/saved_repository.dart';
import '../domain/saved_models.dart';

class SavedNotifier extends AsyncNotifier<List<SavedItem>> {
  @override
  Future<List<SavedItem>> build() {
    ref.watch(currentUserProvider);
    return ref.watch(savedRepositoryProvider).saved();
  }

  Future<void> refresh() async {
    ref.invalidateSelf();
    try {
      await future;
    } catch (_) {}
  }

  /// Removes one row; on failure the list is restored and the error rethrown.
  Future<void> remove(SavedItem item) async {
    final before = state.value;
    if (before == null) return;
    state = AsyncData([
      for (final i in before)
        if (!(i.id == item.id && i.type == item.type)) i,
    ]);
    try {
      await ref.read(savedRepositoryProvider).unsave(item);
      ref.invalidate(businessEngagementProvider(item.id));
      ref.invalidate(listingSavedProvider(item.id));
    } catch (_) {
      state = AsyncData(before);
      rethrow;
    }
  }

  Future<void> clearAll() async {
    final before = state.value;
    await ref.read(savedRepositoryProvider).clearSaved();
    state = const AsyncData([]);
    if (before == null) ref.invalidateSelf();
    ref.invalidate(listingSavedProvider);
    ref.invalidate(businessEngagementProvider);
  }
}

final savedProvider = AsyncNotifierProvider<SavedNotifier, List<SavedItem>>(SavedNotifier.new);

class FollowingNotifier extends AsyncNotifier<List<FollowedBusiness>> {
  @override
  Future<List<FollowedBusiness>> build() {
    ref.watch(currentUserProvider);
    return ref.watch(savedRepositoryProvider).following();
  }

  Future<void> refresh() async {
    ref.invalidateSelf();
    try {
      await future;
    } catch (_) {}
  }

  Future<void> unfollow(FollowedBusiness b) async {
    final before = state.value;
    if (before == null) return;
    state = AsyncData([
      for (final i in before)
        if (i.id != b.id) i,
    ]);
    try {
      await ref.read(savedRepositoryProvider).unfollow(b.id);
      ref.invalidate(businessEngagementProvider(b.id));
    } catch (_) {
      state = AsyncData(before);
      rethrow;
    }
  }
}

final followingProvider = AsyncNotifierProvider<FollowingNotifier, List<FollowedBusiness>>(
  FollowingNotifier.new,
);

/// Call after ANY save / unsave / follow / unfollow / clear so the Saved and
/// Following lists refetch (they live in an IndexedStack and never rebuild).
/// Accepts a [WidgetRef] or a [Ref].
void invalidateEngagementLists(dynamic ref) {
  ref.invalidate(savedProvider);
  ref.invalidate(followingProvider);
}
