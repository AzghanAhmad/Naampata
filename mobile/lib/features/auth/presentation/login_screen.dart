import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/routing/routes.dart';
import '../../../core/utils/validators.dart';
import '../../../shared/widgets/widgets.dart';
import 'auth_controller.dart';
import 'widgets/auth_layout.dart';

/// Email + password sign in. After success the router redirect moves to
/// `returnTo` (or Home): this screen never navigates itself.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.returnTo, this.notice});

  final String? returnTo;

  /// `reset` shows "Your password was changed..." after a password reset.
  final String? notice;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_loading) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).signIn(_email.text, _password.text);
      // Router redirect takes over.
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = _messageFor(e));
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = ApiException.unknown.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _messageFor(ApiException e) {
    if (e.isConnectivity) return e.message;
    return switch (e.statusCode) {
      401 => 'Wrong email or password',
      429 => 'Too many attempts. Try again in 30 minutes, or reset your password.',
      _ => e.message,
    };
  }

  @override
  Widget build(BuildContext context) {
    final returnTo = widget.returnTo;
    return AuthScaffold(
      title: 'Sign in',
      subtitle: widget.notice == 'ended' ? 'Please sign in again.' : 'Welcome back to NAAMPATA.',
      showBack: context.canPop(),
      children: [
        if (widget.notice == 'reset') ...[
          const InlineNotice(
            'Your password was changed. Sign in with your new password.',
            tone: NoticeTone.success,
          ),
          const SizedBox(height: 16),
        ],
        if (_error != null) ...[InlineNotice(_error!), const SizedBox(height: 16)],
        Form(
          key: _form,
          child: AutofillGroup(
            child: Column(
              children: [
                AppTextField(
                  label: 'Email',
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.email],
                  validator: Validators.email,
                  maxLength: 254,
                  enabled: !_loading,
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'Password',
                  controller: _password,
                  obscure: true,
                  textInputAction: TextInputAction.done,
                  autofillHints: const [AutofillHints.password],
                  validator: Validators.loginPassword,
                  onSubmitted: (_) => _submit(),
                  enabled: !_loading,
                ),
              ],
            ),
          ),
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            onPressed: _loading ? null : () => context.push(Routes.forgotPassword),
            child: const Text('Forgot password?'),
          ),
        ),
        const SizedBox(height: 8),
        AppButton(label: 'Sign in', loading: _loading, onPressed: _submit),
        const SizedBox(height: 16),
        // TODO(auth-social): Google / Apple sign-in buttons are intentionally
        // hidden. The backend only accepts the web client id as audience
        // (api-contract.md section 6); enable after the backend accepts the
        // mobile client ids.
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Text('New here?'),
            TextButton(
              onPressed: _loading
                  ? null
                  : () => context.pushReplacement(
                      returnTo == null ? Routes.register : Routes.registerReturning(returnTo),
                    ),
              child: const Text('Join'),
            ),
          ],
        ),
      ],
    );
  }
}
