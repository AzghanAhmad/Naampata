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

/// "Join": creates the account, then the 6-digit code screen signs in.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key, this.returnTo});
  final String? returnTo;

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _first = TextEditingController();
  final _last = TextEditingController();
  final _password = TextEditingController();
  bool _marketing = false;
  bool _loading = false;
  String? _error;
  Map<String, String> _serverFieldErrors = {};

  @override
  void dispose() {
    _email.dispose();
    _first.dispose();
    _last.dispose();
    _password.dispose();
    super.dispose();
  }

  String? _regionHint() {
    final c = WidgetsBinding.instance.platformDispatcher.locale.countryCode;
    return (c != null && c.length == 2) ? c.toUpperCase() : null;
  }

  Future<void> _submit() async {
    if (_loading) return;
    setState(() => _serverFieldErrors = {});
    if (!(_form.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final challenge = await ref
          .read(authRepositoryProvider)
          .register(
            email: _email.text,
            password: _password.text,
            firstName: _first.text,
            lastName: _last.text,
            marketingOptIn: _marketing,
            regionHint: _regionHint(),
          );
      if (!mounted) return;
      final args = CodeScreenArgs(
        challenge: challenge,
        purpose: CodePurpose.register,
        email: _email.text.trim(),
      );
      final back = widget.returnTo;
      context.push(
        back == null ? Routes.verify : '${Routes.verify}?returnTo=${Uri.encodeComponent(back)}',
        extra: args,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _serverFieldErrors = e.fieldErrors;
        _error = e.fieldErrors.isEmpty || !e.isValidation ? e.message : null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = ApiException.unknown.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Join NAAMPATA',
      subtitle: 'Create your account to save businesses, post Requests and chat.',
      showBack: context.canPop(),
      children: [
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
                  maxLength: AuthLimits.emailMax,
                  validator: Validators.email,
                  errorText: _serverFieldErrors['email'],
                  enabled: !_loading,
                  required: true,
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'First name',
                  controller: _first,
                  textInputAction: TextInputAction.next,
                  textCapitalization: TextCapitalization.words,
                  autofillHints: const [AutofillHints.givenName],
                  maxLength: AuthLimits.nameMax,
                  validator: Validators.firstName,
                  errorText: _serverFieldErrors['firstName'],
                  enabled: !_loading,
                  required: true,
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'Last name',
                  controller: _last,
                  textInputAction: TextInputAction.next,
                  textCapitalization: TextCapitalization.words,
                  autofillHints: const [AutofillHints.familyName],
                  maxLength: AuthLimits.nameMax,
                  validator: Validators.lastName,
                  errorText: _serverFieldErrors['lastName'],
                  enabled: !_loading,
                  required: true,
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'Password',
                  controller: _password,
                  obscure: true,
                  textInputAction: TextInputAction.done,
                  autofillHints: const [AutofillHints.newPassword],
                  helper: '${AuthLimits.passwordMin}-${AuthLimits.passwordMax} characters.',
                  validator: (v) => Validators.newPassword(v, email: _email.text),
                  errorText: _serverFieldErrors['password'],
                  onSubmitted: (_) => _submit(),
                  enabled: !_loading,
                  required: true,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 8),
        CheckboxListTile(
          value: _marketing,
          onChanged: _loading ? null : (v) => setState(() => _marketing = v ?? false),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          title: const Text('Email me news and offers from NAAMPATA.'),
        ),
        const SizedBox(height: 4),
        Text(
          'By joining you confirm you are 18 or over and agree to the '
          'Terms of Service and Privacy Policy.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 16),
        AppButton(label: 'Agree and join', loading: _loading, onPressed: _submit),
        const SizedBox(height: 8),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Text('Already have an account?'),
            TextButton(
              onPressed: _loading
                  ? null
                  : () => context.pushReplacement(
                      widget.returnTo == null
                          ? Routes.login
                          : Routes.loginReturning(widget.returnTo!),
                    ),
              child: const Text('Sign in'),
            ),
          ],
        ),
      ],
    );
  }
}
