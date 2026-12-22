import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/constants/limits.dart';
import '../../../core/errors/api_exception.dart';
import '../../../core/routing/routes.dart';
import '../../../core/utils/validators.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/auth_models.dart';
import 'auth_controller.dart';
import 'widgets/auth_layout.dart';

/// Step 1: ask for a reset code by email. The answer is always neutral.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_loading || !(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final challenge = await ref.read(authRepositoryProvider).forgotPassword(_email.text);
      if (!mounted) return;
      context.push(
        Routes.verify,
        extra: CodeScreenArgs(
          challenge: challenge,
          purpose: CodePurpose.passwordReset,
          email: _email.text.trim(),
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(
    title: 'Reset your password',
    subtitle: "Enter your email and we'll send you a 6-digit code.",
    children: [
      if (_error != null) ...[InlineNotice(_error!), const SizedBox(height: 16)],
      Form(
        key: _form,
        child: AppTextField(
          label: 'Email',
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.email],
          maxLength: AuthLimits.emailMax,
          validator: Validators.email,
          onSubmitted: (_) => _submit(),
          enabled: !_loading,
        ),
      ),
      const SizedBox(height: 16),
      AppButton(label: 'Send code', loading: _loading, onPressed: _submit),
    ],
  );
}

/// Step 3: choose the new password with the one-time reset token.
class NewPasswordScreen extends ConsumerStatefulWidget {
  const NewPasswordScreen({super.key, required this.resetToken});
  final String resetToken;

  @override
  ConsumerState<NewPasswordScreen> createState() => _NewPasswordScreenState();
}

class _NewPasswordScreenState extends ConsumerState<NewPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_loading || !(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref
          .read(authRepositoryProvider)
          .resetPassword(token: widget.resetToken, newPassword: _password.text);
      if (!mounted) return;
      context.go('${Routes.login}?notice=reset');
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.statusCode == 410
            ? 'This reset link has expired. Start again from "Forgot password?".'
            : e.message;
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(
    title: 'Choose a new password',
    subtitle:
        '${AuthLimits.passwordMin}-${AuthLimits.passwordMax} characters. '
        'Changing it signs you out everywhere.',
    children: [
      if (_error != null) ...[InlineNotice(_error!), const SizedBox(height: 16)],
      Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            children: [
              AppTextField(
                label: 'New password',
                controller: _password,
                obscure: true,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.newPassword],
                validator: Validators.newPassword,
                enabled: !_loading,
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'Confirm new password',
                controller: _confirm,
                obscure: true,
                textInputAction: TextInputAction.done,
                validator: (v) => Validators.confirmPassword(v, _password.text),
                onSubmitted: (_) => _submit(),
                enabled: !_loading,
              ),
            ],
          ),
        ),
      ),
      const SizedBox(height: 16),
      AppButton(label: 'Save new password', loading: _loading, onPressed: _submit),
    ],
  );
}
