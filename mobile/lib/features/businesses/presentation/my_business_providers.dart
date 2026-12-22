import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/presentation/auth_controller.dart';
import '../data/my_business_repository.dart';
import '../domain/my_business_models.dart';

/// The signed-in user's business (null = none). Resets on sign-out.
final myBusinessProvider = FutureProvider<MyBusiness?>((ref) {
  if (ref.watch(currentUserProvider) == null) return null;
  return ref.watch(myBusinessRepositoryProvider).mine();
});

class StatsWindowNotifier extends Notifier<String> {
  @override
  String build() => '7d';
  void set(String v) => state = v;
}

final statsWindowProvider = NotifierProvider<StatsWindowNotifier, String>(StatsWindowNotifier.new);

/// Stats of [businessId] for the selected window.
final myBusinessStatsProvider = FutureProvider.family<BusinessStats, String>((ref, id) {
  final window = ref.watch(statsWindowProvider);
  return ref.watch(myBusinessRepositoryProvider).stats(id, window);
});

/// Unread customer requests for the business inbox.
final myBusinessRequestsUnreadProvider = FutureProvider<int>(
  (ref) => ref.watch(myBusinessRepositoryProvider).unreadRequests(),
);

/// Every business the signed-in user runs. The backend currently allows one
/// business per account (`GET /businesses/mine` returns one owner view or
/// null), so the single result is wrapped into a list; the UI already handles
/// many. Empty for guests; errors propagate to the UI.
final myBusinessesProvider = FutureProvider<List<MyBusiness>>((ref) async {
  final b = await ref.watch(myBusinessProvider.future);
  return b == null ? const <MyBusiness>[] : [b];
});
