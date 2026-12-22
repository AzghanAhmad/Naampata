import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../shared/widgets/widgets.dart';
import '../../data/review_repository.dart';
import '../../domain/review_models.dart';

Future<void> showReportReviewSheet(BuildContext context, WidgetRef ref, Review review) async {
  final sent = await showAppBottomSheet<bool>(
    context,
    builder: (_) => _ReportSheet(review: review),
  );
  if (sent == true && context.mounted) {
    AppToast.show(context, 'Thanks. We received your report.');
  }
}

class _ReportSheet extends ConsumerStatefulWidget {
  const _ReportSheet({required this.review});
  final Review review;

  @override
  ConsumerState<_ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<_ReportSheet> {
  ReportReason? _reason;
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_reason == null) {
      setState(() => _error = 'Choose a reason.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(reviewRepositoryProvider).report(widget.review.id, _reason!, note: _note.text);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Report this review', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 4),
          const Text('Tell us what is wrong. We will take a look.'),
          RadioGroup<ReportReason>(
            groupValue: _reason,
            onChanged: (v) => setState(() => _reason = v),
            child: Column(
              children: [
                for (final r in ReportReason.values)
                  RadioListTile<ReportReason>(
                    value: r,
                    title: Text(r.label),
                    contentPadding: EdgeInsets.zero,
                  ),
              ],
            ),
          ),
          AppTextField(
            label: 'Note (optional)',
            controller: _note,
            maxLength: 500,
            showCounter: true,
            maxLines: 3,
          ),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(_error!, style: const TextStyle(color: Color(0xFFDC2626))),
            ),
          const SizedBox(height: 16),
          AppButton(label: 'Send report', loading: _busy, onPressed: _send),
        ],
      ),
    );
  }
}
