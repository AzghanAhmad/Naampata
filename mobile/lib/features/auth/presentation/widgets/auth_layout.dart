import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';

/// Shared frame for auth screens: logo, title, scrollable centered column.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.title,
    this.subtitle,
    required this.children,
    this.showBack = true,
  });

  final String title;
  final String? subtitle;
  final List<Widget> children;
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: showBack, backgroundColor: Colors.transparent),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Image.asset(
                      'assets/images/logo.png',
                      height: 32,
                      semanticLabel: 'NAAMPATA',
                    ),
                  ),
                  const SizedBox(height: 24),
                  Semantics(
                    header: true,
                    child: Text(
                      title,
                      style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (subtitle != null) ...[
                    const SizedBox(height: 8),
                    Text(subtitle!, style: t.bodyMedium?.copyWith(color: AppColors.muted)),
                  ],
                  const SizedBox(height: 24),
                  ...children,
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

enum NoticeTone { info, success, warning, danger }

/// Inline message box (web `Notice`).
class InlineNotice extends StatelessWidget {
  const InlineNotice(this.message, {super.key, this.tone = NoticeTone.danger});
  final String message;
  final NoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, icon) = switch (tone) {
      NoticeTone.info => (const Color(0xFFEFF6FF), const Color(0xFF1D4ED8), Icons.info_outline),
      NoticeTone.success => (
        const Color(0xFFF0FDF4),
        const Color(0xFF15803D),
        Icons.check_circle_outline,
      ),
      NoticeTone.warning => (
        const Color(0xFFFFFBEB),
        const Color(0xFF92400E),
        Icons.warning_amber_rounded,
      ),
      NoticeTone.danger => (const Color(0xFFFEF2F2), const Color(0xFFB91C1C), Icons.error_outline),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: fg, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Text(message, style: TextStyle(color: fg, fontSize: 14)),
            ),
          ],
        ),
      ),
    );
  }
}
