import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/listings_repository.dart';
import '../domain/listing_models.dart';

class ListingsNotifier extends PagedNotifier<Listing> {
  ListingsNotifier(this.query);
  final ListingQuery query;

  @override
  Future<Paged<Listing>> fetchPage(int page) =>
      ref.read(listingsRepositoryProvider).browse(query, page: page);
}

final listingsProvider = AsyncNotifierProvider.autoDispose
    .family<ListingsNotifier, PagedState<Listing>, ListingQuery>(ListingsNotifier.new);

final listingProvider = FutureProvider.autoDispose.family<Listing, String>(
  (ref, id) => ref.watch(listingsRepositoryProvider).byId(id),
);

/// Live posts of a business (also used on the business screen).
final businessListingsProvider = FutureProvider.autoDispose.family<List<Listing>, String>((
  ref,
  businessId,
) async {
  final page = await ref.watch(listingsRepositoryProvider).forBusiness(businessId);
  return page.items;
});

/// Whether the signed-in user saved a listing (guests: false, no call).
final listingSavedProvider = FutureProvider.autoDispose.family<bool, String>((ref, id) {
  if (ref.watch(currentUserProvider) == null) return false;
  return ref.watch(listingsRepositoryProvider).isSaved(id);
});
