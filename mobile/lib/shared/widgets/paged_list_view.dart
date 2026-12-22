import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/errors/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../models/paged_state.dart';
import 'loading_view.dart';
import 'state_views.dart';

/// Infinite-scroll list with pull-to-refresh, skeleton first load, error with
/// retry, empty state, and a footer spinner / retry while loading more.
///
/// Pair with a [PagedNotifier]:
/// ```dart
/// final state = ref.watch(reviewsProvider);
/// final notifier = ref.read(reviewsProvider.notifier);
/// PagedListView<Review>(
///   value: state,
///   itemBuilder: (context, review, i) => ReviewCard(review),
///   onRefresh: notifier.refresh,
///   onLoadMore: notifier.loadMore,
///   emptyTitle: 'No reviews yet',
/// )
/// ```
class PagedListView<T> extends StatefulWidget {
  const PagedListView({
    super.key,
    required this.value,
    required this.itemBuilder,
    required this.onRefresh,
    required this.onLoadMore,
    this.emptyTitle = 'Nothing here yet',
    this.emptyMessage,
    this.emptyIcon = Icons.inbox_outlined,
    this.emptyActionLabel,
    this.onEmptyAction,
    this.padding = const EdgeInsets.all(16),
    this.separator = const SizedBox(height: 12),
    this.header,
    this.loadMoreThreshold = 300,
  });

  final AsyncValue<PagedState<T>> value;
  final Widget Function(BuildContext context, T item, int index) itemBuilder;
  final Future<void> Function() onRefresh;
  final Future<void> Function() onLoadMore;
  final String emptyTitle;
  final String? emptyMessage;
  final IconData emptyIcon;
  final String? emptyActionLabel;
  final VoidCallback? onEmptyAction;
  final EdgeInsetsGeometry padding;
  final Widget separator;

  /// Optional widget shown above the first item (not shown when empty).
  final Widget? header;
  final double loadMoreThreshold;

  @override
  State<PagedListView<T>> createState() => _PagedListViewState<T>();
}

class _PagedListViewState<T> extends State<PagedListView<T>> {
  final _controller = ScrollController();

  @override
  void initState() {
    super.initState();
    _controller.addListener(_onScroll);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_controller.hasClients) return;
    final pos = _controller.position;
    if (pos.pixels >= pos.maxScrollExtent - widget.loadMoreThreshold) {
      widget.onLoadMore();
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.value;
    if (!v.hasValue) {
      if (v.hasError) {
        return ErrorState(error: v.error, onRetry: () => widget.onRefresh());
      }
      return const SkeletonList();
    }
    final s = v.requireValue;
    if (s.items.isEmpty) {
      return RefreshIndicator(
        onRefresh: widget.onRefresh,
        child: LayoutBuilder(
          builder: (context, c) => ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              SizedBox(
                height: c.maxHeight,
                child: EmptyState(
                  title: widget.emptyTitle,
                  message: widget.emptyMessage,
                  icon: widget.emptyIcon,
                  actionLabel: widget.emptyActionLabel,
                  onAction: widget.onEmptyAction,
                ),
              ),
            ],
          ),
        ),
      );
    }
    final hasHeader = widget.header != null;
    final footer = s.loadingMore || s.loadMoreError != null ? 1 : 0;
    final count = s.items.length + footer + (hasHeader ? 1 : 0);
    return RefreshIndicator(
      onRefresh: widget.onRefresh,
      child: ListView.separated(
        controller: _controller,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: widget.padding,
        itemCount: count,
        separatorBuilder: (_, _) => widget.separator,
        itemBuilder: (context, i) {
          if (hasHeader && i == 0) return widget.header!;
          final index = hasHeader ? i - 1 : i;
          if (index >= s.items.length) return _Footer(state: s, onRetry: widget.onLoadMore);
          return widget.itemBuilder(context, s.items[index], index);
        },
      ),
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer({required this.state, required this.onRetry});
  final PagedState<dynamic> state;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    if (state.loadMoreError != null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Column(
          children: [
            Text(
              friendlyError(state.loadMoreError),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted),
            ),
            TextButton(onPressed: onRetry, child: const Text('Try again')),
          ],
        ),
      );
    }
    return const Padding(
      padding: EdgeInsets.symmetric(vertical: 16),
      child: Center(
        child: SizedBox(
          width: 24,
          height: 24,
          child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.brand500),
        ),
      ),
    );
  }
}
