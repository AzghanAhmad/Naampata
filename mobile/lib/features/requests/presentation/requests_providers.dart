import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/request_repository.dart';
import '../domain/request_models.dart';

class MyRequestsNotifier extends PagedNotifier<ConsumerRequest> {
  @override
  Future<Paged<ConsumerRequest>> fetchPage(int page) {
    ref.watch(currentUserProvider);
    return ref.read(requestRepositoryProvider).mine(page: page);
  }
}

final myRequestsProvider = AsyncNotifierProvider<MyRequestsNotifier, PagedState<ConsumerRequest>>(
  MyRequestsNotifier.new,
);

final categoriesProvider = FutureProvider<List<CategoryNode>>(
  (ref) => ref.watch(requestRepositoryProvider).categories(),
);

/// id -> name for every category (parents and children).
final categoryNamesProvider = Provider<Map<String, String>>((ref) {
  final out = <String, String>{};
  void walk(List<CategoryNode> l) {
    for (final c in l) {
      out[c.id] = c.name;
      walk(c.children);
    }
  }

  walk(ref.watch(categoriesProvider).value ?? const []);
  return out;
});

final countriesProvider = FutureProvider<List<Country>>(
  (ref) => ref.watch(requestRepositoryProvider).countries(),
);

final cityNameProvider = FutureProvider.family<String, String>(
  (ref, id) => ref.watch(requestRepositoryProvider).cityName(id),
);

/// A request to prefill the form from (edit or repost): the loaded list
/// first, otherwise the first page from the API.
final requestSourceProvider = FutureProvider.family<ConsumerRequest?, String>((ref, id) async {
  final loaded = ref.read(myRequestsProvider).value?.items;
  final hit = loaded?.where((r) => r.id == id).firstOrNull;
  if (hit != null) return hit;
  final page = await ref.read(requestRepositoryProvider).mine();
  return page.items.where((r) => r.id == id).firstOrNull;
});
