import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_colors.dart';

enum BadgeTone { neutral, brand, navy, success, warning, danger, info }

/// Pill badge (12 px medium, inset ring) with the web tones.
class AppBadge extends StatelessWidget {
  const AppBadge(this.label, {super.key, this.tone = BadgeTone.neutral, this.dot = false});

  final String label;
  final BadgeTone tone;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, ring) = switch (tone) {
      BadgeTone.neutral => (AppColors.slate100, AppColors.slate700, AppColors.line),
      BadgeTone.brand => (AppColors.brand50, AppColors.brand700, AppColors.brand100),
      BadgeTone.navy => (AppColors.navy50, AppColors.navy900, AppColors.navy100),
      BadgeTone.success => (
        const Color(0xFFF0FDF4),
        const Color(0xFF15803D),
        const Color(0xFFBBF7D0),
      ),
      BadgeTone.warning => (
        const Color(0xFFFFFBEB),
        const Color(0xFF92400E),
        const Color(0xFFFDE68A),
      ),
      BadgeTone.danger => (
        const Color(0xFFFEF2F2),
        const Color(0xFFB91C1C),
        const Color(0xFFFECACA),
      ),
      BadgeTone.info => (const Color(0xFFEFF6FF), const Color(0xFF1D4ED8), const Color(0xFFBFDBFE)),
    };
    return DecoratedBox(
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: ring),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (dot) ...[
              Container(
                width: 6,
                height: 6,
                decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
            ],
            Text(
              label,
              style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w500),
            ),
          ],
        ),
      ),
    );
  }
}
