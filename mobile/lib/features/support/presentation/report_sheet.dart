import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/support_models.dart';
import 'support_providers.dart';

/// Opens the report bottom sheet. Reusable from any feature:
///
/// ```dart
/// showReportSheet(context, ReportTargetType.review, review.id);
/// showReportSheet(context, ReportTargetType.business, b.id, name: b.name);
/// ```
/// [id] must be the UUID of the target. Works for guests too (the API accepts
/// reports without a token). Resolves when the sheet closes; the result is
/// `true` once a report was sent.
Future<bool?> showReportSheet(
  BuildContext context,
  ReportTargetType type,
  String id, {
  String? name,
}) => showAppBottomSheet<bool>(
  context,
  builder: (ctx) => ReportForm(
    type: type,
    targetId: id,
    name: name,
    onDone: (sent) => Navigator.of(ctx).pop(sent),
  ),
);

/// Full-screen variant used by the `/report` route (deep links).
class ReportScreen extends StatelessWidget {
  const ReportScreen({super.key, this.type, this.targetId, this.name});
  final ReportTargetType? type;
  final String? targetId;
  final String? name;

  @override
  Widget build(BuildContext context) {
    final valid = type != null && (targetId?.isNotEmpty ?? false);
    return Scaffold(
      appBar: AppBar(title: const Text('Report')),
      body: SafeArea(
        child: valid
            ? ReportForm(
                type: type!,
                targetId: targetId!,
                name: name,
                onDone: (_) => context.canPop() ? context.pop() : context.go('/home'),
              )
            : const EmptyState(
                title: "This can't be reported",
                message: 'Open the item and use Report from there.',
                icon: Icons.flag_outlined,
              ),
      ),
    );
  }
}

/// Reason list + optional note. [onDone] gets `true` after a successful send.
class ReportForm extends ConsumerStatefulWidget {
  const ReportForm({
    super.key,
    required this.type,
    required this.targetId,
    required this.onDone,
    this.name,
  });

  final ReportTargetType type;
  final String targetId;
  final String? name;
  final ValueChanged<bool> onDone;

  @override
  ConsumerState<ReportForm> createState() => _ReportFormState();
}

class _ReportFormState extends ConsumerState<ReportForm> {
  final _note = TextEditingController();
  ReportReason? _reason;
  bool _sending = false;
  bool _sent = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final reason = _reason;
    if (reason == null) {
      setState(() => _error = 'Choose a reason.');
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = 'You need internet to send a report.');
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref
          .read(supportRepositoryProvider)
          .report(type: widget.type, targetId: widget.targetId, reason: reason, note: _note.text);
      if (mounted) setState(() => _sent = true);
    } on ApiException catch (e) {
      if (mounted) {
        setState(
          () => _error = e.kind == ApiErrorKind.rateLimited
              ? 'You have sent several reports in a short time. Please wait a minute and try again.'
              : e.message,
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    if (_sent) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle_outline_rounded, size: 48, color: AppColors.success),
            const SizedBox(height: 12),
            Text(
              'Thanks, we received your report.',
              textAlign: TextAlign.center,
              style: t.titleMedium,
            ),
            const SizedBox(height: 8),
            const Text(
              'Our team will take a look. We will not share who reported.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            AppButton(label: 'Done', onPressed: () => widget.onDone(true)),
          ],
        ),
      );
    }
    final who = (widget.name?.trim().isNotEmpty ?? false)
        ? widget.name!.trim()
        : 'this ${widget.type.noun}';
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Report $who', style: t.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          Text('What is wrong?', style: t.bodyMedium?.copyWith(color: AppColors.muted)),
          const SizedBox(height: 8),
          for (final r in ReportReason.values)
            ListTile(
              minTileHeight: 48,
              contentPadding: EdgeInsets.zero,
              selected: _reason == r,
              leading: Icon(
                _reason == r ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                color: _reason == r ? AppColors.brand600 : AppColors.muted,
              ),
              title: Text(r.label),
              onTap: _sending
                  ? null
                  : () => setState(() {
                      _reason = r;
                      _error = null;
                    }),
            ),
          const SizedBox(height: 8),
          AppTextField(
            label: 'Anything else we should know? (optional)',
            controller: _note,
            maxLength: ReportLimits.noteMax,
            showCounter: true,
            maxLines: 4,
            enabled: !_sending,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text(_error!, style: const TextStyle(color: AppColors.danger)),
            ),
          ],
          const SizedBox(height: 16),
          AppButton(label: 'Send report', loading: _sending, onPressed: _send),
          const SizedBox(height: 8),
          AppButton(
            label: 'Cancel',
            variant: AppButtonVariant.ghost,
            onPressed: _sending ? null : () => widget.onDone(false),
          ),
        ],
      ),
    );
  }
}
