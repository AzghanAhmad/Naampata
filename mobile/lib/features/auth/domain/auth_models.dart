/// Account status from `GET /users/me`.
enum UserStatus {
  unverified,
  active,
  restricted,
  suspended,
  deletionPending,
  deleted,
  unknown;

  static UserStatus fromApi(String? v) => switch (v) {
    'UNVERIFIED' => unverified,
    'ACTIVE' => active,
    'RESTRICTED' => restricted,
    'SUSPENDED' => suspended,
    'DELETION_PENDING' => deletionPending,
    'DELETED' => deleted,
    _ => unknown,
  };
}

enum SignInMethod { email, google, apple }

class BusinessRef {
  const BusinessRef({required this.id, required this.name, this.slug, this.status});

  final String id;
  final String name;
  final String? slug;
  final String? status;

  factory BusinessRef.fromJson(Map<String, dynamic> j) => BusinessRef(
    id: '${j['id']}',
    name: (j['name'] as String?) ?? '',
    slug: j['slug'] as String?,
    status: j['status'] as String?,
  );
}

/// The signed-in account (`GET /users/me`). Admin roles/permissions are
/// intentionally NOT modelled: this is a user-only app.
class AppUser {
  const AppUser({
    required this.id,
    required this.email,
    required this.firstName,
    required this.lastName,
    required this.displayName,
    required this.status,
    this.emailVerified = false,
    this.signInMethods = const [],
    this.countryCode,
    this.countryChangeAvailableAt,
    this.phone,
    this.marketingOptIn = false,
    this.avatarUrl,
    this.bio,
    this.timeZone,
    this.createdAt,
    this.business,
  });

  final String id;
  final String email;
  final String firstName;
  final String lastName;
  final String displayName;
  final UserStatus status;
  final bool emailVerified;
  final List<SignInMethod> signInMethods;
  final String? countryCode;
  final DateTime? countryChangeAvailableAt;
  final String? phone;
  final bool marketingOptIn;
  final String? avatarUrl;
  final String? bio;
  final String? timeZone;
  final DateTime? createdAt;
  final BusinessRef? business;

  bool get isUnverified => status == UserStatus.unverified || !emailVerified;
  bool get hasPassword => signInMethods.contains(SignInMethod.email);
  bool get ownsBusiness => business != null;
  String get fullName => '$firstName $lastName'.trim();

  factory AppUser.fromJson(Map<String, dynamic> j) {
    final profile = j['profile'];
    final business = j['business'];
    final methods =
        (j['signInMethods'] as List?)
            ?.map(
              (e) => switch ('$e') {
                'GOOGLE' => SignInMethod.google,
                'APPLE' => SignInMethod.apple,
                _ => SignInMethod.email,
              },
            )
            .toList() ??
        const <SignInMethod>[];
    final first = (j['firstName'] as String?) ?? '';
    final last = (j['lastName'] as String?) ?? '';
    return AppUser(
      id: '${j['id']}',
      email: (j['email'] as String?) ?? '',
      firstName: first,
      lastName: last,
      displayName: (j['displayName'] as String?) ?? '$first $last'.trim(),
      status: UserStatus.fromApi(j['status'] as String?),
      emailVerified: j['emailVerified'] == true,
      signInMethods: methods,
      countryCode: j['countryCode'] as String?,
      countryChangeAvailableAt: _date(j['countryChangeAvailableAt']),
      phone: j['phone'] as String?,
      marketingOptIn: j['marketingOptIn'] == true,
      avatarUrl: profile is Map ? profile['avatarUrl'] as String? : null,
      bio: profile is Map ? profile['bio'] as String? : null,
      timeZone: profile is Map ? profile['timeZone'] as String? : null,
      createdAt: _date(j['createdAt']),
      business: business is Map ? BusinessRef.fromJson(Map<String, dynamic>.from(business)) : null,
    );
  }

  static DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;
}

/// `CodeChallenge` returned by register / resend / forgot-password.
class CodeChallenge {
  const CodeChallenge({
    required this.challengeId,
    required this.maskedEmail,
    this.delivery = 'SENT',
    this.sends = 1,
  });

  final String challengeId;
  final String maskedEmail;
  final String delivery;
  final int sends;

  factory CodeChallenge.fromJson(Map<String, dynamic> j) => CodeChallenge(
    challengeId: '${j['challengeId']}',
    maskedEmail: (j['maskedEmail'] as String?) ?? '',
    delivery: (j['delivery'] as String?) ?? 'SENT',
    sends: (j['sends'] as num?)?.toInt() ?? 1,
  );
}

/// Why the code screen is shown.
enum CodePurpose { register, passwordReset }

/// Router `extra` for the code screen.
class CodeScreenArgs {
  const CodeScreenArgs({required this.challenge, required this.purpose, this.email});
  final CodeChallenge challenge;
  final CodePurpose purpose;
  final String? email;
}

/// Outcome of session restoration on launch.
sealed class RestoreResult {
  const RestoreResult();
}

class RestoredGuest extends RestoreResult {
  const RestoredGuest();
}

class RestoredUser extends RestoreResult {
  const RestoredUser(this.user);
  final AppUser user;
}

/// Stored session kept, but the server could not be reached.
class RestoredOffline extends RestoreResult {
  const RestoredOffline(this.reason);
  final Object reason;
}
