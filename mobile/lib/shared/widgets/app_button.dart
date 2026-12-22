import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_colors.dart';

enum AppButtonVariant { primary, secondary, outline, ghost, danger }

/// Web button parity: primary (brand), secondary (navy-50), outline, ghost,
/// danger. Min height 48, radius 12. `loading` shows a spinner and disables.
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.loading = false,
    this.icon,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final bool loading;
  final IconData? icon;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    final fg = switch (variant) {
      AppButtonVariant.primary || AppButtonVariant.danger => Colors.white,
      AppButtonVariant.secondary => AppColors.navy900,
      AppButtonVariant.outline || AppButtonVariant.ghost => AppColors.ink,
    };
    final child = Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (loading) ...[
          SizedBox(
            width: 18,
            height: 18,
            child: CircularProgressIndicator(strokeWidth: 2, color: fg),
          ),
          const SizedBox(width: 10),
        ] else if (icon != null) ...[
          Icon(icon, size: 18),
          const SizedBox(width: 8),
        ],
        Flexible(child: Text(label, textAlign: TextAlign.center)),
      ],
    );
    final handler = enabled ? onPressed : null;
    final Widget button = switch (variant) {
      AppButtonVariant.primary => FilledButton(onPressed: handler, child: child),
      AppButtonVariant.danger => FilledButton(
        onPressed: handler,
        style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
        child: child,
      ),
      AppButtonVariant.secondary => FilledButton(
        onPressed: handler,
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.navy50,
          foregroundColor: AppColors.navy900,
        ),
        child: child,
      ),
      AppButtonVariant.outline => OutlinedButton(onPressed: handler, child: child),
      AppButtonVariant.ghost => TextButton(
        onPressed: handler,
        style: TextButton.styleFrom(foregroundColor: AppColors.ink),
        child: child,
      ),
    };
    return Semantics(
      button: true,
      enabled: enabled,
      label: loading ? '$label, loading' : null,
      child: expand ? SizedBox(width: double.infinity, child: button) : button,
    );
  }
}
