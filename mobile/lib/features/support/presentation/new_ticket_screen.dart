import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/validators.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/support_models.dart';
import 'support_providers.dart';

/// `/support/new`: works for guests too (name + email typed in) and for
/// signed-in users (prefilled from the account).
class NewTicketScreen extends ConsumerStatefulWidget {
  const NewTicketScreen({super.key});

  @override
  ConsumerState<NewTicketScreen> createState() => _NewTicketScreenState();
}

class _NewTicketScreenState extends ConsumerState<NewTicketScreen> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _email;
  final _subject = TextEditingController();
  final _message = TextEditingController();
  String? _topic;
  bool _sending = false;
  Object? _error;
  TicketCreated? _created;

  @override
  void initState() {
    super.initState();
    final user = ref.read(currentUserProvider);
    _name = TextEditingController(text: user?.fullName ?? '');
    _email = TextEditingController(text: user?.email ?? '');
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_sending) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = ApiException.noNetwork);
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final r = await ref
          .read(supportRepositoryProvider)
          .createTicket(
            name: _name.text,
            email: _email.text,
            topic: _topic!,
            subject: _subject.text,
            message: _message.text,
          );
      ref.invalidate(myTicketsProvider);
      if (mounted) setState(() => _created = r);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final created = _created;
    return Scaffold(
      appBar: AppBar(title: const Text('Contact us')),
      body: SafeArea(child: created != null ? _success(created) : _formView()),
    );
  }

  Widget _success(TicketCreated r) {
    final signedIn = ref.read(isSignedInProvider);
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const SizedBox(height: 24),
        const Icon(Icons.check_circle_outline_rounded, size: 56, color: AppColors.success),
        const SizedBox(height: 16),
        Text(
          'We got your message.',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 8),
        Text(
          r.joined
              ? 'It was added to your open ticket #${r.ticketNumber}. We will reply by email.'
              : 'Your ticket number is #${r.ticketNumber}. We will reply by email.',
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        if (signedIn) ...[
          AppButton(label: 'See my tickets', onPressed: () => context.go('/support')),
          const SizedBox(height: 12),
        ],
        AppButton(
          label: 'Done',
          variant: signedIn ? AppButtonVariant.outline : AppButtonVariant.primary,
          onPressed: () => context.canPop() ? context.pop() : context.go('/home'),
        ),
      ],
    );
  }

  Widget _formView() {
    final signedIn = ref.watch(isSignedInProvider);
    final err = _error;
    final fieldErrors = err is ApiException ? err.fieldErrors : const <String, String>{};
    return Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.all(16),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        children: [
          if (err != null) ...[_ErrorBanner(friendlyError(err)), const SizedBox(height: 12)],
          AppTextField(
            label: 'Name',
            controller: _name,
            required: true,
            enabled: !signedIn && !_sending,
            maxLength: SupportLimits.nameMax,
            autofillHints: const [AutofillHints.name],
            textInputAction: TextInputAction.next,
            errorText: fieldErrors['name'],
            validator: (v) =>
                Validators.required(v, message: 'Enter your name', max: SupportLimits.nameMax),
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Email',
            controller: _email,
            required: true,
            enabled: !signedIn && !_sending,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            textInputAction: TextInputAction.next,
            helper: signedIn ? 'We reply to your account email.' : 'We reply to this address.',
            errorText: fieldErrors['email'],
            validator: Validators.email,
          ),
          const SizedBox(height: 16),
          Text('Topic *', style: Theme.of(context).textTheme.labelLarge),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: _topic,
            isExpanded: true,
            hint: const Text('Choose a topic'),
            items: [for (final t in supportTopics) DropdownMenuItem(value: t, child: Text(t))],
            onChanged: _sending ? null : (v) => setState(() => _topic = v),
            validator: (v) => v == null ? 'Choose a topic' : null,
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Subject',
            controller: _subject,
            required: true,
            enabled: !_sending,
            maxLength: SupportLimits.subjectMax,
            showCounter: true,
            textInputAction: TextInputAction.next,
            textCapitalization: TextCapitalization.sentences,
            errorText: fieldErrors['subject'],
            validator: (v) =>
                Validators.required(v, message: 'Enter a subject', max: SupportLimits.subjectMax),
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Message',
            controller: _message,
            required: true,
            enabled: !_sending,
            maxLength: SupportLimits.messageMax,
            showCounter: true,
            maxLines: 6,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
            errorText: fieldErrors['message'],
            validator: (v) => Validators.required(
              v,
              message: 'Write your message',
              max: SupportLimits.messageMax,
            ),
          ),
          const SizedBox(height: 24),
          AppButton(label: 'Send message', loading: _sending, onPressed: _submit),
        ],
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);
  final String message;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFEF2F2),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFFECACA)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline_rounded, color: AppColors.danger, size: 20),
          const SizedBox(width: 8),
          Expanded(
            child: Text(message, style: const TextStyle(color: Color(0xFF991B1B))),
          ),
        ],
      ),
    ),
  );
}
