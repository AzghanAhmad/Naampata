import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/errors/api_exception.dart';
import '../../core/providers.dart';
import '../../core/theme/app_colors.dart';
import 'app_button.dart';

// ------------------------------------------------------------ star rating --

/// Filled brand stars. Display-only by default; pass [onChanged] for input.
class StarRating extends StatelessWidget {
  const StarRating({super.key, required this.rating, this.size = 18, this.onChanged});

  final double rating;
  final double size;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final interactive = onChanged != null;
    final rounded = rating.round();
    final stars = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= 5; i++)
          interactive
              ? SizedBox(
                  width: 48,
                  height: 48,
                  child: IconButton(
                    padding: EdgeInsets.zero,
                    tooltip: '$i ${i == 1 ? 'star' : 'stars'}',
                    onPressed: () => onChanged!(i),
                    icon: Icon(
                      i <= rounded ? Icons.star_rounded : Icons.star_border_rounded,
                      size: size,
                      color: i <= rounded ? AppColors.brand500 : AppColors.starEmpty,
                    ),
                  ),
                )
              : Icon(
                  i <= rounded ? Icons.star_rounded : Icons.star_border_rounded,
                  size: size,
                  color: i <= rounded ? AppColors.brand500 : AppColors.starEmpty,
                ),
      ],
    );
    if (interactive) return stars;
    return Semantics(
      label: 'Rated ${rating.toStringAsFixed(1)} out of 5',
      child: ExcludeSemantics(child: stars),
    );
  }
}

// ------------------------------------------------------------------ toast --

abstract final class AppToast {
  /// Floating snackbar. Use [error] for failures.
  static void show(BuildContext context, String message, {bool error = false}) {
    final messenger = ScaffoldMessenger.of(context);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(message),
          backgroundColor: error ? AppColors.danger : AppColors.navy900,
          duration: Duration(seconds: error ? 5 : 3),
        ),
      );
  }

  /// Shows the user-friendly message for any thrown object.
  static void error(BuildContext context, Object err) =>
      show(context, friendlyError(err), error: true);
}

// ---------------------------------------------------------------- dialogs --

/// Confirmation dialog. Returns `true` when confirmed.
Future<bool> showConfirmDialog(
  BuildContext context, {
  required String title,
  String? message,
  String confirmLabel = 'Confirm',
  String cancelLabel = 'Cancel',
  bool destructive = false,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: message == null ? null : Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: Text(cancelLabel)),
        TextButton(
          style: destructive ? TextButton.styleFrom(foregroundColor: AppColors.danger) : null,
          onPressed: () => Navigator.of(ctx).pop(true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result ?? false;
}

/// Modal bottom sheet with the app styling and keyboard-safe padding.
Future<T?> showAppBottomSheet<T>(
  BuildContext context, {
  required WidgetBuilder builder,
  bool isScrollControlled = true,
}) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: isScrollControlled,
  useSafeArea: true,
  builder: (ctx) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
    child: builder(ctx),
  ),
);

// ----------------------------------------------------------- offline bar --

/// Slim banner shown while the device is offline. Lives in the app shell.
class OfflineBanner extends ConsumerWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final online = ref.watch(isOnlineProvider);
    return AnimatedSize(
      duration: const Duration(milliseconds: 180),
      child: online
          ? const SizedBox(width: double.infinity)
          : Semantics(
              liveRegion: true,
              child: Container(
                width: double.infinity,
                color: AppColors.navy900,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                child: const Row(
                  children: [
                    Icon(Icons.wifi_off_rounded, size: 16, color: Colors.white),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        "You're offline. Some things won't work until you reconnect.",
                        style: TextStyle(color: Colors.white, fontSize: 13),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}

// --------------------------------------------------------- section header --

class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.subtitle, this.actionLabel, this.onAction});
  final String title;

  /// Short muted line under the title.
  final String? subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(
                  header: true,
                  child: Text(
                    title,
                    style: t.titleLarge?.copyWith(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -0.3,
                      color: AppColors.navy900,
                    ),
                  ),
                ),
                if (subtitle != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(subtitle!, style: t.bodySmall?.copyWith(color: AppColors.muted)),
                  ),
              ],
            ),
          ),
          if (actionLabel != null) TextButton(onPressed: onAction, child: Text(actionLabel!)),
        ],
      ),
    );
  }
}

// ------------------------------------------------------ feature placeholder --

/// TEMPORARY screen for features that are not built yet. Replace it.
class FeaturePlaceholder extends StatelessWidget {
  const FeaturePlaceholder(this.title, {super.key, this.actions});
  final String title;
  final List<Widget>? actions;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.construction_rounded, size: 48, color: AppColors.muted),
            const SizedBox(height: 12),
            Text(
              '$title: coming in the next phase',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            ...?actions,
          ],
        ),
      ),
    ),
  );
}

/// Convenience for placeholder actions.
class PlaceholderButton extends StatelessWidget {
  const PlaceholderButton({super.key, required this.label, required this.onPressed});
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 16),
    child: AppButton(
      label: label,
      onPressed: onPressed,
      variant: AppButtonVariant.outline,
      expand: false,
    ),
  );
}
