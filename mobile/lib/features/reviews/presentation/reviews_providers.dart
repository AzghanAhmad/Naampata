import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/review_repository.dart';
import '../domain/review_models.dart';

typedef ReviewsQuery = ({String? businessId, String? listingId, ReviewSort sort});

/// Reviews of a business (or listing) for one sort order.
class TargetReviewsNotifier extends PagedNotifier<Review> {
  TargetReviewsNotifier(this.query);
  final ReviewsQuery query;

  @override
  Future<Paged<Review>> fetchPage(int page) {
    ref.watch(currentUserProvider); // markedHelpful depends on the viewer
    return ref
        .read(reviewRepositoryProvider)
        .list(
          businessId: query.businessId,
          listingId: query.listingId,
          sort: query.sort,
          page: page,
        );
  }

  /// Optimistic helpful toggle; reverts and rethrows on failure.
  Future<void> toggleHelpful(Review r) async {
    final cur = state.value;
    if (cur == null) return;
    void apply(Review next) => state = AsyncData(
      cur.copyWith(items: [for (final i in state.value!.items) i.id == r.id ? next : i]),
    );
    final nowMarked = !r.markedHelpful;
    apply(
      r.copyWith(
        markedHelpful: nowMarked,
        helpfulCount: (r.helpfulCount + (nowMarked ? 1 : -1)).clamp(0, 1 << 30),
      ),
    );
    try {
      await ref.read(reviewRepositoryProvider).toggleHelpful(r.id);
    } catch (_) {
      apply(r);
      rethrow;
    }
  }
}

final targetReviewsProvider =
    AsyncNotifierProvider.family<TargetReviewsNotifier, PagedState<Review>, ReviewsQuery>(
      TargetReviewsNotifier.new,
    );

class MyReviewsNotifier extends PagedNotifier<Review> {
  MyReviewsNotifier(this.status);
  final ReviewStatus? status;

  @override
  Future<Paged<Review>> fetchPage(int page) {
    ref.watch(currentUserProvider);
    return ref.read(reviewRepositoryProvider).mine(status: status, page: page);
  }
}

final myReviewsProvider =
    AsyncNotifierProvider.family<MyReviewsNotifier, PagedState<Review>, ReviewStatus?>(
      MyReviewsNotifier.new,
    );

final ratingSummaryProvider =
    FutureProvider.family<RatingSummary?, ({String? businessId, String? slug})>(
      (ref, a) =>
          ref.watch(reviewRepositoryProvider).summary(businessId: a.businessId, slug: a.slug),
    );

final reviewByIdProvider = FutureProvider.family<Review, String>((ref, id) {
  ref.watch(currentUserProvider);
  return ref.watch(reviewRepositoryProvider).byId(id);
});

/// Call after any create / edit / delete.
void invalidateReviews(WidgetRef ref) {
  ref.invalidate(targetReviewsProvider);
  ref.invalidate(myReviewsProvider);
  ref.invalidate(ratingSummaryProvider);
  ref.invalidate(reviewByIdProvider);
}
