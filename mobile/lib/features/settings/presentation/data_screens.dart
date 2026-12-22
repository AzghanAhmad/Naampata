import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/settings_repository.dart';
import 'settings_providers.dart';

/// `/settings/data`: email me a link to download my data (one per 7 days).
/// Saving the file inside the app is not supported: the emailed link is the
/// way to get the file.
class DownloadDataScreen extends ConsumerStatefulWidget {
  const DownloadDataScreen({super.key});

  @override
  ConsumerState<DownloadDataScreen> createState() => _DownloadDataScreenState();
}

class _DownloadDataScreenState extends ConsumerState<DownloadDataScreen> {
  bool _sending = false;
  String? _message;
  bool _isError = false;

  Future<void> _request() async {
    if (_sending) return;
    if (!ref.read(isOnlineProvider)) {
      setState(() {
        _message = ApiException.noNetwork.message;
        _isError = true;
      });
      return;
    }
    setState(() {
      _sending = true;
      _message = null;
    });
    try {
      final r = await ref.read(settingsRepositoryProvider).requestExportEmail();
      final email = ref.read(currentUserProvider)?.email ?? 'your email';
      setState(() {
        _isError = !r.sent;
        _message = r.sent
            ? 'We sent a download link to $email. It works for 24 hours.'
                  '${r.nextAvailableAt == null ? '' : ' You can ask for another on ${formatDate(r.nextAvailableAt!)}.'}'
            : "We couldn't send the email. Try again later.";
      });
    } on ExportCooldown catch (c) {
      setState(() {
        _isError = true;
        _message = c.nextAvailableAt == null
            ? 'You already asked for your data this week. Try again later.'
            : 'You already asked for your data this week. You can ask again on ${formatDate(c.nextAvailableAt!)}.';
      });
    } on ApiException catch (e) {
      setState(() {
        _isError = true;
        _message = e.message;
      });
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Download my data')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'Get a copy of the data we hold about you as a file. We email you a private link that works for 24 hours. You can ask once every 7 days.',
            ),
            const SizedBox(height: 16),
            if (_message != null) ...[
              Semantics(
                liveRegion: true,
                child: Text(
                  _message!,
                  style: TextStyle(color: _isError ? AppColors.danger : AppColors.success),
                ),
              ),
              const SizedBox(height: 16),
            ],
            AppButton(
              label: 'Email me a download link',
              icon: Icons.mail_outline_rounded,
              loading: _sending,
              onPressed: _request,
            ),
          ],
        ),
      ),
    );
  }
}

/// `/settings/delete`: `DELETE /users/me {password}`. 30 days to change your
/// mind by signing in again. Accounts without a password (Google/Apple only)
/// cannot delete in the app yet (no re-authentication endpoint).
class DeleteAccountScreen extends ConsumerStatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  ConsumerState<DeleteAccountScreen> createState() => _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends ConsumerState<DeleteAccountScreen> {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    if (_busy) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    final ok = await showConfirmDialog(
      context,
      title: 'Delete your account?',
      message: 'You will be signed out everywhere. Your account is removed after 30 days. Sign in again before then to keep it.',
      confirmLabel: 'Delete account',
      destructive: true,
    );
    if (!ok || !mounted) return;
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = ApiException.noNetwork.message);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref.read(settingsRepositoryProvider).deleteAccount(_password.text);
      if (!mounted) return;
      final until = r.recoverUntil == null
          ? ''
          : ' Sign in before ${formatDate(r.recoverUntil!)} to keep it.';
      AppToast.show(context, 'Your account is scheduled for deletion.$until');
      await ref.read(authControllerProvider.notifier).signOut();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserProvider);
    final canDelete = user?.hasPassword ?? false;
    return Scaffold(
      appBar: AppBar(title: const Text('Delete account')),
      body: SafeArea(
        child: !canDelete
            ? EmptyState(
                title: 'Not available in the app yet',
                message: 'Your account signs in with Google or Apple. Deleting it needs a password check we do not have in the app yet. Contact support and we will help.',
                icon: Icons.lock_outline_rounded,
                actionLabel: 'Contact support',
                onAction: () => context.push('/support/new'),
              )
            : Form(
                key: _form,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                  children: [
                    const Text(
                      'Deleting your account signs you out everywhere. We keep it for 30 days: sign in again in that time and it is restored. After that it is gone.',
                    ),
                    const SizedBox(height: 16),
                    if (_error != null) ...[
                      Semantics(
                        liveRegion: true,
                        child: Text(_error!, style: const TextStyle(color: AppColors.danger)),
                      ),
                      const SizedBox(height: 12),
                    ],
                    AppTextField(
                      label: 'Your password',
                      controller: _password,
                      obscure: true,
                      required: true,
                      enabled: !_busy,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _delete(),
                      validator: (v) => (v == null || v.isEmpty) ? 'Enter your password' : null,
                    ),
                    const SizedBox(height: 24),
                    AppButton(
                      label: 'Delete my account',
                      variant: AppButtonVariant.danger,
                      loading: _busy,
                      onPressed: _delete,
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}
