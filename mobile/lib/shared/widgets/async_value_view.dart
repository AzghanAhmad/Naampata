import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'loading_view.dart';
import 'state_views.dart';

/// Renders an [AsyncValue] so a screen is NEVER blank:
/// loading -> skeleton, error -> [ErrorState] with retry,
/// data -> [data], or [EmptyState] when [isEmpty] says so.
///
/// ```dart
/// AsyncValueView<List<Item>>(
///   value: ref.watch(itemsProvider),
///   isEmpty: (items) => items.isEmpty,
///   emptyTitle: 'Nothing saved yet',
///   emptyMessage: 'Tap Save on a business to keep it here.',
///   onRetry: () => ref.invalidate(itemsProvider),
///   data: (items) => ListView(...),
/// )
/// ```
class AsyncValueView<T> extends StatelessWidget {
  const AsyncValueView({
    super.key,
    required this.value,
    required this.data,
    this.isEmpty,
    this.emptyTitle = 'Nothing here yet',
    this.emptyMessage,
    this.emptyIcon = Icons.inbox_outlined,
    this.emptyActionLabel,
    this.onEmptyAction,
    this.onRetry,
    this.loading,
  });

  final AsyncValue<T> value;
  final Widget Function(T data) data;
  final bool Function(T data)? isEmpty;
  final String emptyTitle;
  final String? emptyMessage;
  final IconData emptyIcon;
  final String? emptyActionLabel;
  final VoidCallback? onEmptyAction;
  final VoidCallback? onRetry;

  /// Custom loading widget (default: [SkeletonList]).
  final Widget? loading;

  @override
  Widget build(BuildContext context) {
    // Keep showing previous data while refreshing; show errors only if no data.
    if (value.hasValue) return _content(value.requireValue);
    if (value.hasError) {
      return ErrorState(error: value.error, onRetry: onRetry);
    }
    return loading ?? const SkeletonList();
  }

  Widget _content(T d) {
    if (isEmpty != null && isEmpty!(d)) {
      return EmptyState(
        title: emptyTitle,
        message: emptyMessage,
        icon: emptyIcon,
        actionLabel: emptyActionLabel,
        onAction: onEmptyAction,
      );
    }
    return data(d);
  }
}
