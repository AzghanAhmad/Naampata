import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/paged.dart';

/// Accumulated pages for infinite scroll.
class PagedState<T> {
  const PagedState({
    required this.items,
    required this.page,
    required this.totalPages,
    required this.total,
    this.meta = const {},
    this.loadingMore = false,
    this.loadMoreError,
  });

  factory PagedState.fromPage(Paged<T> p) => PagedState(
    items: p.items,
    page: p.page,
    totalPages: p.totalPages,
    total: p.total,
    meta: p.meta,
  );

  final List<T> items;
  final int page;
  final int totalPages;
  final int total;
  final Map<String, dynamic> meta;
  final bool loadingMore;
  final Object? loadMoreError;

  bool get hasMore => page < totalPages;

  PagedState<T> copyWith({
    List<T>? items,
    int? page,
    int? totalPages,
    int? total,
    Map<String, dynamic>? meta,
    bool? loadingMore,
    Object? loadMoreError,
    bool clearError = false,
  }) => PagedState(
    items: items ?? this.items,
    page: page ?? this.page,
    totalPages: totalPages ?? this.totalPages,
    total: total ?? this.total,
    meta: meta ?? this.meta,
    loadingMore: loadingMore ?? this.loadingMore,
    loadMoreError: clearError ? null : (loadMoreError ?? this.loadMoreError),
  );
}

/// Base class for paginated lists. Subclass and implement [fetchPage]:
///
/// ```dart
/// class ReviewsNotifier extends PagedNotifier<Review> {
///   @override
///   Future<Paged<Review>> fetchPage(int page) =>
///       ref.read(reviewRepositoryProvider).list(page: page);
/// }
/// final reviewsProvider =
///     AsyncNotifierProvider<ReviewsNotifier, PagedState<Review>>(ReviewsNotifier.new);
/// ```
/// Family arguments go through the notifier constructor (Riverpod 3).
abstract class PagedNotifier<T> extends AsyncNotifier<PagedState<T>> {
  Future<Paged<T>> fetchPage(int page);

  @override
  Future<PagedState<T>> build() async => PagedState.fromPage(await fetchPage(1));

  /// Pull-to-refresh: reloads page 1, keeping old items visible meanwhile.
  Future<void> refresh() async {
    ref.invalidateSelf();
    try {
      await future;
    } catch (_) {
      // The error is exposed through `state`.
    }
  }

  /// Loads the next page (no-op while loading or when finished).
  Future<void> loadMore() async {
    final cur = state.value;
    if (cur == null || cur.loadingMore || !cur.hasMore) return;
    state = AsyncData(cur.copyWith(loadingMore: true, clearError: true));
    try {
      final next = await fetchPage(cur.page + 1);
      state = AsyncData(
        cur.copyWith(
          items: [...cur.items, ...next.items],
          page: next.page,
          totalPages: next.totalPages,
          total: next.total,
          meta: next.meta,
          loadingMore: false,
        ),
      );
    } catch (e) {
      state = AsyncData(cur.copyWith(loadingMore: false, loadMoreError: e));
    }
  }
}
